# Datopolis

**Turn your database or spreadsheet into a 3D city. Broken data is on fire.**

![A 3D city made from a database: blocks are tables, buildings are columns, and the ones with broken data are burning](docs/city.webp)

[Español](README.es.md) · [Install in any agent](AGENTS.md)

Tell your agent *"turn shop.db into a data city"* and you get one HTML file you can fly through. Click a problem:
the camera flies to the building and shows **the SQL query that proves it**. In a spreadsheet, also **the rows to look at**.

## Nothing is decoration

| In the city | In your data |
|---|---|
| Block | Table |
| Building | Column |
| Height | Distinct values (log scale) |
| Lit windows | Filled values. Dark windows are missing data |
| Street with traffic | Relationship between tables |
| 🔥 Fire and cracks | References to records that don't exist, repeated identifiers, possible duplicates |
| Leaning tower | Totals that don't match the sum of their lines |
| Red street, cut in half | Relationship with broken references |

## Install

**Claude Code**

```
/plugin marketplace add luismgonzalezp/datopolis
/plugin install datopolis@datopolis
```

**Codex, Cursor, Gemini CLI and other agents**

```bash
npx skills add luismgonzalezp/datopolis
```

**No agent at all** (Python 3.9+, nothing to install)

```bash
git clone https://github.com/luismgonzalezp/datopolis && cd datopolis
python demo/make_demo.py
python skills/datopolis/scripts/datopolis.py demo/shop.db -o city.html
```

Reads SQLite, `.xlsx`, `.csv` and folders of `.csv`. For PostgreSQL, MySQL or Oracle, export the tables to CSV.

Spreadsheets can be as people write them: titles above the header, a total row at the end, sheets that are not lists.
It tells you what it left out.

## Your data stays with you

- The script opens the source **read-only** and makes no network requests. Neither does the page.
- The page contains table names, column names and up to five sample identifiers per problem.
  Use `--anonymous` before sharing it: it hides names, queries, samples and row numbers, but still shows the counts.

## Does it work?

The demo shop has 55,000 invented rows with errors planted on purpose. The [tests](tests/test_datopolis.py) check that
the script finds exactly those, no more and no fewer, and that every query can be run by hand.

**Limits.** It runs five checks: a city without fires is not proof that the data is right. Relationships that are not
declared in the database are guessed from column names, and marked as guessed. Tested with an Excel file of 135,000
rows (about 10 seconds), not yet with hundreds of tables or millions of rows. If it gets your data wrong, [open an issue](https://github.com/luismgonzalezp/datopolis/issues).

## Why

I spent ten years programming on AS/400, where a process that didn't add up was not finished. Broken data is easy to
ignore in a report. It is harder to ignore when the building is burning.

## Author

**Luis González Peralta**: Oracle-certified consultant, 13 tech certifications, AI trainer.

[luisgonzalezperalta.com](https://luisgonzalezperalta.com/) · Also by me: [show-me-proof](https://github.com/luismgonzalezp/show-me-proof)

## License

[MIT](LICENSE). The page bundles [three.js](https://threejs.org) (MIT). `viewer/` has its source: `node viewer/build.mjs` rebuilds it.

---

⭐ Star it if your database has at least one building on fire.
