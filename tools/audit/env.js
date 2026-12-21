// Loads the LG app's logo + guide code in Node with tiny DOM stubs, for auditing.
const fs=require('fs'),vm=require('vm');
const APP=process.env.APP||'../web';
function make(){
  const el=()=>({style:{},classList:{add(){},remove(){},contains(){return false}},appendChild(){},setAttribute(){},addEventListener(){},querySelector(){return null},querySelectorAll(){return[]},innerHTML:'',textContent:''});
  const ctx={console,setTimeout(){},clearTimeout,setInterval(){},addEventListener(type,fn){if(type==="load")this.loadPack=fn},Promise,Map,Set,JSON,Math,Date,RegExp,Object,Array,String,Number,Error,encodeURIComponent,decodeURIComponent,
    localStorage:{getItem(){return null},setItem(){},removeItem(){}},
    document:{createElement(){const e=el();Object.defineProperty(e,'innerHTML',{set(v){this._h=v;this.textContent=String(v).replace(/<[^>]*>/g,'').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,"'")},get(){return this._h||''}});return e},getElementById(){return el()},querySelector(){return el()},querySelectorAll(){return[]},addEventListener(){},body:el(),head:el()},
    navigator:{userAgent:'node'},XMLHttpRequest:function(){this.open=function(){};this.send=function(){}},Image:function(){},location:{href:''}};
  ctx.window=ctx;ctx.self=ctx;ctx.$=()=>el();
  vm.createContext(ctx);
  for(const f of ['station-index.js','station-urls.js','logos.js','logo-names.js','logo-index.js','logo-rules.js','guide-lookup.js'])
    vm.runInContext(fs.readFileSync(APP+'/'+f,'utf8'),ctx,{filename:f});
  if(process.env.PACK){
    const pk=fs.readFileSync(process.env.PACK,'utf8');
    ctx.localStorage={getItem(k){return k==='lfPack1'?pk:null},setItem(){},removeItem(){}};
    vm.runInContext("function nowFresh(){return null};var channels=[];var live=false;",ctx);
    vm.runInContext(fs.readFileSync(APP+'/pack.js','utf8'),ctx,{filename:'pack.js'});
  }
  return ctx;
}
module.exports={make};
