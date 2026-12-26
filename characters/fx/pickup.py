from kit import *
picks='xp_small xp_medium xp_large gold_coin heal magnet chest supply_cache quest_crate'.split()
def gem(i,t):
 a=['459feb','44deb1','ac85f3'][i];dark=mix(a,'071033',.65);mid=mix(a,'131b33',.27);lt=mix(a,'eafff9',.62)
 def shard(x,y,rot,size):
  push(x,y,rot,size)
  off=6*sin(t);q=cos(t)
  P([0,-26,17,-10,15,10,0,26,-15,10,-17,-10],G(-4,-20,4,18,lt,a,dark),'10182c',3.1)
  P([0,-25,off+8,-9,16,-10],lt)
  P([0,-25,off-7,-9,-16,-10],mix(lt,white,.49))
  P([-16,-10,off-7,-9,off-6,7,-14,10],G(0,-9,0,11,a,mid))
  P([off-7,-9,off+8,-9,off+6,7,off-6,7],G(-7,-7,4,8,mix(a,lt,(q+1)/2),mid,a))
  P([off+8,-9,16,-10,14,10,off+6,7],mid)
  P([off-6,7,off+6,7,0,25],lt);P([-14,10,off-6,7,0,25],mid);P([off+6,7,14,10,0,25],dark)
  P([off-7,-9,off+8,-9,off-6,3],alpha(white,.39+.27*q))
  L([-15,-10,off-7,-9,off+8,-9],white,1.6);L([0,-25,-16,-10,-14,9],lt,1.9);L([off-7,-9,off-6,7,0,24],alpha(white,.72),1.2)
  pop()
 if i==2:
  for s in [-1,1]:shard(32+17*s,37+sin(t)*1.6,s*(26+4*cos(t)),.64)
 if i==1:
  shard(19,36,-25,.59);shard(36,30,11+4*sin(t),.9)
 else:shard(32,32,6*sin(t),[.74,.86,1.03][i])
def med(t):
 push(32,32,-8+cos(t)*2)
 box(-12,-25,24,14,'454b43',ink,2,4);box(-7,-21,14,6,'151e1a',ink,1,1)
 box(-26,-17,52,39,G(0,-16,0,20,'e6dec1','888b78','514e3f'),ink,2.4,5)
 box(-25,-17,50,34,G(-4,-17,4,19,'fffee0','e3d9b9','958f7b'),ink,1.5,4)
 for x in [-21,15]:
  box(x,-17,6,36,G(0,-17,1,18,'899477','343e35','4a4a3e'),ink,1,1)
  box(x-.8,4,7.6,7,'937347',ink,1,1);L([x+1,6,x+5,6],ivory,1)
 push(0,0,0,.93+.09*sin(t))
 P('-5 -14 5 -14 5 -5 14 -5 14 5 5 5 5 14 -5 14 -5 5 -14 5 -14 -5 -5 -5Z',G(-6,-13,5,14,'8fe195','38a569','16654c'),'103f29',1.6)
 L([-3,-11,3,-11],'e6ffcb',1.2);pop();pop()
def magnet(t):
 push(32,33,34+sin(t)*4)
 P('-22 -18 -9 -18 -9 4 C-9 16 9 16 9 4 L9 -18 22 -18 22 4 C22 35 -22 35 -22 4Z',G(-22,0,22,0,'fd8464','aa392b','852b21','e04c32','962f28'),ink,2.6)
 L('M-19 -6 L-19 5 Q-18 19 -6 22','ffb693',1.8)
 L('M12 -8 L12 4 Q12 16 1 16','ff9a74',1.6)
 for x in [-22,9]:
  box(x,-21,13,12,G(x,-20,x+13,-13,white,'c6dad8','6e8492'),ink,2,1)
  L([x+2,-18,x+11,-18],ivory,1.4)
 for i in range(3):
  q=(t/tau+i/3)%1;x=-14+28*q;y=-23-6*sin(pi*q)
  L([x-2,y+cos(pi*q),x+2,y-cos(pi*q)],ink,3.6);L([x-2,y+cos(pi*q),x+2,y-cos(pi*q)],'c6edf5',2)
 pop()
