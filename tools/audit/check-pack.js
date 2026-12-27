// No provider connection. Validate the public pack against a local data checkout.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {promisify} = require('node:util');
const exec = promisify(require('node:child_process').execFile);
const root = path.resolve(__dirname, '../..');
const base = path.join(root, 'pack');
const data = path.resolve(process.env.GUIDE || path.join(root, '../data'));
const pack = JSON.parse(fs.readFileSync(path.join(base,'pack.json')));
const meta = JSON.parse(fs.readFileSync(path.join(data,'guide.json')));
const read = f => JSON.parse(fs.readFileSync(path.join(data,f+'.json')));
const targets = new Set(), logos = new Set(), indexes = new Map(), missing = [], stale = [];
let gaps = 0, generic = 0;
function regex(s) {
  assert(typeof s === 'string' && s.length && s.length <= 300, 'Invalid pattern');
  return new RegExp(s, 'i');
}
function target(v) {
  if (v === '') return;
  assert.match(v,/^[a-z]{2,3}:[a-z0-9]+$/);
  targets.add(v);
}
assert.equal(pack.v,1);
assert(pack.rev && pack.logos.length <= 1200 && Object.keys(pack.guide).length <= 5000);
assert(pack.prefer.length <= 200 && pack.lands.length <= 100 && (pack.guideNames || []).length <= 500);
assert(pack.prefer.some(n=>regex(n).test('UK: TNT Sport Ultimate 4K')), 'Keep provider exclusion for Ultimate');
for (const [g,c] of pack.lands) { regex(g); assert.match(c,/^[a-z]{2,3}$/); }
for (const [key,v] of Object.entries(pack.guide)) {
  assert.match(key,/^[a-z]{2,3}\/[a-z0-9]+$/);
  target(v);
}
const names = new Set();
for (const [land,n,to] of pack.guideNames || []) {
  assert.match(land,/^[a-z]{2,3}$/);
  assert(n.startsWith('^') && n.endsWith('$'));
  regex(n);
  assert(!names.has(land+n), 'Duplicate variant '+n);
  names.add(land+n);
  target(to);
}
for (const r of pack.logos) {
  assert(r.g || r.n);
  for (const k of ['g','n','skip']) if (k in r) regex(r[k]);
  if (r.logo !== 'none') logos.add(r.logo);
}
// Only these match-only feeds have been observed to disappear between
// fixtures. A missing country index, duplicate key or broken file still fails.
const eventOnly = new Set(['my:astropremierleague3', 'my:astropremierleague4']);
for (const ref of targets) {
  const [cc,key] = ref.split(':');
  try {
    if (!indexes.has(cc)) indexes.set(cc,read('idx/'+cc).ch);
    const hits = indexes.get(cc).filter(x=>x[0]===key);
    if (!hits.length && eventOnly.has(ref)) {
      console.warn('::warning::No published schedule for event channel '+ref);
      gaps++;
      continue;
    }
    // The source stopped listing this channel. The apps then show no schedule for it, which is not
    // a broken pack: report it, do not fail. It works again by itself if the source brings it back.
    if (!hits.length) { stale.push(ref); continue; }
    assert.equal(hits.length,1);
    const id = hits[0][1];
    assert.match(id,/^[a-z0-9]+$/);
    const list = read('ch/'+id);
    assert(list.length && list.every(([s,e,t])=>Number.isFinite(s) && Number.isFinite(e) && s<e && typeof t==='string'));
    const usable = list.filter(([s,e,t]) => t.trim() && e-s<=86400 && !/^(?:off air|sign off|tba|tbd|no (?:information|data|programme|epg)(?: available)?|programming unavailable)$/i.test(t.trim()));
    const at = usable.find(([s,e])=>s<=meta.built && e>meta.built);
    if (!at || !usable.some(([s])=>s>=at[1])) {
      gaps++;
      console.warn('Incomplete current/next pair',ref);
    }
    if (!usable.length || usable.every(([, ,t])=>/^(?:this is |next game:|no live events?)/i.test(t))) {
      generic++;
      console.warn('Generic listing', ref);
    }
  } catch { missing.push(ref); }
}
console.log(targets.size,'guide targets,', gaps,'without a complete pair at build time,',generic,'generic schedules,',stale.length,'no longer in the guide data');
if (stale.length) {
  const users = ref => Object.entries(pack.guide).filter(([,v])=>v===ref).map(([k])=>k).concat((pack.guideNames||[]).filter(r=>r[2]===ref).map(r=>r[0]+' '+r[1]));
  const lines = stale.map(ref => '- `'+ref+'` used by '+users(ref).map(u=>'`'+u+'`').join(', '));
  console.warn('::warning::'+stale.length+' guide target(s) no longer published: '+stale.join(', '));
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, '### Guide targets the sources no longer list\n\nThese pack entries show no schedule until the source lists the channel again or the entry is removed.\n\n'+lines.join('\n')+'\n');
}
// GitHub's raw file host sometimes times out or rate-limits a burst of requests. Only a file that is
// really gone (404) or not a valid PNG fails the check; one that stays unreachable after several tries
// is reported as a warning, so a short outage on GitHub's side doesn't fail the run.
const unreachable=[];
async function remote(file) {
  let why='';
  for (let i=0;i<6;i++) {
    if (i) await new Promise(r=>setTimeout(r,1500*i*i));
    try {
      const r=await fetch(file,{signal:AbortSignal.timeout(25000)});
      if (r.status===404) throw Object.assign(new Error('404'),{gone:true});
      if (r.ok) return Buffer.from(await r.arrayBuffer());
      why='HTTP '+r.status;
    } catch (e) { if (e.gone) throw e; why=e.message; }
  }
  unreachable.push(file+' ('+why+')');
  return null;
}
async function png(file) {
  let buf;
  if (file.startsWith('https:')) {
    assert.match(file,/^https:\/\/raw\.githubusercontent\.com\/tv-logo\/tv-logos\/[\w.-]+\/countries\/[\w.+/-]+\.png$/i);
    if (!process.argv.includes('--images')) return;
    buf = await remote(file);
    if (!buf) return;
  } else {
    assert.match(file,/^[\w.+-]+\.png$/);
    buf = fs.readFileSync(path.join(base,'logos',file));
  }
  assert(buf.length>44 && buf.subarray(0,8).toString('hex')==='89504e470d0a1a0a' &&
    buf.readUInt32BE(16)>2 && buf.readUInt32BE(20)>2 && buf.includes(Buffer.from('IEND')));
}
const queue=[...logos];
async function worker() {
  while (queue.length) {
    const f=queue.pop();
    try { await png(f); } catch { missing.push(f); }
  }
}
Promise.all(Array.from({length:4},worker)).then(()=>{
  console.log(logos.size,'logo references. Remote image checks:',process.argv.includes('--images'));
  if(unreachable.length)console.warn('::warning::'+unreachable.length+' logo images could not be reached right now (not counted as errors): '+unreachable.slice(0,10).join(', '));
  if(missing.length){console.error('Check these references',missing);process.exitCode=1}
});
