# LiveFlow pack

`pack.json` is loaded by LiveFlow TV (LG, web) at start and every 6 hours; the last good copy is
kept on the device. Changes here reach the apps without a new version.

- `logos`: `g` group regex, `n` name regex, `skip` name regex, `logo` file in `logos/` or an
  https URL, `mode` `force` (default, always) or `fill` (only when the channel has no built-in
  station logo).
- `guide`: `"land/key": "land:key"` points a channel at another guide entry of the published
  guide (`data` branch, `idx/<land>.json`). `""` turns the guide off for a channel that matched a
  wrong one. `key` is the channel key LiveFlow derives from the name (lower case, no spaces).
- `events`: `true` shows the event written in a channel name as what is on.
- Bump `rev` with every change.

- `prefer`: list of channel-name patterns whose provider listing is wrong. The app skips the provider's own programme for them and shows the LiveFlow guide instead (LG 0.5.28 / web 0.6.9 and later).
- `lands`: `[group regex, country]` pairs for groups the app does not recognise (e.g. `Malaysia` → `my`), used for logos and the guide (LG 0.5.29 / web 0.6.9 and later).