def crate(i,t):
 # 3/4 steel footlocker, emergency supply case and timber objective crate
 c=['b7773e','577568','a57042'][i];br=['efb956','b8c8b8','e6c484'][i];lt=mix(c,ivory,.38);dk=mix(c,ink,.51)
 f=(sin(t)+1)*.5
 push(32,32,-3 if i==0 else 0,.94 if i==2 else 1)
 P('-27 -9 15 -9 27 -17 27 15 15 24 -27 24Z',G(14,0,27,0,dk,'2e3129'),ink,2.5)
 P('-27 -9 15 -9 15 24 -27 24Z',G(-8,-9,-8,25,dk,c,dk),ink,2)
 for y in (1,11,20):
  L([-25,y,14,y,26,y-8],ink,1.5);L([-24,y+1,13,y+1],lt,.8)
 if i==2:
  for m in range(9):
   y=(m%3)*9+(m//3)*2-6;L([-21+m%5,y,1+m%7,y+1],dk,.7)
  P('-25 16 9 -6 14 -1 -19 22Z',lt,ink,1.5);P('-24 -6 13 16 9 22 -26 0Z',c,ink,1.7)
  for z in [-24,9]:box(z,-9,5,32,br,ink,1)
 if i==1:
  box(-26,-7,41,29,G(-4,-7,-4,20,c,dk),ink,1.6,2)
  for x in [-21,-15,0,6]:box(x,-2,4,18,dk,lt,.65,1)
  box(-14,0,16,13,'2c3932',ink,1.4,1)
  for y in [3,8]:P([-12,y,-6,y+3,0,y,0,y+3,-6,y+6,-12,y+3],'ffdd81')
 if i==0:
  for x in [-23,5]:box(x,-9,6,32,G(x,0,x+6,1,'a56a2a',br,'916033'),ink,1.2,1)
  box(-26,-11,41,9,G(0,-11,0,-2,'ad4c15','ffee89','e89329'),ink,1,1)
 if i==1:
  for x in [-25,7]:box(x,-8,6,32,'333936',ink,1.3,1)
 push(0,-(5*f*f if i==0 else 0),cos(t)*2 if i==0 else 0)
 P('-27 -11 -15 -20 27 -20 27 -10 15 -2 -27 -2Z',G(16,-18,23,-6,c,dk),ink,2)
 P('-27 -11 -15 -20 27 -20 15 -11Z',G(-8,-21,-8,-10,lt,c),ink,1.6)
 box(-27,-11,42,9,G(-12,-11,-12,-2,lt,c,dk),ink,1.4,1)
 for x in [-23,5]:
  P([x,-2,x,-11,x+12,-20,x+18,-20,x+6,-11,x+6,-2],G(0,-20,1,-2,ivory,br,dk),ink,1.1)
  bolt(x+3,-6,1.5)
 if i==0:
  box(-12,-8,12,16,G(-11,-8,-3,6,'ffe997',br,'a5691c'),ink,1.7,2);dot(-6,-2,2,ink);L([-6,-2,-6,2],ink,1.9)
 if i==1:
  box(-13,-10,14,6,'1c2620',ink,1.2,1);box(-11,-8.9,10,3,mix('ff842e','fff7b4',f),None,1,1)
  box(-11+6*(cos(t)+1)*.5,-8.9,4,3,"fffae1");L([17,7,24,2],mix("72481e","ffdd81",f),2)
  box(-5,-24,17,6,'36473f',ink,1.4,1);box(-2,-22,11,3,'171f1e')
 if i==2:
  L([1,-15,1,-30],ink,3.8);L([1,-15,1,-30],ivory,1.7)
  P([1,-30,11,-29+2*f,23,-29+2*cos(t),18,-24+f*2,23,-18+2*cos(t),9,-18+f*2,1,-19],G(1,-30,21,-19,'fce684','e39735','f5ce64'),ink,1.7)
  P('5 -28 12 -24 5 -21Z',ink)
 pop()
 for x in [-27,8]:
  box(x,17,7,7,G(x,17,x+6,23,br,dk),ink,1.3,1);bolt(x+3.5,20.5,1.25)
 if i==2:
  push(-6,6,0,.9+.08*f);P('0 -13 13 0 0 13 -13 0Z',G(0,-12,0,12,'ffed97','f1ae39'),ink,1.8);P('0 -7 6 0 0 7 -6 0Z',ink);pop()
 pop()
def make():
 for i,key in enumerate(picks):
  ims=[]
  for j in range(8):
   d=begin();t=j*tau/8
   if i in [2,4,5,8]:push(1.5,1.5,0,.953125)
   else:push()
   if i<3:gem(i,t)
   if i==3:
    push(32,32,-7+5*sin(t)+1.5*cos(t),.91,.91)
    a=abs(cos(t));E(0,0,6+20*a,25,G(-6,0,6,0,'965619','ffdd71','a57223'),ink,2.5)
    if a>.05:
     push(-32*a,-32,0,a,1);coin();pop()
    else:
     for y in range(-21,23,4):L([-4,y,4,y],'965316',1.5)
    pop()
   if i==4:med(t)
   if i==5:magnet(t)
   if i>=6:crate(i-6,t)
   pop();ims.append(finish(3.5))
  strip(key,ims)
if __name__=='__main__':make()
