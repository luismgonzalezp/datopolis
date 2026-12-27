---
name: datopolis
description: Turn a database or spreadsheet into an interactive 3D city that shows where the data is broken (broken references, repeated identifiers, totals that don't add up, possible duplicates, empty columns). Use when the user asks to visualize, explore, audit or find errors in a SQLite database, an Excel file or CSV files, or says "datopolis", "data city" or "ciudad de datos".
---

# Datopolis

Run the bundled script. It needs Python 3.9+ and nothing else, opens the source read-only and works offline.

    python <this skill's folder>/scripts/datopolis.py SOURCE -o city.html

- `SOURCE`: a SQLite file, an `.xlsx`, a `.csv` or a folder of `.csv` files (one table each).
  In spreadsheets it skips titles above the header and a final total row, and leaves out sheets that are not lists.
- `--lang es` for a page in Spanish. Match the user's language.
- `--anonymous` hides table and column names, queries and sample values.
- `--json` prints the full analysis instead of writing the page.

Then:

1. Open the page, or tell the user where it is.
2. Report the findings, most serious first: what, where, how many of how many. Take every number from the script's output.
   For spreadsheets, give the row numbers it prints (they match the ones Excel shows) and what it left out.
3. Say what was checked. "No problems found" means none in these five checks, not that the data is correct.
4. Mark as uncertain the relationships the script inferred from column names (`inferred: true`) and the possible duplicates.
5. Never change the data unless the user asks for it.

The page contains table names, column names and up to five sample identifiers per problem
(for spreadsheets, also row numbers). Before the user
shares it, say so and offer `--anonymous`.

For other databases (PostgreSQL, MySQL, Oracle…), ask the user to export the tables to CSV, or export them with
read-only access if they agree.
