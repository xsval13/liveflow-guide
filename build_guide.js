// Builds the LiveFlow guide from public XMLTV files (epgshare01.online), twice a day in GitHub Actions.
//
// Countries in FULL get every channel. Every other file on epgshare01 adds only its sports channels,
// so sport from anywhere in the world has a schedule without the guide growing with general TV.
//
// Czech and Slovak channels also get Czech listings from tv.seznam.cz (see seznam()).
//
// Output (folder "out"):
//   guide.json        what exists: { v:2, built, lands:[...], full:[...] }
//   idx/<land>.json   names of one country's channels: { ch:[[key, file], ...] }
//   sport.json        sports channels of every country: { ch:[[key, land, file], ...] }
//   ch/<file>.json    one channel's programmes, 3 hours back to 36 hours ahead: [[start, stop, title], ...]
//   index.json        the 0.5.9–0.5.13 index (CZ, SK, UK, CA, US), kept so older app versions still work
//   rows.json         every row, read back by the next build to keep schedules of feeds that failed
// The TV downloads guide.json, one country index, sometimes sport.json, and one channel file.
//
// Usage: node build_guide.js [folder with already downloaded *.xml.gz files] [folder with the previous output]
const fs = require('fs'), zlib = require('zlib'), path = require('path'), L = require('./logo-names.js'), {fixShifts} = require('./fix_shifts.js');
const {createHash} = require('node:crypto');
const {execFileSync} = require('node:child_process');
const {Readable} = require('node:stream');

const FULL = ['cz', 'sk', 'uk', 'ie', 'us', 'ca', 'de', 'at', 'pl', 'hu', 'se', 'no', 'dk', 'fi', 'nl', 'au', 'nz', 'my', 'sg', 'it', 'fr', 'es', 'pt', 'hr', 'rs', 'ba', 'tr', 'ro', 'bg'];
const LEGACY = ['cz', 'sk', 'uk', 'ca', 'us'];
// Files that are not a country's TV: catalogues of streaming services, radio, music, religion.
const SKIP = /^(ALL_SOURCES|PLEX|RAKUTEN|DISTROTV|AMCCHANNELS|PEACOCK|MUSICBOX|DUMMY|TBNPLUS|WHALETVPLUS|DELUXEMUSIC|AUDACY|ALJAZEERA|ASIANTELEVISION|DRAFTKINGS|viva-russia)/i;
// Files that only carry sport: every channel counts, under the land "int".
const SPORT_FILES = /^(BEIN|SPORTKLUB|SSPORTPLUS|THESPORTPLUS|RALLY_TV|DIRECTVSPORTS|FANDUEL|US_SPORTS)/i;
const LAND_OF = {UK: 'uk', GB: 'uk', US: 'us', US_LOCALS: 'us', US_SPORTS: 'us', FANDUEL: 'us'};
const SPORT = /sport|sports|espn|bein|eurosport|dazn|arena|supersport|tnt sp|premier|\bnba\b|\bnfl\b|\bnhl\b|\bmlb\b|golf|tennis|racing|motor|\bf1\b|fight|\bufc\b|\bwwe\b|box(ing)?\b|football|futbol|fútbol|calcio|ligue|liga|setanta|sportklub|sport klub|nova sport|digi sport|ziggo|viaplay|v sport|cosmote|deportes|esporte|sportv|\btsn\b|sportsnet|astro|star sports|ten sports|willow|optus|kayo|fanduel|bally|nesn|\bmsg\b|marquee|rally|motorvision|automoto|extreme|outdoor|hunting|fishing|polsat sport|canal\+ ?(sport|premier|foot)|eleven|elevensports|match|hockey|ski|cycling|velo|fussball|fußball|urheilu|fotboll|fotball|fodbold|matchi|stöd 2 sport|ssport|tivibu|sky sp|sky sport|sky racing|racing tv|at the races|premier sports|prime video|movistar|gol\b|goltv|tyc|tudn|claro sports|directv sports|win sports|sportitalia|rai sport|sport tv|benfica|porto canal|sporting tv|ziggo sport|play sports|vrt sport|rmc sport|l'equipe|equipe|ertsport|novasports|arena sport|max sport|ring|diema sport|tring sport|supersport|ss |super sport|kass|alkass|ad sport|dubai sport|abu dhabi sport|ksa sport|ssc|on time sport|t sports|ptv sports|sony (six|ten|sports)|jio|fox sports|foxtel|bt sport|tnt sports|channel 4 sport/i;

