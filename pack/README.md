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
- `lands`: `[group regex, country]` pairs for groups the app does not recognise (e.g. `Malaysia` → `my`, `Bosna i Hercegovina` → `ba`), used for logos and the guide (LG 0.5.29 / web 0.6.9 and later).

- Web 0.6.10 adds optional `guideNames` entries of the form `[country, "^name regex$", "country:key"]`. The app strips country and quality tokens, keeps region and Live, then tests these entries before using the logo directory key. An empty target suppresses the ambiguous match. Older clients ignore this field. Manager overrides keep priority.
- TNT Sports Ultimate deliberately bypasses the provider even if the supplemental guide is disabled.

## Additional station artwork

PNG exports used by older TV clients come from [picons/picons](https://github.com/picons/picons/tree/768df8e7b65cb2fb69bebf6d7c8bc9915b1429b9/build-source/logos). Original channel marks belong to their respective owners.

- `logos/brand-uk-sky-sports-1-2-uhd.png` from the Sky Sports UHD logo Lubo supplied (Sky Sports 1 and 2)
- `logos/brand-us-msg-sportszone.png` from MSG Networks' SportsZone logo (press image, recoloured white for dark tiles)
- `logos/brand-pl-eleven-sports-1-4k.png` from `elevensports14k-thiwunuchu.default.svg`
- `logos/brand-pl-eleven-sports-1.png` from `elevensports1-thiwunuchu.default.svg`
- `logos/brand-it-discovery-family.png` from `discoveryfamily.default.png`
- `logos/brand-it-discovery-travel-living.png` from `discoverytravelandliving.default.svg`
- `logos/brand-fr-planete-ae.png` from `planeteplusaventureexperience.default.svg`
- `logos/brand-fr-planete-ci.png` from `planetepluscrimeinvestigation.default.svg`
- `logos/brand-es-star-tve.png` from `startve.default.svg`
- `logos/brand-pt-sport-tv-7.png` from `sporttv7.default.svg`
