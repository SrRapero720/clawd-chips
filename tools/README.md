# Develop

Needs Node 24 or newer. Run everything from the project folder. The PNGs of the drafts (with Edge or Chrome) and the
package only build on Windows.

| Command | What it does |
| --- | --- |
| `node tools/preview.mjs` | Serves every state of the board at `http://localhost:4173` |
| `node tools/draft.mjs` | Draws every layout in `drafts/` |
| `node tools/draft.mjs --use e` | Ships a layout, here `e` |
| `node tools/picture.mjs` | Draws the picture of the README in `docs/` |
| `node tools/pack.mjs` | Builds the package in `dist/` |
| `claude plugin test clawd-chips` | Runs the tests |
