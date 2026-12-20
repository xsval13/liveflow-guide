# LiveFlow guide

TV schedules for the LiveFlow TV app, rebuilt twice a day by GitHub Actions from the public XMLTV files at
[epgshare01.online](https://epgshare01.online/epgshare01/).

- Every channel of Czechia, Slovakia, the United Kingdom, the USA (with local stations), Canada, Germany,
  Austria, Poland, Hungary, Sweden, Norway, Denmark and Finland.
- Sports channels of every other country on epgshare01, plus the international sports feeds (beIN, Sport Klub…).

The `data` branch holds `guide.json` (what exists), `idx/<country>.json` (channel names of one country),
`sport.json` (sports channels of every country) and `ch/<file>.json` (programmes of one channel, 3 hours back
to 36 hours ahead). The app downloads one country index and the file of the channel that is playing.
`logos.json` is the list of every tv-logo/tv-logos logo for the Manager's logo picker (built by
`build_logo_list.py` in the LiveFlow sources). `index.json` is the older single index, kept for LiveFlow 0.5.9–0.5.13. No personal data.

Countries: edit `FULL` in `build_guide.js`. Run by hand: Actions › Build guide › Run workflow.
