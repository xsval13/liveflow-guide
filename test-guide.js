// Run with node --test test-guide.js. No network or provider account needed.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {gzipSync} = require('node:zlib');
const {spawnSync} = require('node:child_process');

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'guide-test-'));
  t.after(() => fs.rmSync(dir, {recursive:true, force:true}));
  for (const file of ['build_guide.js', 'fix_shifts.js', 'logo-names.js'])
    fs.copyFileSync(path.join(__dirname, file), path.join(dir, file));
  const ts = delta => new Date(Date.now()+delta).toISOString().slice(0,19).replace(/\D/g,'')+' +0000';
  function build(name, sources, old, fails = false) {
    const input=path.join(dir, name+'-xml');
    fs.mkdirSync(input);
    for(const [country, rows] of Object.entries(sources)){
      const xml = '<tv>'+rows.map(([id,n])=>'<channel id="'+id+'"><display-name>'+n+'</display-name></channel>').join('')+
        rows.map(([id,n,start=-3600000,end=3600000])=>'<programme channel="'+id+'" start="'+ts(start)+'" stop="'+ts(end)+'"><title>'+n+'</title></programme>').join('')+'</tv>';
      fs.writeFileSync(path.join(input,country+'.xml.gz'),gzipSync(xml));
    }
    const p = spawnSync(process.execPath,['build_guide.js',input].concat(old?[old.dir]:[]),{cwd:dir,encoding:'utf8'});
    if (fails) { assert.notEqual(p.status,0); assert.match(p.stderr,/No current schedules/);return; }
    assert.equal(p.status,0,p.stderr);
    const result=path.join(dir,name);
    fs.renameSync(path.join(dir,'out'),result);
    const data=JSON.parse(fs.readFileSync(path.join(result,'index.json')));
    const lookup=new Map(data.ch.map(([k,c,f])=>[c+'/'+k,f]));
    assert.equal(lookup.size,data.ch.length);
    const events=f=>JSON.parse(fs.readFileSync(path.join(result,'ch',f+'.json')));
    for (const f of lookup.values()) { assert.match(f,/^[a-z0-9]+$/); assert.ok(events(f).length); }
    return {dir:result, data, events, lookup:key=>lookup.get(key)};
  }
  return {dir,build};
}
test('feed order, insertion, partial outage, rename and recovery',t=>{
  const {build}=fixture(t);
  const a=['a.cz','ČT1'],b=['b.cz','ČT2'],c=['c.cz','ČT24'],d=['d.cz','ČT :D'];
  const uk=[['b.cz','SkySpMainEvHD']];
  const one=build('one',{CZ1:[a,b,c,d],UK1:uk});
  assert.equal(one.events(one.lookup('cz/ctd'))[0][2],d[1]);
  assert.ok(one.lookup('uk/skysportsmainevent'));
  assert.notEqual(one.lookup('cz/ct2'),one.lookup('uk/skysportsmainevent'));
  const two=build('two',{CZ1:[c,b,['00.cz','Nova']]},one);
  assert.equal(two.lookup('cz/ct1'),undefined);
  assert.equal(two.lookup('cz/ct2'),one.lookup('cz/ct2'));
  assert.equal(two.lookup('cz/ct24'),one.lookup('cz/ct24'));
  assert.equal(two.lookup('uk/skysportsmainevent'),one.lookup('uk/skysportsmainevent'));
  assert.equal(two.events(one.lookup('cz/ct2'))[0][2],'ČT2');
  const three=build('three',{CZ1:[['b.cz','New name'],a,c],UK1:uk},two);
  assert.equal(three.lookup('cz/newname'),one.lookup('cz/ct2'));
  assert.equal(three.lookup('cz/ct1'),one.lookup('cz/ct1'));
  build('empty',{},three,true);
});
test('migration keeps the last numbered files for old clients without reassigning them',t=>{
  const {dir,build}=fixture(t);
  const v1=path.join(dir,'old');
  fs.mkdirSync(path.join(v1,'ch'),{recursive:true});
  fs.writeFileSync(path.join(v1,'index.json'),JSON.stringify({v:1,ch:[['ct1','cz','2g']]}));
  const list=[[1,Math.floor(Date.now()/1000)+3600,'Original']];
  fs.writeFileSync(path.join(v1,'ch','2g.json'),JSON.stringify(list));
  const data={CZ1:[['CT2.cz','ČT2']]};
  const first=build('first',data,{dir:v1});
  assert.deepEqual(first.events('2g'),list);
  assert.notEqual(first.lookup('cz/ct2'),'2g');
  const second=build('second',data,first);
  assert.equal(second.data.legacyUntil,first.data.legacyUntil);
  assert.deepEqual(second.events('2g'),list);
  fs.writeFileSync(path.join(second.dir,'index.json'),JSON.stringify({...second.data,legacyUntil:1}));
  const last=build('last',data,second);
  assert.ok(!fs.existsSync(path.join(last.dir,'ch','2g.json')));
});
test('a late daily feed keeps only nonoverlapping current programmes for the same ID', t=>{
  const {build}=fixture(t);
  const old=build('old',{NZ1:[['a.nz','Sky Sport 1'],['b.nz','Sky Sport 2']]});
  const updated=build('updated',{NZ1:[
    ['a.nz','Late',7200000,10800000],['b.nz','Overlap',1800000,7200000],
    ['c.nz','Another',7200000,10800000]
  ]},old);
  const idx=JSON.parse(fs.readFileSync(path.join(updated.dir,'idx/nz.json'))).ch;
  const titles=k=>updated.events(idx.find(([name])=>name===k)[1]).map(row=>row[2]);
  assert.deepEqual(titles('late'),['Sky Sport 1','Late']);
  assert.deepEqual(titles('overlap'),['Overlap']);
  assert.deepEqual(titles('another'),['Another']);
});
