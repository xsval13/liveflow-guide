// Some XMLTV sources label times with the wrong UTC offset, so one copy of a channel runs an
// hour (or more) early or late. When the same channel exists in several files, the copies that
// agree outvote the one that does not, and that one is moved to match them.
//
// Only whole or half hours up to 3 hours are corrected, and never in countries with several time
// zones, where East and West feeds share a channel key and differ on purpose.
//
// Usage on a built guide folder: node fix_shifts.js out [--dry]
const fs = require('fs'), path = require('path');

const MULTIZONE = /^(us|ca|au|br|mx|ru|id|int|kz|ar|cl)$/;

function base(k) { return k.replace(/(hd|uhd|4k|fhd|sd)$/, ''); }

// rows: [[key, land, file], ...]. Returns [{file, hours, votes}], and rewrites the files unless dry.
function fixShifts(dir, rows, dry, log) {
  log = log || console.log;
  const keysOf = new Map(), landOf = new Map(), filesOfKey = new Map();
  for (const r of rows) {
    const k = base(r[0]);
    if (k.length < 3) continue;
    if (!keysOf.has(r[2])) keysOf.set(r[2], new Set());
    keysOf.get(r[2]).add(k);
    landOf.set(r[2], r[1]);
    if (!filesOfKey.has(k)) filesOfKey.set(k, new Set());
    filesOfKey.get(k).add(r[2]);
  }
  const wanted = new Set();
  for (const fs_ of filesOfKey.values()) if (fs_.size >= 2 && fs_.size <= 40) for (const f of fs_) wanted.add(f);
  const lists = new Map(), occ = new Map();
  for (const f of wanted) {
    let list;
    try { list = JSON.parse(fs.readFileSync(path.join(dir, 'ch', f + '.json'), 'utf8')); } catch (e) { continue; }
    lists.set(f, list);
    for (const p of list) {
      if (p[1] - p[0] < 1200) continue;
      const t = p[2].toLowerCase().replace(/\s+/g, ' ').trim();
      if (t.length < 4) continue;
      const k = t + '|' + (p[1] - p[0]);
      if (!occ.has(k)) occ.set(k, []);
      occ.get(k).push([f, p[0]]);
    }
  }
  const share = (a, b) => { const A = keysOf.get(a); for (const k of keysOf.get(b)) if (A.has(k)) return true; return false; };
  // deltas.get(a).get(b) = Map(seconds -> count), where seconds = start in b - start in a
  const deltas = new Map();
  for (const l of occ.values()) {
    if (l.length < 2 || l.length > 30) continue;
    for (let i = 0; i < l.length; i++) for (let j = 0; j < l.length; j++) {
      if (i === j || l[i][0] === l[j][0] || !share(l[i][0], l[j][0])) continue;
      const d = l[j][1] - l[i][1];
      if (Math.abs(d) > 4 * 3600) continue;
      if (!deltas.has(l[i][0])) deltas.set(l[i][0], new Map());
      const m = deltas.get(l[i][0]);
      if (!m.has(l[j][0])) m.set(l[j][0], new Map());
      const n = m.get(l[j][0]);
      n.set(d, (n.get(d) || 0) + 1);
    }
  }
  // For each file, the clear offset to each partner (at least 4 matching programmes, 60 % of them).
  const offset = new Map();
  for (const [a, m] of deltas) {
    const o = new Map();
    for (const [b, n] of m) {
      const tot = [...n.values()].reduce((x, y) => x + y, 0);
      const [d, c] = [...n.entries()].sort((x, y) => y[1] - x[1])[0];
      if (c >= 4 && c / tot >= 0.6) o.set(b, d);
    }
    if (o.size) offset.set(a, o);
  }
  const fixes = [];
  for (const [a, o] of offset) {
    if (MULTIZONE.test(landOf.get(a) || '')) continue;
    const votes = new Map();
    for (const [b, d] of o) {
      // A partner counts once per country, so one source copied into many files is one vote.
      const key = d + ' ' + landOf.get(b);
      votes.set(key, d);
    }
    const tally = new Map();
    for (const d of votes.values()) tally.set(d, (tally.get(d) || 0) + 1);
    const agree = tally.get(0) || 0;
    const best = [...tally.entries()].filter(e => e[0] !== 0).sort((x, y) => y[1] - x[1])[0];
    if (!best) continue;
    const [d, n] = best;
    // Nobody may agree with this copy: then it is the odd one out, not one side of a split.
    if (n < 2 || agree > 0 || d % 1800 !== 0 || Math.abs(d) > 3 * 3600) continue;
    // The partners that outvote this file must agree with each other.
    const partners = [...o.entries()].filter(e => e[1] === d).map(e => e[0]);
    let consistent = true;
    for (let i = 0; i < partners.length && consistent; i++) for (let j = i + 1; j < partners.length; j++) {
      const x = offset.get(partners[i]), y = x && x.get(partners[j]);
      if (y !== undefined && y !== 0) { consistent = false; break; }
    }
    if (!consistent) continue;
    fixes.push({file: a, land: landOf.get(a), keys: [...keysOf.get(a)].slice(0, 3).join(','), hours: d / 3600, votes: n + ':' + agree});
  }
  // Two copies that would both move were each other's evidence: leave both.
  const moving = new Set(fixes.map(x => x.file));
  for (let i = fixes.length - 1; i >= 0; i--) {
    const o = offset.get(fixes[i].file);
    if ([...o.entries()].some(e => e[1] === fixes[i].hours * 3600 && moving.has(e[0]))) fixes.splice(i, 1);
  }
  for (const x of fixes) {
    const list = lists.get(x.file), d = x.hours * 3600;
    for (const p of list) { p[0] += d; p[1] += d; }
    if (!dry) fs.writeFileSync(path.join(dir, 'ch', x.file + '.json'), JSON.stringify(list));
  }
  log('Time offsets corrected in', fixes.length, 'channel files' + (dry ? ' (dry run)' : ''));
  return fixes;
}

module.exports = {fixShifts};

if (require.main === module) {
  const dir = process.argv[2], rows = [];
  for (const f of fs.readdirSync(path.join(dir, 'idx'))) {
    const land = f.slice(0, -5);
    for (const [k, v] of JSON.parse(fs.readFileSync(path.join(dir, 'idx', f), 'utf8')).ch)
      for (const p of String(v).split('|')) rows.push([k, land, p.split(' ').pop()]);
  }
  for (const x of fixShifts(dir, rows, process.argv.includes('--dry'))) console.log(x.land, x.keys, x.hours > 0 ? '+' + x.hours : x.hours, 'h', 'votes', x.votes, x.file);
}
