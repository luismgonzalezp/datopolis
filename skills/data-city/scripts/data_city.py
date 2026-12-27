"""data-city: turn a database or spreadsheet into a 3D city and show where the data is broken.

Usage: python data_city.py SOURCE [-o city.html] [--lang en|es] [--anonymous] [--json]
SOURCE: a SQLite file, an .xlsx file, a .csv file, or a folder of .csv files.

Standard library only. The source is opened read-only and nothing leaves this computer.
Every problem carries the SQL query that found it, so anyone can check it.
"""
import argparse
import csv
import json
import re
import sqlite3
import sys
import zipfile
from pathlib import Path
from xml.etree import ElementTree as ET

HERE = Path(__file__).resolve().parent
TOTAL_NAMES = {"total", "total_amount", "importe_total", "importe", "amount"}
KIND_NAMES = {"type", "kind", "tipo", "entity", "collection", "entidad", "coleccion"}
LINE_NAMES = {"line_total", "subtotal", "amount", "importe", "importe_linea", "total"}


def q(name):
    return '"' + name.replace('"', '""') + '"'


# ------------------------------------------------------------------ loading
def value(s):
    """Text from a CSV or spreadsheet -> None, int, float or str. Codes like 007 stay text."""
    s = s.strip() if isinstance(s, str) else s
    if s in ("", None):
        return None
    if re.fullmatch(r"-?(0|[1-9]\d{0,17})", s):
        return int(s)
    if re.fullmatch(r"-?(0|[1-9]\d*)\.\d+", s):
        return float(s)
    return s


def add_table(db, name, rows):
    rows = [r for r in rows if any(c not in ("", None) for c in r)]
    if not rows:
        return
    head, seen = [], set()
    for i, h in enumerate(rows[0]):
        h = str(h or f"column_{i + 1}").strip()
        base, n = h, 2
        while h.lower() in seen:
            h, n = f"{base}_{n}", n + 1
        seen.add(h.lower())
        head.append(h)
    db.execute(f"CREATE TABLE {q(name)} ({', '.join(q(h) for h in head)})")
    w = len(head)
    db.executemany(f"INSERT INTO {q(name)} VALUES ({','.join('?' * w)})",
                   [[value(c) for c in (list(r) + [None] * w)[:w]] for r in rows[1:]])


def read_csv(path):
    raw = path.read_bytes()
    try:
        text = raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        text = raw.decode("cp1252")
    first = text.split("\n", 1)[0]
    delim = max(",;\t|", key=first.count)
    return list(csv.reader(text.splitlines(), delimiter=delim))


def read_xlsx(path):
    ns = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
    rid = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id"
    with zipfile.ZipFile(path) as z:
        shared = []
        if "xl/sharedStrings.xml" in z.namelist():
            for si in ET.fromstring(z.read("xl/sharedStrings.xml")).findall("m:si", ns):
                shared.append("".join(t.text or "" for t in si.iter(f"{{{ns['m']}}}t")))
        rels = {r.get("Id"): r.get("Target") for r in ET.fromstring(z.read("xl/_rels/workbook.xml.rels"))}
        for sh in ET.fromstring(z.read("xl/workbook.xml")).iter(f"{{{ns['m']}}}sheet"):
            target = rels[sh.get(rid)]
            part = target.lstrip("/") if target.startswith("/") else "xl/" + target
            rows = []
            for row in ET.fromstring(z.read(part)).iter(f"{{{ns['m']}}}row"):
                cells = {}
                for i, c in enumerate(row.findall("m:c", ns)):
                    col = i
                    if c.get("r"):
                        col = 0
                        for ch in re.match(r"[A-Z]+", c.get("r")).group():
                            col = col * 26 + ord(ch) - 64
                        col -= 1
                    v = c.find("m:v", ns)
                    if c.get("t") == "s" and v is not None:
                        cells[col] = shared[int(v.text)]
                    elif c.get("t") == "inlineStr":
                        cells[col] = "".join(t.text or "" for t in c.iter(f"{{{ns['m']}}}t"))
                    elif v is not None:
                        cells[col] = v.text
                rows.append([cells.get(i) for i in range(max(cells) + 1)] if cells else [])
            yield sh.get("name"), rows


