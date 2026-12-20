// Builds the LiveFlow guide from public XMLTV files (epgshare01.online), twice a day in GitHub Actions.
// Output (folder "out"): index.json with channel names, and one small file per channel with the
// programmes from 3 hours ago to 36 hours ahead. The TV downloads only the file of the channel it plays.
// Usage: node build_guide.js [folder with already downloaded *.xml.gz files]
const fs = require('fs'), zlib = require('zlib'), path = require('path'), L = require('./logo-names.js');
const {createHash} = require('node:crypto');
const {execFileSync} = require('node:child_process');
const SOURCES = { CZ1: 'cz', SK1: 'sk', UK1: 'uk', CA2: 'ca', US2: 'us' };
const BASE = 'https://epgshare01.online/epgshare01/epg_ripper_';
const local = process.argv[2], out = path.join(__dirname, 'out'), now = Date.now() / 1000;

// Both webOS guide readers accept only [a-z0-9]. Never derive a path from
// programme order, mutable display names or the position in the channel list.
function channelFile(land, id) {
  return land + createHash('sha256').update(land + '\0' + id).digest('hex').slice(0, 24);
}

function previousGuide() {
  let dir = process.argv[3];
  if (!dir && !local && process.env.GITHUB_ACTIONS === 'true') {
    dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'lf-guide-'));
    execFileSync('git', ['fetch', '--depth=1', '--no-tags', 'origin', 'refs/heads/data']);
    execFileSync('git', ['--work-tree=' + dir, 'restore', '--source=FETCH_HEAD', '--worktree', '--', 'index.json', 'ch']);
  }
  if (!dir) return null;
  const index = JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8'));
  if (!Array.isArray(index.ch)) throw Error('Invalid previous index');
  return {dir, index};
}

function migrate(previous, index, available) {
  if (!previous) return;
  const ch = path.join(previous.dir, 'ch');
  const old = previous.index;
  // Leave the last positional files untouched for TVs holding a six-hour index.
  // A second build during that window must not reset or shorten the deadline.
  const until = old.stable ? old.legacyUntil : Math.ceil(now) + 8 * 3600;
  if (until > now) {
    index.legacyUntil = until;
    for (const f of fs.readdirSync(ch, {withFileTypes:true})) {
      if (f.isFile() && /^[a-z0-9]{1,10}\.json$/.test(f.name))
        fs.copyFileSync(path.join(ch, f.name), path.join(out, 'ch', f.name));
    }
  }
  // A failed country feed can still use the remaining valid schedule.
  const retained = new Set();
  for (const row of old.ch) {
    const [, land, file] = row;
    if (available.has(land) || !Object.values(SOURCES).includes(land)) continue;
    if (!/^[a-z0-9]{1,10}$/.test(file) && !(/^[a-z]{2}[a-f0-9]{24}$/.test(file) && file.startsWith(land))) continue;
    const from = path.join(ch, file + '.json');
    if (!fs.existsSync(from)) continue;
    if (!retained.has(file)) {
      const list = JSON.parse(fs.readFileSync(from, 'utf8'));
      if (!list.some(p => p[1] > now)) continue;
      fs.copyFileSync(from, path.join(out, 'ch', file + '.json'));
      retained.add(file);
    }
    index.ch.push(row);
  }
  console.log('Retained', retained.size, 'schedules for missing feeds');
}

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
  const r = await fetch(BASE + name + '.xml.gz', {signal: AbortSignal.timeout(90000)});
  if (!r.ok) throw Error(name + ': HTTP ' + r.status);
  return zlib.gunzipSync(Buffer.from(await r.arrayBuffer())).toString('utf8');
}
(async () => {
  const previous = previousGuide();
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(path.join(out, 'ch'), { recursive: true });
  const index = [], seen = new Set(), available = new Set(), ids = new Set();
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
    // Break ties consistently, independent of the order of the XMLTV records.
    for (const id of Array.from(progs.keys()).sort()) {
      const list = progs.get(id);
      const c = chans.get(id);
      if (!c || !list.some(p => p[1] > now)) continue;
      list.sort((x, y) => x[0] - y[0]);
      const file = channelFile(land, id);
      if (ids.has(file)) throw Error('Duplicate channel path: ' + file);
      ids.add(file);
      const keys = new Set();
      const raw = c.names.concat([id.replace(/\.[a-z]{2,3}$/i, '').replace(/\./g, ' ')]);
      // The logo matcher can parse ČT:D as a country prefix or a feed suffix.
      if (land === 'cz' && raw.some(n => /^(?:[čc]t\s*:?\s*(?:d|d[eé][cč]ko)|d[eé][cč]ko)(?:\s+HD)?$/i.test(n.trim()))) {
        keys.add('ctd'); keys.add('ctdecko'); keys.add('decko');
      }
      for (const n of raw.concat(raw.map(expand))) for (const k of L.logoKeys(n).keys) if (k[0] !== '~' && k.length > 1) keys.add(k);
      const before = index.length;
      for (const k of keys) {
        const sig = land + ' ' + k;
        if (seen.has(sig)) continue;
        seen.add(sig);
        index.push([k, land, file]);
      }
      if (index.length === before) continue;
      fs.writeFileSync(path.join(out, 'ch', file + '.json'), JSON.stringify(list));
      files++;
      events += list.length;
      available.add(land);
    }
    console.log(name, chans.size, 'channels,', progs.size, 'with programmes');
  }
  if (!files) throw Error('No current schedules. Keeping the last published guide.');
  const result = { v: 1, stable: true, built: Math.round(now), ch: index };
  migrate(previous, result, available);
  fs.writeFileSync(path.join(out, 'index.json'), JSON.stringify(result));
  console.log(files, 'channel files,', events, 'programmes,', index.length, 'names');
})().catch(e => { console.error(e); process.exit(1); });
