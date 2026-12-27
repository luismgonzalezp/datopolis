"""The analysis must find exactly the planted errors, no more and no fewer."""
import sqlite3
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(ROOT / "skills/datopolis/scripts"), str(ROOT / "demo")]
import datopolis as dc  # noqa: E402
import make_demo  # noqa: E402


class T(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.dir = Path(cls.tmp.name)
        cls.path = cls.dir / "shop.db"
        make_demo.build(cls.path)
        cls.before = cls.path.read_bytes()
        db, _ = dc.open_source(cls.path)
        cls.city = dc.analyse(db)
        db.close()

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def run_on(self, src):
        db, self.notes = dc.open_source(src)
        try:
            return dc.analyse(db, self.notes is not None)
        finally:
            db.close()

    def test_finds_exactly_the_planted_errors(self):
        found = {(i["type"], i["table"], i["column"]): i["count"] for i in self.city["issues"]}
        self.assertEqual(set(found), set(make_demo.PLANTED))
        for k, n in make_demo.PLANTED.items():
            if n is not None:
                self.assertEqual(found[k], n, k)

    def test_each_query_can_be_run_by_hand(self):
        db = sqlite3.connect(self.path)
        for i in self.city["issues"]:
            rows = db.execute(i["sql"]).fetchall()
            self.assertEqual(rows[0][0] if i["type"] == "empty" else len(rows), i["count"], i["sql"])
        db.close()

    def test_source_is_untouched_and_read_only(self):
        self.assertEqual(self.path.read_bytes(), self.before)
        db, _ = dc.open_source(self.path)
        with self.assertRaises(sqlite3.OperationalError):
            db.execute("DELETE FROM orders")
        db.close()

    def test_csv_folder_with_semicolons(self):
        d = self.dir / "csv"
        d.mkdir()
        (d / "clientes.csv").write_text("cliente_id;nombre\n" + "".join(f"{i};N{i}\n" for i in range(1, 11)), encoding="utf-8")
        (d / "ventas.csv").write_text("id;cliente_id;importe\n" + "".join(f"{i};{i if i < 10 else 99};5\n" for i in range(1, 11)), encoding="utf-8")
        got = [(i["type"], i["table"], i["count"], i["sample"]) for i in self.run_on(d)["issues"]]
        self.assertEqual(got, [("orphan", "ventas", 1, ["99"])])

    def test_xlsx(self):
        f = self.dir / "book.xlsx"
        m = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"'
        r = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
        rows = '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="inlineStr"><is><t>city</t></is></c></row>' + "".join(
            f'<row r="{i}"><c r="A{i}"><v>{min(i, 11)}</v></c><c r="C{i}" t="s"><v>1</v></c></row>' for i in range(2, 13))
        with zipfile.ZipFile(f, "w") as z:
            z.writestr("xl/workbook.xml", f'<workbook {m} xmlns:r="{r}"><sheets><sheet name="People" sheetId="1" r:id="rId1"/></sheets></workbook>')
            z.writestr("xl/_rels/workbook.xml.rels", '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>')
            z.writestr("xl/sharedStrings.xml", f"<sst {m}><si><t>id</t></si><si><t>Madrid</t></si></sst>")
            z.writestr("xl/worksheets/sheet1.xml", f"<worksheet {m}><sheetData>{rows}</sheetData></worksheet>")
        c = self.run_on(f)
        self.assertEqual((c["tables"][0]["name"], c["tables"][0]["rows"]), ("People", 11))
        self.assertIn(("dupkey", "id", 1), [(i["type"], i["column"], i["count"]) for i in c["issues"]])

    def test_json_documents_become_tables(self):
        f = self.dir / "docs.db"
        db = sqlite3.connect(f)
        db.execute("CREATE TABLE store(type TEXT, id TEXT, data TEXT, PRIMARY KEY(type, id))")
        db.execute("CREATE TABLE unused(id INTEGER PRIMARY KEY)")
        db.executemany("INSERT INTO store VALUES ('client', ?, ?)", [(f"c{i}", f'{{"name": "N{i}"}}') for i in range(10)])
        db.executemany("INSERT INTO store VALUES ('visit', ?, ?)",
                       [(f"v{i}", f'{{"client": "c{i if i else 77}", "it\'s ok": 1}}') for i in range(10)])
        db.execute("INSERT INTO store VALUES ('list', 'x', '[1, 2]')")
        db.commit()
        db.close()
        c = self.run_on(f)
        self.assertEqual({t["name"]: t["rows"] for t in c["tables"]}, {"client": 10, "visit": 10})
        self.assertEqual(c["empty"], ["unused"])
        self.assertEqual([(i["type"], i["table"], i["count"], i["sample"]) for i in c["issues"]], [("orphan", "visit", 1, ["c77"])])
        db = sqlite3.connect(f)  # the query must work on the untouched source
        self.assertEqual(db.execute(c["issues"][0]["sql"]).fetchall(), [("c77",)])
        db.close()

    def test_spreadsheets_as_people_write_them(self):
        d = self.dir / "messy"
        d.mkdir()
        (d / "Clientes.csv").write_text("LISTADO DE CLIENTES;;\n\nCódigo cliente;Razón social;Población\n" +
                                        "".join(f"C{i:03d};Empresa {i};Soria\n" for i in range(20)), encoding="utf-8")
        (d / "Facturas.csv").write_text("Nº factura;Código cliente;Total\n" + "".join(
            f"F{i if i != 7 else 6:03d};C{i if i != 3 else 900:03d};10\n" for i in range(20)) + "TOTAL;;200\n", encoding="utf-8")
        (d / "Resumen.csv").write_text("INFORME;;\n;Ventas;200\n;Clientes;20\n", encoding="utf-8")
        c = self.run_on(d)
        self.assertEqual({t["name"]: (t["rows"], t["key"]) for t in c["tables"]},
                         {"Clientes": (20, "Código cliente"), "Facturas": (20, "Nº factura")})
        self.assertEqual([(i["type"], i["table"], i["count"], i["rows"]) for i in c["issues"]],
                         [("orphan", "Facturas", 1, [5]), ("dupkey", "Facturas", 1, [8, 9])])  # rows as Excel shows them
        self.assertEqual(set(self.notes), {"Facturas", "Resumen"})

    def test_column_names(self):
        for name in ("ID Cliente", "Código de cliente", "cliente_id", "ClienteId", "clienteid", "N.º cliente", "Cod. Cliente"):
            self.assertEqual(dc.entity(name), (True, "cliente"), name)
        self.assertEqual(dc.entity("Ciudad"), (False, "ciudad"))
        self.assertIn("linea", dc.forms("Líneas de pedido"))
        self.assertNotIn("order", dc.forms("order_lines"))

    def test_anonymous_hides_every_name_and_value(self):
        c = dc.anonymise(self.run_on(self.path))
        text = str(c)
        for word in ("customer", "order", "invoice", "F26-", "SELECT"):
            self.assertNotIn(word, text)


if __name__ == "__main__":
    unittest.main()