const BASE = 'https://epgshare01.online/epgshare01/';
const local = process.argv[2], out = path.join(__dirname, 'out'), now = Date.now() / 1000;
const shifts = {};
const FROM = now - 10800, TO = now + 129600;

// Both webOS guide readers accept only [a-z0-9]. Never derive a path from
// programme order, mutable display names or the position in the channel list.
function channelFile(land, id) {
  return land + createHash('sha256').update(land + '\0' + id).digest('hex').slice(0, 24);
}

function previousGuide() {
  let dir = process.argv[3];
  if (!dir && !local && process.env.GITHUB_ACTIONS === 'true') {
    dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'lf-guide-'));
    try {
      execFileSync('git', ['fetch', '--depth=1', '--no-tags', 'origin', 'refs/heads/data']);
      execFileSync('git', ['--work-tree=' + dir, 'restore', '--source=FETCH_HEAD', '--worktree', '--', '.']);
    } catch (e) { console.log('No previous guide:', e.message); return null; }
  }
  if (!dir) return null;
  const rows = fs.existsSync(path.join(dir, 'rows.json')) ? JSON.parse(fs.readFileSync(path.join(dir, 'rows.json'), 'utf8')).ch
    : JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8')).ch;
  if (!Array.isArray(rows)) throw Error('Invalid previous index');
  const legacy = fs.existsSync(path.join(dir, 'index.json')) ? JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8')) : {};
  // Files moved by fix_shifts.js last time: their schedules are read back unmoved.
  let shifts = {};
  try { shifts = JSON.parse(fs.readFileSync(path.join(dir, 'shifts.json'), 'utf8')) || {}; } catch (e) {}
  return {dir, rows, legacy, shifts};
}

// A new XML file can start at local midnight, hours after the refresh.
// Keep only the previous schedule's still-current, contiguous prefix for
// the same stable channel ID. Never truncate or displace a fresh programme.
function fillLeadingGap(previous, file, list) {
  if (!previous || !list.length || list[0][0] <= now) return;
  const src = path.join(previous.dir, 'ch', file + '.json');
  if (!fs.existsSync(src)) return;
  const back = (previous.shifts && previous.shifts[file]) || 0;
  const old = JSON.parse(fs.readFileSync(src, 'utf8')).map(p => [p[0] - back, p[1] - back, p[2]]);
  const prefix = [];
  let cursor = now;
  for (const [s,e,t] of old) {
    if (e <= cursor) continue;
    if (s > cursor || (prefix.length && s !== cursor) || e > list[0][0] ||
        !usableListing(s, e, t)) break;
    prefix.push([s,e,t]);
    cursor=e;
  }
  if (prefix.length) list.unshift(...prefix);
}

// Keeps what a failed feed published last time, as long as it still has programmes ahead.
function migrate(previous, rows, available, wanted) {
  if (!previous) return;
  const ch = path.join(previous.dir, 'ch');
  // Leave the last positional files of 0.5.9–0.5.10 untouched for TVs holding a six-hour index.
  const old = previous.legacy;
  // Start one grace period only when importing a positional index.
  const legacyUntil = old.legacyUntil || (!old.stable && previous.rows.some(
    row => /^[a-z0-9]{1,10}$/.test(row[2])) ? Math.ceil(now) + 6*3600 : 0);
  if (legacyUntil > now) {
    for (const f of fs.readdirSync(ch, {withFileTypes: true})) {
      if (f.isFile() && /^[a-z0-9]{1,10}\.json$/.test(f.name)) fs.copyFileSync(path.join(ch, f.name), path.join(out, 'ch', f.name));
    }
  }
  const retained = new Set(), keep = new Set();
  for (const row of previous.rows) {
    const [, land, file] = row;
    if (available.has(land) || !wanted.has(land)) continue;
    if (!(/^[a-z]{2,3}[a-f0-9]{24}$/.test(file) && file.startsWith(land))) continue;
    const from = path.join(ch, file + '.json');
    if (!keep.has(file)) {
      if (!fs.existsSync(from)) continue;
      const list = JSON.parse(fs.readFileSync(from, 'utf8')).filter(p => usableListing(p[0], p[1], p[2]));
      if (!list.some(p => p[1] > now)) continue;
      fs.writeFileSync(path.join(out, 'ch', file + '.json'), JSON.stringify(list));
      if (previous.shifts && previous.shifts[file]) shifts[file] = previous.shifts[file];
      keep.add(file); retained.add(land);
    }
    rows.push(row);
  }
  if (keep.size) console.log('Kept', keep.size, 'schedules of feeds that failed:', [...retained].join(' '));
  return legacyUntil > now ? legacyUntil : 0;
}

