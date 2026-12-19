// Builds the LiveFlow guide from public XMLTV files (epgshare01.online), once a day in GitHub Actions.
// Output (folder "out"): index.json with channel names, and one small file per channel with the
// programmes from 3 hours ago to 36 hours ahead. The TV downloads only the file of the channel it plays.
// Usage: node build_guide.js [folder with already downloaded *.xml.gz files]
const fs = require('fs'), zlib = require('zlib'), path = require('path'), L = require('./logo-names.js');
const SOURCES = { CZ1: 'cz', SK1: 'sk', UK1: 'uk', CA2: 'ca', US2: 'us' };
const BASE = 'https://epgshare01.online/epgshare01/epg_ripper_';
const local = process.argv[2], out = path.join(__dirname, 'out'), now = Date.now() / 1000;

function time(s) { // "20261219210000 +0100" -> seconds
  const m = /^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)\s*([+-])(\d\d)(\d\d)/.exec(s || '');
  if (!m) return 0;
  const t = Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]) / 1000;
  return t - (m[7] === '+' ? 1 : -1) * (m[8] * 3600 + m[9] * 60);
}
function text(s) {
  return s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (a, n) => String.fromCharCode(n)).replace(/&amp;/g, '&').trim();
}
// UK listings shorten names: "SkySpMainEvHD", "SkySp Fball", "ComedyCentHD", "U and Dave", "Crime+Inv".
function expand(s) {
  return s.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/\bSky ?Sp\b\s*\+/g, 'Sky Sports Plus ').replace(/\bSky ?Sp\b/g, 'Sky Sports')
    .replace(/\bMain Ev\b/g, 'Main Event').replace(/\bF ?ball\b/g, 'Football').replace(/\bBox ?Off\b/g, 'Box Office').replace(/\bTNTS\b/g, 'TNT Sports')
    .replace(/\bCent\b/g, 'Central').replace(/\bDisc\.\s*/g, 'Discovery ').replace(/\bNetwrk\b|\bNet\b(?= HD|$)/g, 'Network').replace(/\bPlnt\b/g, 'Planet')
    .replace(/\bCrime\s*\+\s*Inv\b/g, 'Crime & Investigation').replace(/^U and /, 'U&').replace(/\bLon\b/g, 'London').replace(/\bSci\b/g, 'Science').replace(/\s+/g, ' ').trim();
}
async function xml(name) {
  if (local) return zlib.gunzipSync(fs.readFileSync(path.join(local, name + '.xml.gz'))).toString('utf8');
  const r = await fetch(BASE + name + '.xml.gz');
  if (!r.ok) throw Error(name + ': HTTP ' + r.status);
  return zlib.gunzipSync(Buffer.from(await r.arrayBuffer())).toString('utf8');
}
(async () => {
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(path.join(out, 'ch'), { recursive: true });
  const index = [], seen = new Set();
  let files = 0, events = 0;
  for (const [name, land] of Object.entries(SOURCES)) {
    let t;
    try { t = await xml(name); } catch (e) { console.log('skipped', name, e.message); continue; }
    const chans = new Map(), progs = new Map();
    for (const m of t.matchAll(/<channel id="([^"]+)"[^>]*>([\s\S]*?)<\/channel>/g)) {
      const names = [...m[2].matchAll(/<display-name[^>]*>([\s\S]*?)<\/display-name>/g)].map(x => text(x[1]));
      chans.set(m[1], { names, icon: (/<icon src="([^"]+)"/.exec(m[2]) || [])[1] || '' });
    }
    for (const m of t.matchAll(/<programme ([^>]*)>([\s\S]*?)<\/programme>/g)) {
      const a = m[1], id = (/channel="([^"]+)"/.exec(a) || [])[1], start = time((/start="([^"]+)"/.exec(a) || [])[1]), stop = time((/stop="([^"]+)"/.exec(a) || [])[1]);
      if (!id || !start || stop <= start || stop < now - 10800 || start > now + 129600) continue;
      const title = text((/<title[^>]*>([\s\S]*?)<\/title>/.exec(m[2]) || [])[1] || '');
      if (!title) continue;
      if (!progs.has(id)) progs.set(id, []);
      progs.get(id).push([start, stop, title.slice(0, 200)]);
    }
    for (const [id, list] of progs) {
      const c = chans.get(id);
      if (!c || !list.length) continue;
      list.sort((x, y) => x[0] - y[0]);
      const file = (files++).toString(36);
      fs.writeFileSync(path.join(out, 'ch', file + '.json'), JSON.stringify(list));
      events += list.length;
      const keys = new Set();
      const raw = c.names.concat([id.replace(/\.[a-z]{2,3}$/i, '').replace(/\./g, ' ')]);
      for (const n of raw.concat(raw.map(expand))) for (const k of L.logoKeys(n).keys) if (k[0] !== '~' && k.length > 1) keys.add(k);
      for (const k of keys) {
        const sig = land + ' ' + k;
        if (seen.has(sig)) continue;
        seen.add(sig);
        index.push([k, land, file]);
      }
    }
    console.log(name, chans.size, 'channels,', progs.size, 'with programmes');
  }
  fs.writeFileSync(path.join(out, 'index.json'), JSON.stringify({ v: 1, built: Math.round(now), ch: index }));
  console.log(files, 'channel files,', events, 'programmes,', index.length, 'names');
})().catch(e => { console.error(e); process.exit(1); });
