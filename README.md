# LiveFlow guide

TV schedules for the LiveFlow TV app, rebuilt twice a day by GitHub Actions from the public XMLTV files at
[epgshare01.online](https://epgshare01.online/epgshare01/) (Czechia, Slovakia, United Kingdom, Canada, USA).

The `data` branch holds `index.json` and small `ch/<id>.json` schedules, covering 3 hours back
to 36 hours ahead. LiveFlow can fetch the current station and nearby visible rows.
The index still contains triples of name key, country and file ID.

Each file ID uses the two-letter country code followed by the first 24 hexadecimal characters
of SHA-256 over the country, a zero byte and the XMLTV channel ID in UTF-8. Reordering the
input, changing a display name or skipping a feed leaves other file IDs unchanged.
A provider that changes a channel's XMLTV ID gives it a new file.

The GitHub Actions build reads the last published guide. The first migration also copies
the old numbered files for eight hours, covering the six-hour cache in LiveFlow 0.5.11.
Subsequent builds drop those copies after the deadline. When an entire country feed is
missing, its last valid listings remain available until their programmes end. If all feeds
are empty, publication stops and the previous guide stays online.

Run `node --test test-guide.js` for offline tests. To build with local fixtures, run
`node build_guide.js <xml-directory> [previous-guide-directory]` with the compressed XMLTV
files named after the source codes, for example `CZ1.xml.gz`. Output goes to `out/`.

Countries: edit `SOURCES` in `build_guide.js`. Run by hand: Actions › Build guide › Run workflow.