// A placeholder is not a programme. Ignore it so the next valid source can win.
// Keep the 24-hour limit in sync with the guide readers on TV and mobile.
function usableListing(start, stop, title) {
  return Number.isFinite(start) && Number.isFinite(stop) && stop > start && stop - start <= 86400 &&
    typeof title === 'string' && title.trim() !== '' && !/^no (?:information|data|epg)(?: available)?[.!]?$/i.test(title.trim());
}

function time(s) { // "20261219210000 +0100" -> seconds
  const m = /^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)\s*([+-])(\d\d)(\d\d)/.exec(s || '');
  if (!m) return 0;
  const t = Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]) / 1000;
  return t - (m[7] === '+' ? 1 : -1) * (m[8] * 3600 + m[9] * 60);
}
function text(s) {
  return s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (a, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&#(\d+);/g, (a, n) => String.fromCodePoint(+n)).replace(/&amp;/g, '&').trim();
}
// Listings shorten or decorate names: "SkySpMainEvHD", "SkySp Fball", "ComedyCentHD", "U and Dave", "[SVT1HD] SVT1 HD", "SK 1 HD (HR)", "Alkass_1_AR".
function expand(s) {
  return s.replace(/^\[[^\]]*\]\s*/, '').replace(/^NEW_/, '').replace(/_(ENGLISH|FRENCH)?_?DIGITAL.*$/i, '').replace(/_/g, ' ').replace(/-/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/\bSky ?Sp\b\s*\+/g, 'Sky Sports Plus ').replace(/\bSky ?Sp\b/g, 'Sky Sports')
    .replace(/\bMain Ev\b/g, 'Main Event').replace(/\bF ?ball\b/g, 'Football').replace(/\bBox ?Off\b/g, 'Box Office').replace(/\bTNTS\b/g, 'TNT Sports')
    .replace(/\bCent\b/g, 'Central').replace(/\bDisc\.\s*/g, 'Discovery ').replace(/\bNetwrk\b|\bNet\b(?= HD|$)/g, 'Network').replace(/\bPlnt\b/g, 'Planet')
    .replace(/\bCrime\s*\+\s*Inv\b/g, 'Crime & Investigation').replace(/^U and /, 'U&').replace(/\bLon\b/g, 'London').replace(/\bSci\b/g, 'Science')
    .replace(/^Sky (Action|Family|Greats|Premiere|Thriller|Drama|Animation|Disney|Select|Hits|Sc ?Fi\/Hor|Sci-Fi)\b/, 'Sky Cinema $1').replace(/\bSc ?Fi\/Hor\b/, 'Sci-Fi & Horror')
    .replace(/^SK (\d+)/, 'Sport Klub $1').replace(/\s+(AR|EN)$/, '').replace(/\s+/g, ' ').trim();
}
// "KSMS-DT", "WNYT-TV" -> "ksms", "wnyt": the call sign the app finds in "NBC Albany New York WNYT TV".
function callSign(s) {
  const m = /^([KW][A-Z]{2,3})(?:[- ](?:DT\d?|TV|CD|LD|LP|D\d?|HD))?$/.exec(s.trim());
  return m ? m[1].toLowerCase() : '';
}

function isTimeshift(n) {
  return /\+\s?\d{1,2}(?:\s*(?:hd|sd|fhd|uhd|h|tv))?\s*$/i.test(String(n).trim()) && !/\b(?:canal|movistar|m|dazn|sport|sports)\s?\+\s\d/i.test(String(n));
}

function landOf(name) {
  const code = name.replace(/\d+$/, '');
  return LAND_OF[code] || (/^[A-Z]{2}$/.test(code) ? code.toLowerCase() : 'int');
}

