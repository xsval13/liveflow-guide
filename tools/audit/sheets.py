import json,urllib.request,hashlib,io,os,concurrent.futures as cf,sys
from PIL import Image,ImageDraw,ImageFont
import cairosvg
sel=json.load(open(sys.argv[1])); out=sys.argv[2]
RAW='https://raw.githubusercontent.com/xsval13/liveflow-guide/web/'
def url(u):
    if u.startswith('http'): return u
    return RAW+u
def get(u):
    f='img/'+hashlib.md5(u.encode()).hexdigest()
    if os.path.exists(f): return f
    try:
        b=urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'Mozilla/5.0 LiveFlowAudit'}),timeout=20).read()
        if b[:5]==b'<?xml' or b[:4]==b'<svg' or u.split('?')[0].endswith('.svg'): b=cairosvg.svg2png(bytestring=b,output_width=300)
        Image.open(io.BytesIO(b)).convert('RGBA').save(f+'.png'); os.rename(f+'.png',f); return f
    except Exception as e: return None
us=[url(x[3]['logo']) for x in sel]
with cf.ThreadPoolExecutor(10) as ex: files=list(ex.map(get,us))
font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',13)
per=48;cols=3;W=420;H=64
for s in range(0,len(sel),per):
    part=sel[s:s+per];rows=(len(part)+cols-1)//cols
    c=Image.new('RGB',(cols*W,rows*H),(26,42,65));d=ImageDraw.Draw(c)
    for i,(x,f) in enumerate(zip(part,files[s:s+per])):
        X=(i%cols)*W+6;Y=(i//cols)*H+6
        if f:
            im=Image.open(f).convert('RGBA');im.thumbnail((90,50));c.paste(im,(X,Y),im)
        else: d.text((X,Y+15),'(no image)',fill=(255,120,120),font=font)
        d.text((X+98,Y+4),'%d %s'%(s+i,x[1][:38]),fill=(240,240,240),font=font)
        d.text((X+98,Y+24),(x[3].get('key','')+' '+x[3].get('from','')+' '+x[3]['trust'])[:44],fill=(150,180,210),font=font)
    c.save('%s_%02d.png'%(out,s//per))
print('missing images',sum(1 for f in files if not f),'of',len(files))