def open_source(src):
    if src.is_dir() or src.suffix.lower() in (".csv", ".xlsx"):
        db = sqlite3.connect(":memory:")
        if src.suffix.lower() == ".xlsx":
            for name, rows in read_xlsx(src):
                add_table(db, name, rows)
        else:
            for f in sorted(src.glob("*.csv")) if src.is_dir() else [src]:
                add_table(db, f.stem, read_csv(f))
        return db
    if src.read_bytes()[:15] != b"SQLite format 3":
        sys.exit(f"{src.name}: not a SQLite, .xlsx or .csv source")
    return sqlite3.connect(src.resolve().as_uri() + "?mode=ro", uri=True)


# ------------------------------------------------------------------ analysis
def singulars(name):
    n = name.lower()
    out = {n}
    if n.endswith("ies"):
        out.add(n[:-3] + "y")
    if n.endswith("es"):
        out.add(n[:-2])
    if n.endswith("s"):
        out.add(n[:-1])
    return out


def expand_documents(db):
    """Tables that keep JSON documents of several kinds (kind, id, document) become one table per kind.

    They are temporary tables in memory. Returns {table: definition}, so queries can be run on the source."""
    defs = {}
    db.execute("PRAGMA temp_store = MEMORY")
    names = [r[0] for r in db.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")]
    for t in names:
        cols = [c[1] for c in db.execute(f"PRAGMA table_info({q(t)})")]
        kind = next((c for c in cols if c.lower() in KIND_NAMES), None)
        if not kind:
            continue
        doc = None
        for c in cols:
            seen = db.execute(f"SELECT {q(c)} FROM {q(t)} WHERE {q(c)} IS NOT NULL LIMIT 200").fetchall()
            if seen and all(isinstance(v, str) and v[:1] in "{[" for v, in seen):
                doc = c
                break
        kinds = [k for k, in db.execute(f"SELECT DISTINCT {q(kind)} FROM {q(t)} WHERE {q(kind)} IS NOT NULL")]
        if not doc or not 1 < len(kinds) <= 60:
            continue
        rest = [c for c in cols if c not in (kind, doc)]
        for k in sorted(kinds, key=str):
            lit = "'" + str(k).replace("'", "''") + "'"
            where = f"FROM {q(t)} WHERE {q(kind)} = {lit}"
            try:
                shapes = db.execute(f"SELECT json_type({q(doc)}), COUNT(*) {where} GROUP BY 1").fetchall()
                if [x[0] for x in shapes] != ["object"]:
                    continue  # fragments, not records
                fields = [f for f, in db.execute(f"SELECT key FROM (SELECT {q(doc)} AS d {where}) x, json_each(x.d) "
                                                 "GROUP BY key ORDER BY MIN(json_each.id)")]
            except sqlite3.OperationalError:
                continue  # not valid JSON after all
            taken = {c.lower() for c in rest}
            fields = [f for f in fields if f.lower() not in taken and not taken.add(f.lower()) and '"' not in f][:60]
            name = str(k) if str(k) not in names and str(k) not in defs else f"{t}:{k}"
            sel = ", ".join([q(c) for c in rest] + [f"json_extract({q(doc)}, '$.\"' || '{f.replace(chr(39), chr(39) * 2)}' || '\"') AS {q(f)}"
                                                    for f in fields])
            defs[name] = f"SELECT {sel} {where}"
            db.execute(f"CREATE TEMP TABLE {q(name)} AS {defs[name]}")
        if any(f"FROM {q(t)} WHERE" in d for d in defs.values()):
            defs.setdefault("", []).append(t)
    return defs


def analyse(db):
    def one(sql):
        return db.execute(sql).fetchone()[0]

    tables, issues = {}, []
    docs = expand_documents(db)
    opened = docs.pop("", [])
    names = [r[0] for r in db.execute(
        "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")]
    empty = [t for t in names if not one(f"SELECT COUNT(*) FROM {q(t)}")]
    names = [t for t in names if t not in empty and t not in opened] + list(docs)
    for t in names:
        info = db.execute(f"PRAGMA table_info({q(t)})").fetchall()
        cols = [{"name": c[1], "distinct": one(f"SELECT COUNT(DISTINCT {q(c[1])}) FROM {q(t)}"),
                 "filled": one(f"SELECT COUNT(*) FROM {q(t)} WHERE {q(c[1])} IS NOT NULL AND {q(c[1])} <> ''")}
                for c in info]
        declared = [c[1] for c in sorted((c for c in info if c[5]), key=lambda c: c[5])]
        key = declared[0] if len(declared) == 1 else None
        if not declared:
            wanted = {"id"} | {f"{s}{sep}id" for s in singulars(t) for sep in ("", "_")}
            key = next((c["name"] for c in cols if c["name"].lower() in wanted), None)
        tables[t] = {"name": t, "rows": one(f"SELECT COUNT(*) FROM {q(t)}"), "cols": cols, "key": key,
                     "declared": bool(declared)}

    links = []
    for t, info in tables.items():
        seen = set()
        by_id = {}
        for r in db.execute(f"PRAGMA foreign_key_list({q(t)})"):
            by_id.setdefault(r[0], []).append(r)
        for parts in by_id.values():
            ref = next((n for n in tables if n.lower() == parts[0][2].lower()), None)
            if len(parts) == 1 and ref and (parts[0][4] or tables[ref]["key"]):
                links.append({"table": t, "col": parts[0][3], "ref": ref,
                              "refCol": parts[0][4] or tables[ref]["key"], "inferred": False})
            seen.update(p[3] for p in parts)
        for c in info["cols"]:
            word = re.sub(r"(?<=.)_?id$", "", c["name"], flags=re.I).lower()
            if c["name"] in seen or c["name"] == info["key"]:
                continue
            ref = next((n for n in tables if n != t and word in singulars(n) and tables[n]["key"]), None)
            if ref:
                links.append({"table": t, "col": c["name"], "ref": ref, "refCol": tables[ref]["key"], "inferred": True})

    def runnable(sql):
        """Add the definition of the document tables a query uses, so it works on the source as it is."""
        used = [f"{q(n)} AS (\n  {d}\n)" for n, d in docs.items() if re.search(rf"(FROM|JOIN) {re.escape(q(n))}", sql)]
        return ("WITH " + ",\n".join(used) + "\n" if used else "") + sql

    def report(kind, table, column, sql, of, **extra):
        rows = db.execute(sql).fetchall()
        if rows:
            issues.append({"type": kind, "table": table, "column": column, "count": len(rows), "of": of,
                           "sql": runnable(sql), "sample": [str(r[0]) for r in rows[:5]], **extra})
        return len(rows)

    # 1. References to records that do not exist
    good = []
    for ln in links:
        t, c, r, rc = q(ln["table"]), q(ln["col"]), q(ln["ref"]), q(ln["refCol"])
        used = one(f"SELECT COUNT(*) FROM {t} WHERE {c} IS NOT NULL")
        sql = (f"SELECT c.{c} FROM {t} c LEFT JOIN {r} p ON p.{rc} = c.{c}\n"
               f"WHERE c.{c} IS NOT NULL AND p.{rc} IS NULL")
        bad = one(f"SELECT COUNT(*) FROM ({sql})")
        if ln["inferred"] and (not used or bad > used / 2):
            continue  # the names looked alike, but the data says they are not related
        ln["broken"] = bad
        good.append(ln)
        if bad:
            report("orphan", ln["table"], ln["col"], sql, used, ref=ln["ref"], inferred=ln["inferred"])
    links = good

    for t, info in tables.items():
        key = info["key"]
        # 2. The same identifier on several rows (impossible when the key is declared)
        if key and not info["declared"]:
            d = next(c for c in info["cols"] if c["name"] == key)["distinct"]
            if d >= info["rows"] * .9:
                report("dupkey", t, key, f"SELECT {q(key)}, COUNT(*) FROM {q(t)}\nWHERE {q(key)} IS NOT NULL "
                                         f"GROUP BY {q(key)} HAVING COUNT(*) > 1", d)
        # 3. Same content under different identifiers: possible double entry
        rest = [c["name"] for c in info["cols"] if c["name"] != key]
        if key and len(rest) >= 3:
            cl = ", ".join(q(c) for c in rest)
            report("duprow", t, key, f"SELECT MIN({q(key)}), COUNT(*) FROM {q(t)}\nGROUP BY {cl} "
                                     f"HAVING COUNT(DISTINCT {q(key)}) > 1", info["rows"])

    # 4. Totals that differ from the sum of their lines, only where most of them do match
    for ln in links:
        p, ch = tables[ln["ref"]], tables[ln["table"]]
        tot = next((c["name"] for c in p["cols"] if c["name"].lower() in TOTAL_NAMES), None)
        lin = next((c["name"] for c in ch["cols"] if c["name"].lower() in LINE_NAMES), None)
        if not (tot and lin):
            continue
        base = (f"SELECT p.{q(ln['refCol'])}, p.{q(tot)}, ROUND(SUM(c.{q(lin)}), 2) AS lines\n"
                f"FROM {q(p['name'])} p JOIN {q(ch['name'])} c ON c.{q(ln['col'])} = p.{q(ln['refCol'])}\n"
                f"GROUP BY p.{q(ln['refCol'])}")
        n = one(f"SELECT COUNT(*) FROM ({base})")
        sql = base + f" HAVING ABS(p.{q(tot)} - SUM(c.{q(lin)})) > 0.009"
        if n >= 5 and one(f"SELECT COUNT(*) FROM ({sql})") <= n * .3:
            report("total", p["name"], tot, sql, n, ref=ch["name"])

    # 5. Columns that are mostly empty
    for t, info in tables.items():
        for c in info["cols"]:
            if info["rows"] >= 5 and c["filled"] < info["rows"] / 2:
                issues.append({"type": "empty", "table": t, "column": c["name"], "count": info["rows"] - c["filled"],
                               "of": info["rows"], "sample": [],
                               "sql": runnable(f"SELECT COUNT(*) FROM {q(t)}\nWHERE {q(c['name'])} IS NULL OR {q(c['name'])} = ''")})
    order = ["orphan", "dupkey", "total", "duprow", "empty"]
    issues.sort(key=lambda i: (order.index(i["type"]), -i["count"]))
    return {"tables": list(tables.values()), "links": links, "issues": issues, "empty": empty}


def anonymise(city):
    """Keep the shape of the city; drop names, queries and sample values so it can be shared."""
    tn = {t["name"]: f"Table {i + 1}" for i, t in enumerate(city["tables"])}
    cn = {(t["name"], c["name"]): f"col {j + 1}" for t in city["tables"] for j, c in enumerate(t["cols"])}
    city["empty"] = [f"Empty {i + 1}" for i in range(len(city["empty"]))]
    for i in city["issues"]:
        i.update(column=cn[i["table"], i["column"]], sql="", sample=[])
        if "ref" in i:
            i["ref"] = tn[i["ref"]]
        i["table"] = tn[i["table"]]
    for ln in city["links"]:
        ln.update(col=cn[ln["table"], ln["col"]], refCol=cn[ln["ref"], ln["refCol"]], table=tn[ln["table"]], ref=tn[ln["ref"]])
    for t in city["tables"]:
        t["key"] = cn.get((t["name"], t["key"]))
        for c in t["cols"]:
            c["name"] = cn[t["name"], c["name"]]
        t["name"] = tn[t["name"]]
    return city


def main():
    ap = argparse.ArgumentParser(description="Turn a database or spreadsheet into a 3D city.")
    ap.add_argument("source", type=Path)
    ap.add_argument("-o", "--out", type=Path)
    ap.add_argument("--lang", choices=["en", "es"], default="en")
    ap.add_argument("--title")
    ap.add_argument("--anonymous", action="store_true", help="hide names, queries and sample values")
    ap.add_argument("--json", action="store_true", help="print the analysis and write no page")
    a = ap.parse_args()
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    if not a.source.exists():
        sys.exit(f"not found: {a.source}")
    db = open_source(a.source)
    city = analyse(db)
    db.close()
    if not city["tables"]:
        sys.exit("no tables with data found")
    if a.anonymous:
        anonymise(city)
    city.update(title=a.title or ("data-city" if a.anonymous else a.source.stem), lang=a.lang)
    if a.json:
        print(json.dumps(city, ensure_ascii=False, indent=1))
        return
    out = a.out or Path(f"{a.source.stem}-city.html")
    data = json.dumps(city, ensure_ascii=False).replace("<", "\\u003c")
    out.write_text((HERE / "viewer.html").read_text(encoding="utf-8").replace("/*CITY_DATA*/null", data, 1), encoding="utf-8")
    print(f"{out}: {len(city['tables'])} tables, {sum(t['rows'] for t in city['tables'])} rows, {len(city['issues'])} findings"
          + (f"; {len(city['empty'])} empty tables not drawn" if city["empty"] else ""))
    for i in city["issues"]:
        print(f"- {i['type']}: {i['table']}.{i['column']} -> {i['count']} of {i['of']}")


if __name__ == "__main__":
    main()
