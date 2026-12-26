from draw import *
effects={'muzzle_flash':(128,128,6,36),'hit_spark':(128,128,6,30),'death_burst':(192,192,8,22),'level_up_burst':(192,192,8,18),'dodge_trail':(192,96,8,36),'evolution_flash':(192,192,8,20),'endgame_card_glow':(300,420,8,9)}
def flare(x,y,r,a,c):
 dot(x,y,r,R(x,y,r,alpha(c,a),alpha(c,a*.39),alpha(c,0)))
def dash(x,y,angle,l,w,f,b):
 push(x,y,angle);P([0,0,-l*.18,-w,-l,0,-l*.18,w],G(-l,0,0,0,alpha(f,0),f,b));pop()
def rays(n,t,rad,length,col,angle=360):
 r=random.Random(48)
 for i in range(n):
  a=r.uniform(-angle*.5,angle*.5);v=rad*r.uniform(.38,1);u=(.07+.93*t)**.65
  x,y=cos(radians(a))*v*u,sin(radians(a))*v*u
  dash(x,y,a,length*r.uniform(.35,1)*(1.08-t),r.uniform(.8,3.6)*(1.2-t),alpha(col,1-t**2),alpha('fffbe5',1-t**3))
def smoke(t,n,rad,dx=0):
 r=random.Random(88)
 for i in range(n):
  a=r.uniform(0,tau);x,y=r.uniform(.2,1)*rad*sin(a)*t**.55+dx,rad*.55*cos(a)*t**.65-18*t;z=(.18+t*.9)*r.uniform(10,23)
  flare(x,y,z,.32*(1-t**2),'b6ac99')
def render(k,t):
 r=random.Random(8);f=1-t
 if k=='muzzle_flash':
  push(15,64)
  smoke(t,21,20,22*t+19)
  push(0,0,0,1,.66)
  flare(36,0,44,.65*f,'ff8a2e');pop()
  for i in range(19):
   ang=r.uniform(-36,36);push(0,0,ang);dash((t**.5*.64+.38)*r.uniform(42,101),0,0,r.uniform(21,54)*f,r.uniform(.5,2)*f,'e89540',ivory);pop()
  if t<.65:
   push(0,0,0,.9*f+.13,.93*f+.16)
   P('0 0 23 -7 12 -32 44 -12 70 -20 58 -9 103 -1 61 6 78 24 43 12 17 31 25 8Z',G(3,0,94,0,'ffe3a3','ffb643ee','ed63211f'))
   P('0 0 32 -5 23 -20 43 -6 87 -1 44 5 31 18 31 5Z',G(3,0,83,0,'fffdf3','fff3ae','ffd96744'))
   pop()
  pop()
 elif k=='hit_spark':
  push(64,64);flare(0,0,39*f,.92*f,'ffb059');rays(25,t,60,45,'ff963b')
  if t<.6:
   push(0,0,19,1-t*1.5);P('-29 2 -7 -6 3 -35 6 -6 30 0 6 6 -4 36 -7 7Z','fffad9');pop()
  pop()
 elif k=='death_burst':
  push(96,96)
  for i in range(66):
   a=r.uniform(0,tau);q=r.uniform(25,84);x=cos(a)*q*t**.57;y=sin(a)*q*.8*t**.57+27*t*t-12*t
   push(x,y,degrees(a)+t*34)
   z=r.uniform(.6,5.2)*(1.22-t*.8);h=r.uniform(1.3,5.7)
   P([z,0,0,-z,-h*z,-z*.36,-z,z*.82],G(-h*z,0,z,0,'47191a10',alpha('7b2822',1-t*t),alpha(r.choice(['cf5030','993023','ab3825','ec8152']),1-t**3)))
   if i%4==0:dot(2*z,0,z*.5,alpha('da633e',1-t**3))
   pop()
  for i in range(13):
   a=r.uniform(0,tau);q=r.uniform(25,76);x=cos(a)*q*t**.56;y=sin(a)*q*.7*t**.55+28*t*t-20*t
   push(x,y,degrees(a)+t*290,1.28-t)
   P('-7 -4 3 -6 7 1 1 5 -5 3Z',G(-2,-6,1,6,'9c6045','391e1d','201e1d'),ink,1.2);L([-5,-3,2,-5],'c49669',1.2);pop()
  pop()
 elif k=='dodge_trail':
  push(0,48)
  for i in range(19):
   y=r.uniform(-39,39);x=185-r.uniform(0,67)-40*t
   dash(x,y,0,r.uniform(40,104)*f+14,r.uniform(.55,3.2)*f+.3,alpha('accccb',.44*f),alpha('fff8db',.81*f))
  for i in range(3):
   push(140-i*34-23*t,0,0,1,.83-i*.123)
   P('0 -43 Q29 -27 40 0 Q28 27 0 43 Q23 18 23 0 Q20 -24 0 -43Z',G(0,0,42,0,'6eabac00',alpha('94cccc',.36*f),alpha('f4f4da',.9*f)));pop()
  pop()
 elif k in ['level_up_burst','evolution_flash']:
  evo=k=='evolution_flash';c='ffc453' if evo else '98e2c2';u=t**.6
  push(96,96)
  flare(0,0,42+52*t,.7*f,c)
  push(0,20*(1-u),0,1,.54 if not evo else 1)
  for j in range(3):
   rr=(19+71*u)*(1-j*.118)
   ring(0,0,rr,alpha(c,.65*f**.68),(.6+6*f)/(j+1))
  for i in range(9):
   push(0,0,i*40+u*40);rr=20+70*u
   P([rr-1,0,rr-6,12,rr-10,15,rr-5,3],alpha(ivory,.95*f));pop()
  pop()
  if evo:
   rays(36,t,93,58,c)
   for i in range(4):
    push(0,0,i*90,1-t*.67)
    P('0 -80 9 -12 0 0 -9 -12Z',G(0,-80,0,-3,'ff922500',alpha('ffc23d',f),alpha('fffbd0',f)));pop()
   push(0,0,0,.52+.55*t)
   P('0 -58 34 0 0 58 -34 0Z',alpha('f6bb39',.2*f),alpha(ivory,f),5*f+.5);pop()
  else:
   for i in range(23):
    x=r.uniform(-68,68);y=r.uniform(4,37)-r.uniform(60,94)*u
    dash(x,y,-90,r.uniform(22,68)*f+4,r.uniform(1.1,3.6),alpha(c,f**.7),alpha(ivory,f**.45))
   for j in range(2):
    push(0,28-74*u-21*j,0,1-.2*j)
    P('-28 9 0 -9 28 9 28 20 0 3 -28 20Z',G(0,-8,0,20,alpha(ivory,1-t**3),alpha(c,f**.6)));pop()
  pop()
 else:
  v=.5+.5*sin(tau*t)
  for j in range(18):
   p=3+j;box(p,p,300-2*p,420-2*p,alpha('e97037',0),alpha('ed793b',(.16+.23*v)*(1-j/18)**3),2,max(13-j,2))
  for s in [1,-1]:
   push(0 if s==1 else 300,0,0,s,1)
   y=76+268*(.5-.5*cos(tau*t))
   L([8,y-64,8,y+64],G(8,y-64,8,y+64,'ff983600','ffb75cbe','ff983600'),2);pop()
def makefx():
 for key,(w,h,n,fps) in effects.items():
  ims=[]
  for j in range(n):
   begin(w,h,2 if w>200 else 3);render(key,j/n if key=='endgame_card_glow' else (j+.42)/n);ims.append(finish())
  strip(key,ims)
if __name__=='__main__':makefx()
