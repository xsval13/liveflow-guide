// Run from the web checkout with PACK pointing to main/pack/pack.json.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm'), path = require('node:path');
const pack = fs.readFileSync(process.env.PACK || '../main/pack/pack.json','utf8');
function app() {
  const c = {localStorage:{getItem:k=>k==='lfPack1'?pack:null},
    now:()=>0, document:{addEventListener(){}}, setTimeout(){}, setInterval(){},
    addEventListener(type, cb){if(type==='load')this.setup=cb},
    api:async()=>({epg_listings:['provider']}),streamIds:['1'],channels:[]};
  c.window=c;
  vm.createContext(c);
  for(const name of ['station-index','station-urls','logos','logo-rules','listings','logo-names','guide-lookup','now-playing','pack'])
    vm.runInContext(fs.readFileSync(path.join(__dirname,name+'.js'),'utf8'),c,{filename:name+'.js'});
  c.setup();
  return c;
}
test('guide variants retain Live, market and direction while sharing logo rules',async()=>{
  const c=app();
  for(const [name,ref] of [
    ['US: MTV LIVE HD','us:mtvlive'],['US: MTV HD','us:mtvmusictelevision'],
    ['US: Fanduel Sports South West HD','us:fanduelsportsnetworksouthwest'],
    ['US: Fanduel Sports South East HD','us:fanduelsportsnetworksoutheast'],
    ['CAN: CTV OTTAWA','ca:cjoh'],['CAN: CTV MONTREAL','ca:cfcf'],['CAN: CTV KITCHENER','ca:ckco'],
    ['AU: 9Life (WA)','au:9lifeperth'],['AU: 9Go! (SA)','au:9goadelaide'],
    ['AU: Channel 9 (VIC)','au:9melbourne'],['AU: 9Rush (Gold Coast)','au:9rushbrisbane'],
    ['AU: 9Gem (NSW)','au:9gemsydney'],['AU: 9 Gem HD','au:9gemsydney'],
    ['CAN: TSN Sport 2','ca:tsn2'],['SK: STV1','sk:jednotka'],['CZ: Seznam TV','cz:seznamcz']
  ]){
    const [country,key]=ref.split(':');
    c.guideIdx=async p=>{assert.equal(p,'idx/'+country);return {[key]:'matched'}};
    c.guideMeta=async()=>null;
    assert.equal(await c.guideLookup(name,''),'matched', name);
  }
  c.guideIdx=async()=>({mtvmusictelevision:'wrong'});
  assert.equal(await c.guideLookup('US: MTV Live HD',''),'');
  assert.equal(await c.guideLookup('US: HGTV HD West',''),'');
  assert.match(c.brandLogo('PL: Canal+ Live 2 HD',''),/\/canal-plus-fr\.png$/);
  assert.match(c.brandLogo('NZ: ESPN FHD  ',''),/\/espn-au\.png$/);
});
test('Listed stations skip the provider guide, other stations still request it',async()=>{
  const c=app();
  // UK sports channels use the LiveFlow guide since providers sent them with shifted times.
  const skip=n=>/Ultimate|TNT|Sky Sports Main/.test(n);
  for(const enabled of [false,true]){
    c.extraGuide=enabled;
    for(const name of ['UK: TNT Sport Ultimate 4K','UK: TNT Sports Ultimate 4K (B)','UK: TNT Sport 1 HD','UK: Sky Sports Main Event','UK: BBC One HD','DE: Sky Sport 1 HD']){
      c.channels=[[name]];
      const x=await c.api({},'get_short_epg',{stream_id:1});
      assert.equal(x.epg_listings.length,skip(name)?0:1,name);
    }
  }
  assert(c.goodName('This Is TNT Sports Ultimate'));
  assert(c.goodName('No Country for Old Men'));
  assert(c.goodName('Next game: Boston Bruins at New York Islanders'));
  for(const t of ['TBD','OFF AIR','SIGN OFF','No EPG','No live events scheduled',' '])assert.equal(c.goodName(t),false,t);
});
