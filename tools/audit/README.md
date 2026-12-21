# Logo and guide audit

Node scripts that load the LiveFlow app's own logo and guide code (with tiny DOM stubs) and run it
over the decrypted channel list, so the audit measures what the TV really shows.

Inputs (paths are set at the top of each script):
- the app folder (`APP`, default the LG app checkout),
- the channel list (`channels.json`: groups and `[id, name, groupId]` rows; channel names only,
  never the provider login),
- the published guide (`data` branch checkout),
- optionally `PACK=pack/pack.json` to apply the online pack.

Scripts:
- `resolve.js` - which logo each channel gets and how trustworthy the match is
  (`rule`, `pack`, `tvlogos`, `dir` exact / other country / fuzzy, `none`) -> `logos-now.json`.
- `groups.js` - logo status per priority group.
- `sheets.py list.json out` - contact sheets (channel name next to its logo) for visual review.
- `guide.js` - which guide entry each linear channel gets -> `guide-now.json`.
- `suggest.js 'group regex'` - guide candidates for channels without a guide (review by hand).
- `mism.js 'group regex'` - matches that come from another country or another key.

Fixes go into `pack/pack.json` (see `pack/README.md`), never into the app.

From the main checkout, set APP to the web checkout or LG app, GUIDE to the data checkout, CHANNELS to a private catalogue outside this repository and PACK to pack/pack.json. Defaults for APP and GUIDE are ../web and ../data. Keep generated reports private. The scripts do not contact a TV or IPTV service.

Run `node tools/audit/check-pack.js` to validate all mappings against GUIDE. Use `--images` to fetch remote PNGs as well. The pack checks need no playlist. The tests in the web branch run against simulated guide files without a provider.