// Reads one gzip XMLTV file element by element, so files of half a gigabyte (US locals) fit in memory.
async function readXml(name, onChannel, onProgramme) {
  let stream;
  if (local) {
    const f = path.join(local, 'epg_ripper_' + name + '.xml.gz'), g = path.join(local, name + '.xml.gz');
    stream = fs.createReadStream(fs.existsSync(f) ? f : g);
  } else {
    const r = await fetch(BASE + 'epg_ripper_' + name + '.xml.gz', {signal: AbortSignal.timeout(300000)});
    if (!r.ok) throw Error(name + ': HTTP ' + r.status);
    stream = Readable.fromWeb(r.body);
  }
  const gz = stream.pipe(zlib.createGunzip());
  gz.setEncoding('utf8');
  let buf = '';
  const re = /<channel id="([^"]+)"[^>]*>([\s\S]*?)<\/channel>|<programme ([^>]*)>([\s\S]*?)<\/programme>/g;
  for await (const chunk of gz) {
    buf += chunk;
    let last = 0, m;
    re.lastIndex = 0;
    while ((m = re.exec(buf))) {
      if (m[1] !== undefined) onChannel(m[1], m[2]); else onProgramme(m[3], m[4]);
      last = re.lastIndex;
    }
    buf = buf.slice(last);
    if (buf.length > 4e6) buf = buf.slice(buf.lastIndexOf('<')); // never let one broken record grow without end
  }
}

// Czech listings from tv.seznam.cz: Czech titles for Czech and Slovak channels. The epgshare01 file for CZ
// also carries Croatian, Polish, Hungarian and German feeds under the same names (Sport1, Nickelodeon,
// Eurosport…), so these rows come first and win for land "cz". A failure here never stops the build.
const SZN = 'https://tv.seznam.cz/api/', SZN_HEADERS = {Accept: 'application/vnd.seznam.tv.api+hal+json;profile=web;version=1', 'User-Agent': 'LiveFlowGuide/1.0 (personal TV guide)'};
async function sznJson(p) {
  for (let t = 0; t < 3; t++) {
    try {
      const r = await fetch(SZN + p, {headers: SZN_HEADERS, signal: AbortSignal.timeout(30000)});
      if (r.ok) return await r.json();
      if (r.status < 500) throw Error('HTTP ' + r.status);
    } catch (e) { if (t === 2) throw e; }
    await new Promise(r => setTimeout(r, 2000 * (t + 1)));
  }
}
// HAL sends a single item as an object instead of a one-item list (seen since 30 Dec 2026).
const hal = x => Array.isArray(x) ? x : x && typeof x === 'object' ? [x] : [];
function pragueDay(sec) { return new Date(sec * 1000).toLocaleDateString('sv-SE', {timeZone: 'Europe/Prague'}); }
let sznEvents = 0;
async function seznam(rows, seen, ids, available) {
  if (local && !process.env.SEZNAM) return 0;
  const types = await sznJson('channel_types');
  const idList = [...new Set(hal(types._embedded['tv:channel_type']).flatMap(t => hal(t.channels)))].sort((a, b) => a - b);
  const names = new Map(), lists = new Map();
  const days = [...new Set([now - 10800, now, now + 86400, now + 129600].map(pragueDay))];
  for (let i = 0; i < idList.length; i += 25) {
    const part = idList.slice(i, i + 25);
    for (const day of days) {
      const d = await sznJson('schedules?channel_ids=' + part.join('%2C') + '&day=' + day);
      for (const s of hal((d._embedded || {})['tv:schedule'])) {
        const id = +(/\/schedule\/(\d+)/.exec(((s._links || {}).self || {}).href || '') || [])[1];
        if (!id) continue;
        const list = lists.get(id) || [];
        for (const p of hal((s._embedded || {})['tv:programme'])) {
          if (!p.name || !(p.time_to > p.time_from) || p.time_to < FROM || p.time_from > TO) continue;
          list.push([p.time_from, p.time_to, String(p.name).slice(0, 200)]);
        }
        lists.set(id, list);
      }
    }
    for (const id of part) if (!names.has(id)) names.set(id, null);
  }
  await Promise.all([...lists.keys()].map(async id => {
    try { names.set(id, (await sznJson('channel/' + id)).name.trim()); } catch (e) {}
  }));
  const chans = [];
  for (const [id, list] of lists) {
    const name = names.get(id);
    if (!name || !list.some(p => p[1] > now)) continue;
    const land = / SK$/.test(name) ? 'sk' : 'cz', base = name.replace(/ SK$/, '');
    let keys = L.logoKeys(base).keys.filter(k => k[0] !== '~' && k[0] !== '^' && k.length > 1);
    if (/^[čc]t\s*:?\s*d$/i.test(base)) keys = ['ctd', 'ctdecko', 'decko'];
    if (!keys.length) continue;
    const seenStart = new Set(), uniq = list.sort((x, y) => x[0] - y[0]).filter(p => !seenStart.has(p[0]) && seenStart.add(p[0]));
    chans.push({id, name, land, keys, list: uniq, sport: SPORT.test(name)});
  }
  let count = 0;
  for (const pass of [0, 1]) for (const c of chans) {
    const file = channelFile(c.land, 'seznam' + c.id);
    for (const k of pass ? c.keys.slice(1) : c.keys.slice(0, 1)) {
      const sig = c.land + ' ' + k;
      if (seen.has(sig)) continue;
      seen.add(sig);
      rows.push(c.sport ? [k, c.land, file, 1] : [k, c.land, file]);
      if (!ids.has(file)) {
        ids.add(file); count++; sznEvents += c.list.length;
        fs.writeFileSync(path.join(out, 'ch', file + '.json'), JSON.stringify(c.list));
        available.add(c.land);
      }
    }
  }
  console.log('tv.seznam.cz →', chans.length, 'channels,', count, 'kept');
  return count;
}

