# Suggest tv-logos files for channel names (token match within given country folders).
import json,re,sys
files=[l.strip() for l in open('/home/claude/lf59/tools/tvlogos.txt') if l.strip()]
folders=sys.argv[2].split(',')
cand=[f for f in files if any(f.startswith(x+'/') for x in folders)]
STOP={'hd','fhd','uhd','4k','sd','tv','channel','the','live','during','events','only','multi','language','uk','ie','us','hz','alt'}
def toks(s):
    s=s.lower().replace('&',' and ').replace('+',' plus ')
    s=re.sub(r'^[a-z]{2,3}\s*:\s*','',s); s=re.sub(r'\[.*?\]|\(.*?\)','',s)
    return [t for t in re.findall(r'[a-z0-9]+',s) if t not in STOP]
def ftoks(f):
    b=f.split('/')[-1][:-4]; b=re.sub(r'-(uk|ie|us|int|ca|de|fr)$','',b)
    return [t for t in b.split('-') if t not in STOP]
names=json.load(open(sys.argv[1]))
out=[]
for n in names:
    a=toks(n); best=None
    if not a: out.append([n,'']);continue
    for f in cand:
        b=ftoks(f)
        if not b: continue
        inter=len(set(a)&set(b)); 
        if inter==0: continue
        score=inter/len(set(a)|set(b))
        if '/hd/' in f or 'hz' in f: score-=0.01
        if not best or score>best[0]: best=(score,f)
    out.append([n,best[1] if best and best[0]>=0.5 else ''])
json.dump(out,open(sys.argv[3],'w'),indent=0)
for n,f in out: print(n[:45].ljust(46),f)
