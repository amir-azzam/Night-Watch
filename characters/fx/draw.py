import cairo, math, random, numpy as np, re, io, json
from math import *
from PIL import Image, ImageFont,ImageDraw
from pathlib import Path
ui=Path('characters/ui'); fx=Path('characters/fx'); enemies=Path('characters/sheets4/enemies')
ink='101214'; ivory='fff1c9'; white='ffffff'
def color(s):
 if isinstance(s,tuple):return s
 return tuple(i/255 for i in bytes.fromhex(s.lstrip('#')))+( (1.,) if len(s.lstrip('#'))==6 else () )
def mix(a,b,t):
 return tuple(x*(1-t)+y*t for x,y in zip(color(a),color(b)))
def alpha(a,v):return (*color(a)[:3],v)
def grad(g,cols):
 for k,i in enumerate(cols):g.add_color_stop_rgba(k/(len(cols)-1),*color(i))
 return g
def G(x,y,u,v,*cols):return grad(cairo.LinearGradient(x,y,u,v),cols)
def R(x,y,r,*cols):return grad(cairo.RadialGradient(x,y,0,x,y,r),cols)
def src(c):
 if isinstance(c,cairo.Pattern):d.set_source(c)
 else:d.set_source_rgba(*color(c))
def begin(w=64,h=64,s=4):
 global surf,d,W,H
 W,H=w,h;surf=cairo.ImageSurface(cairo.FORMAT_ARGB32,w*s,h*s);d=cairo.Context(surf);d.scale(s,s);d.set_line_join(1);d.set_line_cap(1)
 return d
def finish(grain=0,cloth=False,seed=13):
 surf.flush()
 b=io.BytesIO();surf.write_to_png(b);b.seek(0);im=Image.open(b).convert('RGBA').resize((W,H),Image.Resampling.LANCZOS)
 ar=np.array(im);rng=np.random.default_rng(seed)
 if grain:
  y,x=np.mgrid[:H,:W];a=rng.standard_normal((H,W))*grain
  if cloth:a+=np.sin((x+y)*2.15)*1.1+np.sin((x-y)*1.8)*.9+np.sin(y/23+np.cos(x/92))*1.25+rng.normal(0,.65,(H,1))
  ar[:,:,:3]=np.clip(np.round(ar[:,:,:3].astype(float)+a[:,:,None]),0,255)
 ar[ar[:,:,3]<4]=0
 return Image.fromarray(ar)
def push(x=0,y=0,a=0,s=1,t=None):
 d.save();d.translate(x,y);d.rotate(radians(a));d.scale(s,t if t!=None else s)
def pop():d.restore()
def paint(f=None,b=None,w=1):
 if f!=None:src(f);d.fill_preserve()
 if b!=None:src(b);d.set_line_width(w);d.stroke()
 elif f!=None:d.new_path()
def P(points,f=None,b=None,w=1):
 d.new_path()
 if isinstance(points,str):
  q=iter(re.findall(r'[MLCQZ]|[-+]?(?:\d+(?:\.\d*)?|\.\d+)',points));op='M'
  for p in q:
   if p=='Z':d.close_path();continue
   if p in ('M','L','C','Q'):op=p;p=next(q)
   x,y=float(p),float(next(q))
   if op=='M':d.move_to(x,y);op='L'
   elif op=='L':d.line_to(x,y)
   elif op=='C':d.curve_to(x,y,*[float(next(q)) for _ in range(4)])
   else:
    a,h=d.get_current_point();u,v=float(next(q)),float(next(q));d.curve_to((a+2*x)/3,(h+2*y)/3,(u+2*x)/3,(v+2*y)/3,u,v)
 else:
  for x,y in zip(points[::2],points[1::2]):d.line_to(x,y)
  if f!=None:d.close_path()
 paint(f,b,w)
def L(p,c=ink,w=1):P(p,None,c,w)
def box(x,y,w,h,f,b=None,k=1,r=0):
 a=x+w;z=y+h
 P([x+r,y,a-r,y,a,y+r,a,z-r,a-r,z,x+r,z,x,z-r,x,y+r],f,b,k)
def E(x,y,r,h,f,b=None,w=1):
 d.new_path();push(x,y,0,r,h);d.arc(0,0,1,0,tau);pop();paint(f,b,w)
def dot(x,y,r,c,b=None,w=1):E(x,y,r,r,c,b,w)
def ring(x,y,r,c,w=1):dot(x,y,r,None,c,w)
def bolt(x,y,r=3):
 dot(x,y+.6,r+1,'101315');dot(x,y,r,G(x,y-r,x,y+r,'c5bda5','787768','46433a'));L([x-r*.5,y+r*.32,x+r*.5,y-r*.32],'262420',r*.48)
def strip(name,ims):
 out=Image.new('RGBA',(sum(i.width for i in ims),ims[0].height))
 for j,i in enumerate(ims):out.paste(i,(j*i.width,0))
 out.save(fx/(name+'.png'))
def sheet(w,h):
 return Image.new('RGB',(w,h),'#1b2123')
def label(out,x,y,c,size=15,col='#e9e3d5',anchor='ma'):
 font=ImageFont.truetype('/usr/share/fonts/google-noto-vf/NotoSans[wght].ttf',size)
 ImageDraw.Draw(out).text((x,y),c,font=font,fill=col,anchor=anchor)
def show(out,im,x,y,w=None,h=None):
 if w:im=im.resize((w,h or int(im.height*w/im.width)),Image.Resampling.LANCZOS)
 out.paste(im,(x,y),im)

