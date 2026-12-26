from kit import *
def rank(n,c):
 push(150,21)
 edge=mix(c,ivory,.62); deep=mix(c,ink,.48)
 if n<3:
  for k in range(n+1):
   y=5*n-k*7
   P([-12,y-6,0,y-1,12,y-6,12,y,0,y+5,-12,y],G(0,y-5,0,y+5,edge,c),ink,1.2)
 elif n==3:
  for s in [-1,1]:
   push(0,0,0,s,1);P('5 -5 19 -10 15 -3 5 1Z',c);P('5 3 14 0 11 6 4 9Z',deep);pop()
  P('-7 4 -9 -4 -6 -9 0 -11 6 -9 9 -4 7 4 4 5 4 10 -4 10 -4 5Z',G(0,-9,0,10,edge,c),ink,1.5)
  for s in [-1,1]:
   push(0,0,0,s,1);P('1 0 6 -3 5 1 2 2Z',ink);L([1.6,7,1.6,10],ink,1);pop()
  P('0 2 1.7 5 -1.7 5Z',ink)
 else:
  for s in [-1,1]:
   push(0,0,0,s,1);P('3 -13 16 0 3 13 10 0Z',c);pop()
  P('0 -14 7 0 0 14 -7 0Z',G(0,-14,0,14,edge,c,deep),ink,1.5);P('0 -8 3 0 0 6 -3 0Z',ink)
 pop()
def frame(index):
 d=begin(300,420,3);a=palette[index];r=random.Random(80+index);dark=mix(a,ink,.66);light=mix(a,ivory,.50);rich=index in (3,4)
 if index<5:
  box(1,1,298,418,G(42,0,92,420,'968e7b','3f4240','25292b','60605a'),ink,2,14)
  box(3,3,294,414,G(0,0,280,395,'474941','1c2122','353836'),ink,1.25,13)
  box(8,8,284,404,G(0,0,0,410,'2e3331','212727','1c2122','161a1c','202421'),ink,3,10)
  box(9,9,282,402,G(150,0,150,270,alpha(a,.073),alpha(a,.0)),alpha('acaa97',.4),.9,10)
  for s in [1,-1]:
   push(0 if s==1 else 300,0,0,s,1)
   P('8 30 8 15 20 4 115 4 123 13 24 13Z',G(0,4,0,16,light,a,dark),ink,1.4)
   L([17,19,26,11,105,11],alpha(ink,.45),1)
   P('3 21 16 8 39 8 31 19 23 19 14 29 14 60 3 70Z',G(3,10,22,51,'827e70','525650','2d3130'),ink,1.4)
   L([5,55,5,23,18,10,34,10],'a6a28e',.9);bolt(11,24,3)
   L([15,83,15,54,19,50],alpha(a,.48),1.2)
   P('3 406 3 367 13 378 13 391 26 404 52 404 64 416 14 416Z',G(4,387,22,417,'555a54','3b3e3c','717164'),ink,1.4)
   L([5,381,5,404,15,414,52,414],'999789',.9);bolt(15,405,3.4)
   L([17,382,17,389,28,400,48,400],alpha(a,.64),1.6)
   if rich:
    L([11,336,11,115,14,112,14,90],dark,2);L([6,79,6,148],a,1.6)
    if index==3:
     for m in range(6):
      x=45+10*m;P([x,7,x+6,7,x,13,x-6,13],ink)
     for y in range(307,363,10):P([3,y,9,y+6,9,y+12,3,y+6],a)
    else:
     P('6 82 13 91 13 116 6 142Z',G(5,86,6,136,light,a,dark),ink,1)
     L([9,92,9,119],dark,1)
     P('5 302 12 321 12 349 5 364Z',G(4,302,6,362,dark,a,light),ink,1)
     P('39 18 96 18 112 24 55 21Z',a)
   for y in range(33,385,7):
    L([22,y,22,y+3.1],alpha('c8bba0',.19),.8)
   for i in range(88):
    x=r.uniform(2,9);y=r.uniform(23,395);L([x,y,x+r.uniform(-1,2),y+r.uniform(-3,4)],alpha(r.choice([white,ink]),r.uniform(.1,.34)),r.uniform(.4,1.4))
   for i in range(85):
    x=r.uniform(30,136);y=r.uniform(4,13);L([x,y,x+r.uniform(-4,1),y+r.uniform(-2,1)],alpha(ink,r.random()*.8),r.uniform(.5,1.3))
   pop()
  P('101 3 199 3 188 15 179 15 169 33 150 43 131 33 121 15 112 15Z',G(125,2,150,43,'706e60','42453f','2e3231'),ink,2)
  P('119 3 181 3 174 11 166 30 150 39 134 30 126 11Z',G(0,2,0,39,'393c37','14191a'),a,1.4)
  for x in [114,186]:bolt(x,8,2.1)
  rank(index,a)
  for x in [82,218]:L([x-12,407,x+12,407],alpha('c4bc9f',.46),1.0)
  if index==4:
   for s in [-1,1]:
    push(150,21,0,s,1);P('25 0 62 -3 41 3 38 6 24 8Z',G(20,0,59,1,a,dark),ink,1.1);pop()
  for i in range(65):
   x=r.choice([r.uniform(15,35),r.uniform(265,284)]);y=r.uniform(25,398);L([x,y,x+r.uniform(-7,7),y-r.uniform(3,11)],alpha('d0cab0',r.random()*.084),r.uniform(.3,1.3))
 else:
  for s in [-1,1]:
   push(0 if s==1 else 300,0,0,s,1)
   L([13,82,13,369,39,395,87,395],alpha(a,.22),1)
   P('5 174 14 183 14 223 5 232Z',G(5,191,14,191,'858474','3c3d37'),ink,1.4)
   L([9,186,9,219],a,2.5)
   P('85 402 135 402 139 415 93 415Z',G(0,401,1,415,'696958','282a25'),ink,1.5)
   L([94,409,133,409],a,2.5);pop()
  P('120 404 133 387 167 387 180 404 168 418 132 418Z',G(0,387,0,417,'5b5a4f','262b29','141918'),ink,2)
  P('127 404 136 390 164 390 173 404 164 415 136 415Z','1a1e1e',a,1.25)
  push(137,390,0,.4);symbol(tags[index-5]);pop()
 return finish(3.4,index<5)
def build():
 out=sheet(1610,1040)
 for i,key in enumerate(rar+tags):
  im=frame(i);im.save(ui/('frame_'+key+'.png'))
  if i<5:
   x=15+i*320;show(out,im,x,22);label(out,x+150,446,key,17)
  else:
   x=15+(i-5)*244
   im=Image.alpha_composite(Image.open(ui/'frame_common.png'),im)
   show(out,im,x,514,228);label(out,x+114,842,key+' / common',15)
 label(out,1010,514,'Class patches',18,anchor='la')
 for i,key in enumerate(classes+tags+other):
  x=1010+i%4*146;y=552+i//4*88
  if 8<=i<12:continue
  if i>=12:x=47+(i-12)*164;y=904
  im=Image.open(ui/(key+'.png'));show(out,im,x,y);label(out,x+32,y+63,key.replace('_',' '),14)
 label(out,1010,829,'Tag patches',18,anchor='la')
 for i,key in enumerate(tags):
  x=1010+i*146;im=Image.open(ui/(key+'.png'));show(out,im,x,863);label(out,x+32,931,key,14)
 out.save(ui/'contact.png')
if __name__=='__main__':build()
