# Installing data-city (instructions for coding agents)

The skill is the folder `skills/data-city`: `SKILL.md`, a Python script that uses only the standard library
(Python 3.9+) and the page template `viewer.html`, which bundles three.js. No hooks. The script makes no network
requests and opens the source read-only. Read `SKILL.md` and `scripts/data_city.py` before installing.

## Claude Code

Ask the user to run these two commands (plugin commands are typed by the user):

```
/plugin marketplace add luismgonzalezp/data-city
/plugin install data-city@data-city
```

Or copy the folder `skills/data-city` to `~/.claude/skills/`.

## Any agent supported by the skills CLI (Codex, Cursor, Gemini CLI and others)

```bash
npx skills add luismgonzalezp/data-city
```

## After installing

Tell the user: say "turn my database into a data city" and give the path of a SQLite, `.xlsx` or `.csv` file.
