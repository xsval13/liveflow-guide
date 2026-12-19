# LiveFlow guide

TV schedules for the LiveFlow TV app, rebuilt twice a day by GitHub Actions from the public XMLTV files at
[epgshare01.online](https://epgshare01.online/epgshare01/) (Czechia, Slovakia, United Kingdom, Canada, USA).

The `data` branch holds `index.json` (channel names) and `ch/<n>.json` (programmes for one channel, 3 hours back
to 36 hours ahead). The app downloads only the file for the channel that is playing. No personal data.

Countries: edit `SOURCES` in `build_guide.js`. Run by hand: Actions › Build guide › Run workflow.
