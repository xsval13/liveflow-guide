// Channel logo matching by name. tools/build_logo_index.js uses the same functions to build logo-index.js.
// and look names up on the TV, so both sides always normalise names the same way.
var LOGO_WORDS = /^(hd|fhd|uhd|sd|hq|lq|4k|8k|hevc|h264|h265|hdr|1080|1080p|1080i|720|720p|576|576i|576p|25fps|50fps|60fps|fps|backup|alt|raw|vip|tv|p25|p50|p60|hdr10|uhd4k|4kuhd|fullhd|skygo|live)$/;
// iptv-org writes the United Kingdom as "uk". AR/AF/CAR/KRD in provider names mean Arabic, Africa,
// Caribbean and Kurdish, not Argentina or Afghanistan, so they give no country hint.
var LOGO_NOLAND = { ar: 1, af: 1, car: 1, krd: 1, pb: 1, su: 1, sw: 1, tm: 1, mlz: 1, bh: 1, lr: 1, tg: 1, ex: 1 };
var LOGO_LAND = { gb: 'uk', eng: 'uk', usa: 'us', can: 'ca', cro: 'hr', slo: 'si', aus: 'au', bel: 'be', sui: 'ch', gre: 'gr', ire: 'ie', isr: 'il', mex: 'mx', bra: 'br', ind: 'in', jpn: 'jp', kor: 'kr', ice: 'is', ger: 'de', cze: 'cz', svk: 'sk', pol: 'pl', hun: 'hu', aut: 'at', fra: 'fr', ita: 'it', esp: 'es', ned: 'nl', rom: 'ro', cro: 'hr', srb: 'rs', bul: 'bg', swe: 'se', nor: 'no', den: 'dk', fin: 'fi', por: 'pt', tur: 'tr', rus: 'ru', ukr: 'ua' };
var LOGO_WORDS_LAND = [[/\b(czech|cesk|cesko|czechia)/, 'cz'], [/\b(slovak|slovensk)/, 'sk'], [/\b(united kingdom|england|british|britain)/, 'uk'], [/\bcanad/, 'ca'], [/\b(united states|america)/, 'us'], [/\b(german|deutsch)/, 'de'], [/\b(austria|osterreich)/, 'at'], [/\b(polsk|poland|polish)/, 'pl'], [/\b(hungar|magyar)/, 'hu'], [/\b(france|french)/, 'fr'], [/\b(ital)/, 'it'], [/\b(spain|spanish|espan)/, 'es'], [/\b(netherland|dutch)/, 'nl'], [/\b(swed|svensk|sverige)/, 'se'], [/\b(norw|norsk|norge)/, 'no'], [/\b(denmark|danish|dansk|danmark)/, 'dk'], [/\b(finland|finnish|suomi)/, 'fi'], [/\b(portug)/, 'pt'], [/\b(turk|türk)/, 'tr'], [/\b(swiss|schweiz|switzerland)/, 'ch'], [/\b(belgi)/, 'be'], [/\b(croat|hrvat)/, 'hr'], [/\b(serbi|srbija)/, 'rs'], [/\b(australia)/, 'au'], [/\b(new zealand)/, 'nz'], [/\b(greece|greek)/, 'gr'], [/\b(romania)/, 'ro'], [/\b(ireland|irish)/, 'ie'], [/\b(brazil|brasil)/, 'br'], [/\b(mexic)/, 'mx']];
var LOGO_ORDER = ['cz', 'sk', 'uk', 'us', 'de', 'at', 'pl', 'hu', 'int'];
function logoPlain(s) {
  s = String(s || '').toLowerCase();
  try { s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); } catch (e) {}
  return s;
}
function logoLand(code) {
  code = String(code || '').toLowerCase();
  if (LOGO_NOLAND[code]) return '';
  if (LOGO_LAND[code]) return LOGO_LAND[code];
  return /^[a-z]{2}$/.test(code) ? code : '';
}
// Splits "CZ | Nova Cinema FHD" into the country hint "cz" and the bare name.
function logoParts(raw) {
  var s = logoPlain(raw).trim(), land = '', m;
  m = /^[\[(|]\s*([a-z]{2,3})\s*[\])|]\s*[:|\-\u2013]?\s*/.exec(s) || /^([a-z]{2,3})\s*[:|\u2013]\s*/.exec(s) || /^([a-z]{2,3})\s+-\s+/.exec(s);
  if (m && (logoLand(m[1]) || LOGO_NOLAND[m[1]] || /[:|\]]/.test(m[0]))) { land = logoLand(m[1]); s = s.slice(m[0].length); }
  return { land: land, name: s };
}
// Common short forms seen in provider playlists.
var LOGO_ALIAS = [[/\bng\b/g, 'nat geo'], [/\bnatgeo\b/g, 'nat geo'], [/\bnational geographic\b/g, 'nat geo'], [/\bf ?& ?h\b/g, 'fishing and hunting'], [/\bjoj ?\+/g, 'joj plus'], [/\bct ?:d\b/g, 'ct d'], [/\bsky sport (?=(main|premier|pl|f1|golf|arena|action|cricket|football|news|tennis|mix|racing|nfl|plus|box office)\b)/g, 'sky sports '], [/\bmain events\b/g, 'main event'], [/\bsky sports pl\b/g, 'sky sports premier league'], [/^(dajto|dajito)\b/, 'markiza dajto'], [/^doma\b/, 'markiza doma'], [/^krimi\b/, 'markiza krimi'], [/^premier sport$/, 'premier sport 1'], [/\bice cent(er|re) pass\b/g, 'center ice'], [/\bespn plus\b/g, 'espn+'], [/^t[ -]?home /, ''], [/\btv (\d{1,2})\b/g, 'tv$1'], [/\bbein sport\b/g, 'bein sports'], [/^bbc (1|one)\b/, 'bbc one'], [/^bbc (2|two)\b/, 'bbc two'], [/^bbc (3|three)\b/, 'bbc three'], [/^bbc (4|four)\b/, 'bbc four'], [/^itv$/, 'itv1'], [/\bsc ?-?fi\b/g, 'sci fi'], [/^bein (?!sports?\b|movies|series|drama|max|xtra|1|2|3)/, ''], [/\bn[ -]?tv\b/g, 'ntv'], [/\bdoku\b/g, 'docu'], [/\bpro ?7\b/g, 'prosieben'], [/\bkabel ?(1|one)\b/g, 'kabel eins'], [/\brtl ?(2|ii)\b/g, 'rtlzwei'], [/\brtl nitro\b/g, 'nitro'], [/\bard tagesschau\b/g, 'tagesschau'], [/\bsat ?1\b/g, 'sat1'], [/\bservus tv osterreich\b/g, 'servus tv']];
function logoKey(s) {
  s = logoPlain(s);
  for (var a = 0; a < LOGO_ALIAS.length; a++) s = s.replace(LOGO_ALIAS[a][0], LOGO_ALIAS[a][1]);
  s = s.replace(/&/g, ' and ').replace(/\+/g, ' plus ');
  s = s.replace(/[\[(][^\])]*[\])]/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
  var w = s.split(' '), out = [], i;
  for (i = 0; i < w.length; i++) if (w[i] && !LOGO_WORDS.test(w[i])) out.push(w[i]);
  return out.join('') || s.replace(/ /g, '');
}
// Names to try, most exact first: "nova cinema cz" -> ["novacinemacz", "novacinema"].
var LOGO_REGION = /\s+(east|west|pacific|atlantic|central|mountain|north|south|eastern|western|hd east|hd west)$/;
function logoKeys(raw) {
  raw = String(raw || '').replace(/([a-z0-9])(HD|FHD|UHD|SD|4K)\b/g, '$1 $2');
  var p = logoParts(raw), base = logoPlain(p.name).replace(/[\[(][^\])]*[\])]/g, ' ').trim(), cut, out0;
  // "ITV 1  1" (feed number), "JOJ+1" / "Prima +2" (timeshift), "Sky Sport 1 UHD 4K B" (feed letter)
  var orig = base;
  base = base.replace(/(\s+(hd|fhd|uhd|sd|hq|4k|4s|8k|hevc|hdr|1080p|720p|50fps|p50|p25|raw|backup\d?|bkup\d?|g|l))+$/, '');
  cut = base.replace(/(\s+(czech|cesko|ceska|slovakia|slovensko|poland|polska|germany|deutschland|hungary|magyar|canada|usa|america|uk|cz|sk|norway|norge|denmark|danmark|sweden|sverige|finland|suomi|austria|osterreich|nordic|nordics|scandinavia|europe|international|qatar|france|portugal|china|ireland|india|us|gb|spain|italy|netherlands|belgium|switzerland|turkey|greece|romania|serbia|croatia|australia|africa|arabia|mena))+$/, '').replace(/\s{2,}\d{1,2}$/, '').replace(/\s*\+\s*\d{1,2}$/, '').replace(/\s+[a-d]$/, '').replace(LOGO_REGION, '');
  if (cut !== orig && logoKey(cut).length >= 2 && !LOGO_WORDS.test(logoKey(cut))) p.name = cut;
  var k = logoKey(p.name), out = [k], m = /^(.*?)\s+([a-z]{2,3})$/.exec(logoPlain(p.name).replace(/[\[(][^\])]*[\])]/g, ' ').replace(/[^a-z0-9+&]+/g, ' ').trim()), land = p.land;
  if (m && logoLand(m[2]) && !LOGO_WORDS.test(m[2]) && m[1]) { out.push(logoKey(m[1])); land = land || logoLand(m[2]); }
  // Last resort, only for words without digits: "CBC Calgary" -> "CBC", "Telemundo Miami" -> "Telemundo".
  var words = logoPlain(p.name).replace(/[\[(][^\])]*[\])]/g, ' ').replace(/[^a-z0-9+&' ]+/g, ' ').trim().split(/\s+/).filter(function (w) { return !LOGO_WORDS.test(w); }), n;
  for (n = words.length - 1; n >= 1 && n >= words.length - 2; n--) {
    if (/\d/.test(words[n])) break;
    var shorter = logoKey(words.slice(0, n).join(' '));
    if (shorter.length >= 3 && !/^(one|the|channel|sport|sports|news|plus|max|film|films|movie|movies|kids|music|live|star|first|prime|super|best|top|life)$/.test(shorter)) out.push('~' + shorter);
  }
  // Numbered package channels: "ESPN Plus 01", "Sky Store 3", "BTN+ 7" -> the package's logo.
  if (words.length >= 2 && /^\d{1,3}$/.test(words[words.length - 1])) {
    var pack = logoKey(words.slice(0, -1).join(' '));
    if (pack.length >= 3 && !/^(channel|sport|sports|tv|news)$/.test(pack)) { out.push('~' + pack); var bare = pack.replace(/(\+|plus)$/, ''); if (bare !== pack && bare.length >= 3) out.push('~' + bare); out.push('^' + pack); }
    // "ESPN Play 7", "DAZN Bar 2", "Canal+ Live 3": the brand before the package word, from any country.
    var pw = words.slice(0, -1);
    while (pw.length > 1 && /^(play|plus|\+|live|extra|event|events|bar|ppv|pass|select|premium|max|now|go|multi|feed|stream|direct|direkt|kanal|channel)$/.test(pw[pw.length - 1])) {
      pw = pw.slice(0, -1);
      var brand0 = logoKey(pw.join(' '));
      if (brand0.length >= 3) out.push('^' + brand0);
    }
  }
  // Local stations of US and Canadian networks: "NBC Albany New York WNYT TV" -> NBC.
  var brand = /^(nbc|cbs|abc|fox|cw|pbs|ctv|cbc|city|citytv|global|telemundo|univision|my ?network ?tv)\b/.exec(words.join(' '));
  if (brand) out.push('~' + (brand[1] === 'city' ? 'citytv' : brand[1] === 'cw' ? 'the cw' : brand[1]).replace(/\s+/g, ''));
  return { keys: out, land: land };
}
function logoGroupLand(group) {
  var p = logoParts(group), s = logoPlain(group), i;
  if (p.land) return p.land;
  for (i = 0; i < LOGO_WORDS_LAND.length; i++) if (LOGO_WORDS_LAND[i][0].test(s)) return LOGO_WORDS_LAND[i][1];
  return '';
}
function logoUrl(ref) {
  if (ref.charAt(1) !== ':') return ref;
  var t = ref.charAt(0), r = ref.slice(2);
  return t === 'i' ? 'https://i.imgur.com/' + r : t === 't' ? 'https://raw.githubusercontent.com/tv-logo/tv-logos/d32e347bb7c4c640dceec23957802ad9182f58a6/countries/' + r : t === 'w' ? 'https://upload.wikimedia.org/wikipedia/' + r : t === 'p' ? 'https://images.pluto.tv/' + r : 'https://' + r;
}
// db: { key: "cz i:abc.png|gb i:def.png" }
var logoBuckets = null, logoBucketDb = null;
function logoNear(db, key, land) {
  // One or two typing mistakes ("Dajito", "Marzika"), same digits, same country only.
  if (!land || key.length < 5) return '';
  if (logoBucketDb !== db) {
    logoBucketDb = db; logoBuckets = {};
    for (var k in db) { var b = k.slice(0, 1) + k.length; (logoBuckets[b] = logoBuckets[b] || []).push(k); }
  }
  var max = key.length >= 7 ? 2 : 1, digits = key.replace(/\D/g, ''), found = '', d, L, list, i;
  for (L = key.length - max; L <= key.length + max; L++) {
    list = logoBuckets[key.slice(0, 1) + L] || [];
    for (i = 0; i < list.length; i++) {
      if (list[i].replace(/\D/g, '') !== digits || (' ' + db[list[i]]).indexOf(' ' + land + ' ') < 0 && db[list[i]].indexOf(land + ' ') !== 0) continue;
      if (key.slice(0, 3) !== list[i].slice(0, 3)) continue;
      d = logoDistance(key, list[i], max);
      if (d <= max) { if (found && found !== list[i]) return ''; found = list[i]; }
    }
  }
  return found;
}
function logoDistance(a, b, max) {
  var prev = [], row, i, j, best;
  for (j = 0; j <= b.length; j++) prev[j] = j;
  for (i = 1; i <= a.length; i++) {
    row = [i]; best = i;
    for (j = 1; j <= b.length; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1));
      if (row[j] < best) best = row[j];
    }
    if (best > max) return max + 1;
    prev = row;
  }
  return prev[b.length];
}
function logoFind(db, name, group) {
  if (!db) return '';
  var k = logoKeys(name), land = k.land || logoGroupLand(group), i, j, e, best, rank, r, key, loose;
  var near = logoNear(db, k.keys[0], land);
  if (near) k.keys.splice(1, 0, '~' + near);
  for (i = 0; i < k.keys.length; i++) {
    key = k.keys[i]; loose = key.charAt(0) === '~'; if (loose || key.charAt(0) === '^') key = key.slice(1);
    e = db[key]; if (!e) continue;
    if (loose && (!land || (' ' + e.replace(/\|/g, ' ')).indexOf(' ' + land + ' ') < 0)) continue;
    e = e.split('|'); best = ''; rank = 99;
    for (j = 0; j < e.length; j++) {
      var c = e[j].slice(0, e[j].indexOf(' ')), ref = e[j].slice(e[j].indexOf(' ') + 1);
      if (loose && c !== land) continue;
      r = c === land ? -1 : LOGO_ORDER.indexOf(c) < 0 ? 50 + j : LOGO_ORDER.indexOf(c);
      if (r < rank) { rank = r; best = ref; }
    }
    if (best) { return logoUrl(best); }
  }
  return '';
}
if (typeof module !== 'undefined') module.exports = { logoKey: logoKey, logoKeys: logoKeys, logoFind: logoFind, logoUrl: logoUrl, logoGroupLand: logoGroupLand };
