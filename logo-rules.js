// LiveFlow brand logo rules (0.5.18).
// Some channel families should always show one fixed logo, whatever the provider sends.
// The files (brand-*.png) ship with the app, so they also work without the logo directory.
// Order of logos for a channel: Manager pin, logo chosen on this TV, these rules, then the automatic sources.
var NHL_CLUBS=[
 ['ducks','ana'],['coyotes','ari'],['bruins','bos'],['sabres','buf'],['flames','cgy'],['hurricanes','car'],
 ['blackhawks','chi'],['avalanche','col'],['blue jackets','cbj'],['stars','dal'],['red wings','det'],['oilers','edm'],
 ['panthers','fla'],['kings','lak'],['wild','min'],['canadiens','mtl'],['predators','nsh'],['devils','njd'],
 ['islanders','nyi'],['rangers','nyr'],['senators','ott'],['flyers','phi'],['penguins','pit'],['sharks','sjs'],
 ['kraken','sea'],['blues','stl'],['lightning','tbl'],['maple leafs','tor'],['canucks','van'],['golden knights','vgk'],
 ['capitals','wsh'],['jets','wpg'],['mammoth','uta'],['utah','uta']
];
function brandLogo(name,group){
 let n=String(name||'').replace(/&amp;/g,'&').trim(),g=String(group||'').replace(/&amp;/g,'&').trim(),m;
 if(/^US\s*:\s*Fan\s*duel\s+Sports\b/i.test(n))return 'brand-fanduel-sports.png';
 if(/\beurosport\s*4k\b/i.test(n))return 'brand-eurosport-4k.png';
 if(/\bNHL\b/i.test(g)&&(m=/^US\s*:\s*NHL\s+(.+)$/i.exec(n))){
  let club=' '+m[1].toLowerCase().replace(/[^a-z ]+/g,' ').replace(/\s+/g,' ')+' ';
  for(let i=0;i<NHL_CLUBS.length;i++)if(club.indexOf(' '+NHL_CLUBS[i][0]+' ')>=0)return 'brand-nhl-'+NHL_CLUBS[i][1]+'.png';
 }
 // Other channels of the NHL group (Ice Center Pass 1-20 …) show NHL Center Ice.
 if(/\bNHL\b/i.test(g)&&/^US\s*:/i.test(n))return 'brand-nhl-center-ice.png';
 if((m=/^UK\s*:\s*Premier\s+Sports?\s*([12])\b/i.exec(n)))return 'brand-premier-sports-'+m[1]+'-uk.png';
 if(/^CZ\s*:\s*One\s*Play\s+Sport\s+MD\s*\d/i.test(n))return 'brand-oneplay-sport.png';
 if((m=/^(?:CZ|SK)\s*:\s*Canal\s*\+\s*Sport(?:\s+([1-8]))?(?=\s|$)(?!\s*360)/i.exec(n)))return 'brand-canal-plus-sport-'+(m[1]||'1')+'.png';
 // Whole provider groups last, so a channel with its own rule above keeps it.
 if(/^Canada\s*-\s*Sportsnet\s*\+/i.test(g)||/^CAN?\s*:\s*Sportsnet\s*\+/i.test(n))return 'brand-sportsnet-plus.png';
 if(/^Canada\s*-\s*TSN\s*\+/i.test(g)||/^TSN\s*\+/i.test(n))return 'brand-tsn-plus.png';
 if(/^USA\s*-\s*Paramount\s*\+/i.test(g)||/^US\s*:\s*Paramount\s*\+/i.test(n))return 'brand-paramount-plus.png';
 return '';
}
