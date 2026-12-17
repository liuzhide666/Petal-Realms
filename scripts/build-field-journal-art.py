"""Produce small, original painted-map assets for the field journal (Pillow, no source images)."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter
from hashlib import sha256
from math import sin, cos, pi
from random import Random
import json

ROOT=Path(__file__).resolve().parents[1]
SITE=ROOT/'site'
random=Random(155520)
W,H=1120,420
cover=Image.new('RGBA',(W,H),'#213e39')
paint=ImageDraw.Draw(cover)
def rgb(v): return tuple(int(v[i:i+2],16) for i in (1,3,5))
def blend(a,b,t): return tuple(round(x+(y-x)*t) for x,y in zip(a,b))
top,left,right=map(rgb,['#203d38','#42533e','#1e4b59'])
for y in range(H):
 for x in range(W):
  u=x/W;v=y/H
  ph=.5+.5*sin(u*4.1-v*3.2)
  cover.putpixel((x,y),(*blend(blend(top,left,.48*(1-u)*v),right,ph*(.21+u*.73)),255))

# Several following strokes use the same soft coastline, so the green and tidal bands read as one place.
bank=lambda x: 254+68*sin(x*.0055+.33)-.119*x+24*sin(x*.009-1.4)
layer=Image.new('RGBA',cover.size)
ld=ImageDraw.Draw(layer)
for off,color in [(58,'#8cbbb584'),(43,'#587d75'),(30,'#a4be9b'),(22,'#95a17a'),(13,'#505e48'),(1,'#394f43')]:
 path=[(x,bank(x)+off) for x in range(0,W+8,8)]
 ld.polygon([(0,0),(W,0),*reversed(path)],fill=color)
for i in range(18):
 pts=[]
 phase=random.uniform(-.7,.7);dx=random.randint(-14,0);dy=i*9+16
 for x in range(0,W+5,5):
  y=bank(x)+dy+9*sin(x*.012+i*.53)+3*sin(x*.034+i)+dx
  pts.append((x,y))
 ld.line(pts,fill=(183,218,188,45 if i%3 else 88),width=1 if i%3 else 2)
for i in range(2300):
 x=random.randint(0,W-1);y=random.randint(0,H-1)
 inside=y<bank(x)+26;w=random.uniform(.6,3.8);h=random.uniform(.5,2.9)
 pigment=random.choice([(22,45,38),(211,221,182),(169,200,183),(234,212,159)])
 ld.ellipse((x,y,x+w,y+h),fill=(*pigment,random.randrange(18,94) if inside else random.randrange(12,61)))
cover=Image.alpha_composite(cover,layer)

def ring(d,x,y,w,h,n,col):
 for i in range(n):
  r=i*12;d.arc((x-w-r,y-h-r/2,x+w+r,y+h+r/2),193+i*4,356-i*2,fill=col,width=max(1,2-i//4))
layer=Image.new('RGBA',cover.size)
d=ImageDraw.Draw(layer)
for x,y,w in [(824,307,106),(993,220,85),(660,373,69),(1103,352,91)]:
 ring(d,x,y,w,w*.23,5,(203,234,210,101))
# Leaf silhouettes with hand-drawn veins; all art uses deterministic seed, independent of the game.
for _ in range(83):
 x=random.uniform(-110,508);y=random.uniform(78,387)
 if y>bank(x)+7 and x>232:continue
 a=random.uniform(-2.6,-.4);l=random.uniform(17,98);w=random.uniform(5,29)
 u,v=cos(a),sin(a);l0=l*.48;p=(x+u*l,y+v*l)
 points=[(x,y),(x+u*l0-v*w,y+v*l0+u*w),p,(x+u*l*.72+v*w*.63,y+v*l*.72-u*w*.63)]
 c=random.choice([(37,68,49,181),(94,120,71,163),(130,145,81,169),(160,164,105,139),(70,101,64,200),(191,176,114,110)])
 d.polygon(points,fill=c)
 d.line([(x,y),p],fill=(222,225,180,58),width=1)
 for j in range(1,4):
  t=j/5;xx=x+u*l*t;yy=y+v*l*t
  d.line([(xx,yy),(xx-v*w*.52+u*8,yy+u*w*.52+v*8)],fill=(223,226,181,56),width=1)
for x,y,size in [(181,276,24),(264,203,15),(93,222,22),(142,346,18),(302,198,14),(47,124,17)]:
 for k in range(5):
  a=k*2*pi/5
  ex=x+cos(a)*size*.62;ey=y+sin(a)*size*.56
  c=(235,171,159,226) if k%2 else (255,212,170,209)
  d.ellipse((ex-size*.42,ey-size*.36,ex+size*.42,ey+size*.36),fill=c)
 d.ellipse((x-4,y-3,x+5,y+4),fill='#ebcb7d')
for x,y,r in [(313,311,18),(371,289,33),(429,268,31),(493,241,24),(541,220,25),(593,218,19),(636,224,12)]:
 # A point of blue pottery is a visual rejoin landmark, not an item in the simulation.
 a=random.uniform(.62,1.0);p=[(x-r,y+9),(x-r*.71,y-r*.53),(x+r*.3,y-r*.79),(x+r,y-4),(x+r*.76,y+r*.26),(x-r*.31,y+r*.35)]
 d.polygon([(u+4,v+5) for u,v in p],fill=(11,37,41,104))
 d.polygon(p,fill=(201,211,174,round(229*a)),outline=(238,223,175,196),width=2)
 d.arc((x-r*.65,y-r*.45,x+r*.62,y+r*.14),195,345,fill=(30,103,131,195),width=2)
 d.arc((x-r*.55,y-r*.28,x+r*.48,y+r*.21),203,328,fill=(51,124,151,159),width=1)
for i in range(33):
 x=random.uniform(700,1110);y=random.uniform(125,348)
 if y<bank(x)+65:continue
 l=random.uniform(14,31)
 d.line([(x-4,y+12),(x-2,y-2),(x-l*.38,y-l),(x-l*.15,y-l*.37),(x+8,y-l*.86),(x+14,y-l*.6)],fill=(178,211,176,random.randrange(20,92)),width=2)
cover=Image.alpha_composite(cover,layer)
banner=SITE/'field-journal-cover.webp'
cover.convert('RGB').save(banner,'WEBP',quality=84,method=6)

# Seamless 128×128 families: moss, shallows, sand, stone. 4 sprites in one tiny atlas.
S=128
tiles=Image.new('RGBA',(S*4,S))
families=[('#334c43','#b3bd81'),('#254754','#97c6b9'),('#6f5746','#e1c895'),('#2c3b49','#abb7b3')]
for i,(shade,mark) in enumerate(families):
 tile=Image.new('RGBA',(S,S))
 for y in range(S):
  for x in range(S):
   p=sin(2*pi*(x/S+y/S*.0))+cos(2*pi*(y/S+x/S))
   jitter=random.randrange(-11,12)
   col=rgb(mark if p+jitter*.05>0 else shade)
   tile.putpixel((x,y),(*col,round(7+5*abs(p)+abs(jitter))))
 td=ImageDraw.Draw(tile)
 for j in range(69):
  x=random.randrange(S);y=random.randrange(S)
  w=random.randrange(2,15 if i in [1,2] else 9)
  c=(*rgb(mark),random.randrange(12,60))
  for dx in (-S,0,S):
   for dy in (-S,0,S):
    td.line((x+dx,y+dy,x+w+dx,y+dy+(.25*w if i!=3 else -.2*w)),fill=c,width=1)
 tiles.paste(tile,(i*S,0))
material=SITE/'tide-grain.webp'
tiles.save(material,'WEBP',lossless=True,method=6)
manifest={'design':'Original procedural illustration and seamless surface grain, no external images',
 'script':'scripts/build-field-journal-art.py','seed':155520,'materialFamilyOrder':['moss','shallows','sand','stone'],
 'files':{f.name:{'bytes':f.stat().st_size,'sha256':sha256(f.read_bytes()).hexdigest()} for f in [banner,material]}}
assert sum(a['bytes'] for a in manifest['files'].values())<145000
(SITE/'field-journal-art.json').write_text(json.dumps(manifest,indent=2,ensure_ascii=False)+'\n')
print(json.dumps(manifest,ensure_ascii=False))