async function fileList() {
  if (local) return fs.readdirSync(local).filter(f => f.endsWith('.xml.gz')).map(f => f.replace(/^epg_ripper_/, '').replace(/\.xml\.gz$/, ''));
  const r = await fetch(BASE, {signal: AbortSignal.timeout(60000)});
  if (!r.ok) throw Error('List: HTTP ' + r.status);
  return [...new Set([...(await r.text()).matchAll(/href="epg_ripper_([A-Za-z0-9_.-]+)\.xml\.gz"/g)].map(m => m[1]))];
}

(async () => {
  const previous = previousGuide();
  fs.rmSync(out, {recursive: true, force: true});
  fs.mkdirSync(path.join(out, 'ch'), {recursive: true});
  fs.mkdirSync(path.join(out, 'idx'), {recursive: true});
  const names = (await fileList()).filter(n => !SKIP.test(n)).sort();
  const rows = [], seen = new Set(), available = new Set(), wanted = new Set(FULL), ids = new Set();
  let files = 0, events = 0;
  try { files += await seznam(rows, seen, ids, available); events += sznEvents; } catch (e) { console.log('skipped tv.seznam.cz', e.message); }
  for (const name of names) {
    const land = landOf(name), full = FULL.includes(land), sportFile = SPORT_FILES.test(name);
    wanted.add(land);
    const chans = new Map(), progs = new Map();
    try {
      await readXml(name, (id, body) => {
        const names = [...body.matchAll(/<display-name[^>]*>([\s\S]*?)<\/display-name>/g)].map(x => text(x[1]));
        chans.set(id, names);
      }, (a, body) => {
        const id = (/channel="([^"]+)"/.exec(a) || [])[1];
        if (!id) return;
        const start = time((/start="([^"]+)"/.exec(a) || [])[1]), stop = time((/stop="([^"]+)"/.exec(a) || [])[1]);
        if (!start || stop <= start || stop < FROM || start > TO) return;
        const title = text((/<title[^>]*>([\s\S]*?)<\/title>/.exec(body) || [])[1] || '');
        if (!usableListing(start, stop, title)) return;
        if (!progs.has(id)) progs.set(id, []);
        progs.get(id).push([start, stop, title.slice(0, 200)]);
      });
    } catch (e) { console.log('skipped', name, e.message); continue; }
    let kept = 0;
    // Break ties consistently, independent of the order of the XMLTV records.
    for (const id of Array.from(progs.keys()).sort()) {
      const list = progs.get(id), c = chans.get(id);
      if (!c || !list.some(p => p[1] > now)) continue;
      const raw = c.concat([id.replace(/\.[a-z0-9_]{2,12}$/i, '').replace(/\./g, ' ')]);
      // Timeshift feeds ("Film4+1", "Channel.4+1.uk", "Prima +2") run hours behind the channel.
      // Their names reduce to the channel's key, so they would take its place. The apps never
      // ask for a guide for +1 channels, so they are left out.
      if (raw.some(isTimeshift)) continue;
      const sport = sportFile || raw.some(n => SPORT.test(n));
      if (!full && !sport) continue;
      // Nordic listings mix countries and say which: "Eurosport 1 Denmark (DK,da-DK)".
      const tag = raw.map(n => /\(([A-Z]{2}),\s*[a-z]{2}(?:-[A-Z]{2})?\)\s*$/.exec(n)).filter(Boolean)[0];
      const tagged = tag && /^(DK|NO|SE|FI)$/.test(tag[1]) ? tag[1].toLowerCase() : '';
      const rowLand = sportFile && !LAND_OF[name.replace(/\d+$/, '')] ? 'int' : tagged || land;
      if (!full && FULL.includes(rowLand) && !sport) continue;
      const file = channelFile(rowLand, id);
      if (ids.has(file)) continue;
      const keys = new Set();
      // The logo matcher can parse ČT:D as a country prefix or a feed suffix.
      if (land === 'cz' && raw.some(n => /^(?:[čc]t\s*:?\s*(?:d|d[eé][cč]ko)|d[eé][cč]ko)(?:\s+HD)?$/i.test(n.trim()))) {
        keys.add('ctd'); keys.add('ctdecko'); keys.add('decko');
      }
      for (const n of raw.concat(raw.map(expand))) {
        for (const k of L.logoKeys(n).keys) if (k[0] !== '~' && k[0] !== '^' && k.length > 1) keys.add(k);
        if (land === 'us') { const s = callSign(n); if (s) keys.add(s); }
      }
      const before = rows.length;
      for (const k of keys) {
        const sig = rowLand + ' ' + k;
        if (seen.has(sig)) continue;
        seen.add(sig);
        rows.push(sport ? [k, rowLand, file, 1] : name.startsWith('US_LOCALS') ? [k, rowLand, file, 0] : [k, rowLand, file]);
      }
      if (rows.length === before) continue;
      list.sort((x, y) => x[0] - y[0]);
      fillLeadingGap(previous, file, list);
      ids.add(file);
      fs.writeFileSync(path.join(out, 'ch', file + '.json'), JSON.stringify(list));
      files++; kept++;
      events += list.length;
      available.add(rowLand);
    }
    console.log(name, '→', rowLandLabel(name, land, sportFile), chans.size, 'channels,', progs.size, 'with programmes,', kept, 'kept');
  }
  if (!files) throw Error('No current schedules. Keeping the last published guide.');
  // Copies of one channel that disagree by whole hours: the outvoted copy has a wrong UTC offset.
  for (const x of fixShifts(out, rows.map(r => [r[0], r[1], r[2]]))) {
    shifts[x.file] = x.hours * 3600;
    console.log('  moved', x.land, x.keys, (x.hours > 0 ? '+' : '') + x.hours, 'h, votes', x.votes);
  }
  const legacyUntil = migrate(previous, rows, available, wanted);
  fs.writeFileSync(path.join(out, 'shifts.json'), JSON.stringify(shifts));

  const lands = {}, sport = [];
  for (const r of rows) {
    (lands[r[1]] = lands[r[1]] || []).push([r[0], r[2]]);
    if (r[3] === 1) sport.push([r[0], r[1], r[2]]);
  }
  for (const land of Object.keys(lands)) fs.writeFileSync(path.join(out, 'idx', land + '.json'), JSON.stringify({ch: lands[land]}));
  fs.writeFileSync(path.join(out, 'sport.json'), JSON.stringify({ch: sport}));
  fs.writeFileSync(path.join(out, 'rows.json'), JSON.stringify({ch: rows}));
  const legacy = {v: 1, stable: true, built: Math.round(now), ch: rows.filter(r => LEGACY.includes(r[1]) && r[3] !== 0).map(r => [r[0], r[1], r[2]])};
  if (legacyUntil) legacy.legacyUntil = legacyUntil;
  fs.writeFileSync(path.join(out, 'index.json'), JSON.stringify(legacy));
  // The Manager's logo picker (every tv-logos logo), published next to the guide.
  if (fs.existsSync(path.join(__dirname, 'logos.json'))) fs.copyFileSync(path.join(__dirname, 'logos.json'), path.join(out, 'logos.json'));
  fs.writeFileSync(path.join(out, 'guide.json'), JSON.stringify({v: 2, built: Math.round(now), lands: Object.keys(lands).sort(), full: FULL}));
  console.log(files, 'channel files,', events, 'programmes,', rows.length, 'names,', sport.length, 'sport names,', Object.keys(lands).length, 'countries');
})().catch(e => { console.error(e); process.exit(1); });

function rowLandLabel(name, land, sportFile) {
  return (sportFile && !LAND_OF[name.replace(/\d+$/, '')] ? 'int' : land) + (FULL.includes(land) ? ' (all)' : ' (sport)');
}
