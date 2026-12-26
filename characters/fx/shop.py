from pickup import *
upgrades='max_hp damage move_speed pickup_range xp_gain gold_gain cooldowns armor extra_revive card_reroll'.split()
def shop(i):
 k=ink;steel=G(16,6,38,57,ivory,'b3c2be','697d85','c5b99b');red=G(17,8,35,54,'ffa87e','d44b38','83312f');brass=G(11,4,40,54,'fff1aa','dda348','aa6323');green=G(17,3,43,55,'d2f0b8','79b987','3a746b')
 def plus(x,y,r,f):
  push(x,y,0,r/12);P('-5 -13 5 -13 5 -5 13 -5 13 5 5 5 5 13 -5 13 -5 5 -13 5 -13 -5 -5 -5Z',f,k,2.6);pop()
 def upmark():
  P('35 33 48 18 61 33 54 33 54 52 42 52 42 33Z',G(42,18,48,52,'fff2b0','edb245'),k,2.5)
 if i==0:
  P('29 54 C25 49 4 35 4 22 C4 7 18 2 29 14 C42 1 57 10 54 26 Q51 39 29 54Z',red,k,2.5)
  L('M10 22 Q10 11 21 13',ivory,2.7);L('M10 30 L18 30 22 24 27 37 32 26 35 30 44 30',ivory,2.6);plus(47,46,12,ivory)
 elif i==1:
  P('29 5 36 19 55 9 48 27 61 32 45 39 52 56 35 48 26 60 22 45 5 49 14 34 3 24 21 23Z',red,k,2.4)
  P('44 7 17 35 29 35 20 56 48 27 35 27Z',ivory,k,2.4)
 elif i==2:
  for x,y in [(5,17),(2,27),(7,36)]:P([x,y,34,y-3,34,y+3],steel,k,1.5)
  push(34,27,20)
  P('-15 -20 6 -20 5 -6 14 1 26 3 30 10 26 17 -14 17 -19 4Z',G(0,-20,4,17,'e4ba77','a27749','473b32'),k,2.5)
  P('-17 11 28 10 28 17 21 21 -17 21Z',steel,k,2);box(-16,-18,23,6,brass,k,1.5)
  for y in range(-9,4,5):L([-3,y+1,6+y*.3,y-2],ivory,2)
  for x in range(-12,23,7):L([x,17,x,21],k,2)
  pop()
 elif i==3:
  for a in range(4):
   push(32,32,90*a);L([-10,-23,-3,-29,5,-29,12,-23],k,6);L([-10,-23,-3,-29,5,-29,12,-23],ivory,2.7);pop()
  push(11,10,0,.66);magnet(0);pop()
 elif i==4:
  push(-1,2,0,.88);gem(2,.25);pop();upmark()
 elif i==5:
  push(0,4,0,.81);coin();pop();upmark()
 elif i==6:
  box(25,3,14,10,brass,k,2.6,2)
  dot(32,35,24,steel,k,2.5);dot(32,35,19,'273637',k,2)
  P('32 18 Q48 18 49 35 L32 35Z',brass)
  for j in range(8):push(32,35,j*45);L([0,-15,0,-17],ivory,2);pop()
  L([22,28,32,35,42,21],k,6);L([22,28,32,35,42,21],ivory,3);dot(32,35,3.8,'ffa953',k,1.5)
 elif i==7:
  P('14 6 24 6 Q32 21 40 6 L50 6 50 19 58 28 51 54 32 60 13 54 6 28 14 19Z',steel,k,2.6)
  P('17 10 21 10 25 20 39 20 43 10 47 10 47 24 52 29 46 49 32 54 18 49 12 29 17 24Z',G(21,11,36,53,'7e9dad','476170','283e4b'),k,1.8)
  for y in range(25,48,8):P([18,y,32,y+3,46,y,45,y+5,32,y+8,19,y+5],steel,k,1.5)
 elif i==8:
  for j in [0,180]:
   push(32,32,j);P('M-24 4 C-29 -17 -5 -36 17 -21 L22 -28 26 -9 7 -10 12 -15 C-7 -25 -19 -9 -16 4Z',green,k,2.3);pop()
  plus(32,32,12,ivory)
 else:
  for a,x in [(-17,23),(16,38)]:
   push(x,32,a);box(-13,-18,26,36,steel,k,2.5,3);box(-9,-14,18,28,'4b5550',k,1.3,1);P('0 -9 6 0 0 9 -6 0Z','ffd574');pop()
  for j in [0,180]:
   push(32,32,j);P('M-23 -18 Q-8 -33 12 -27 L14 -31 23 -19 7 -17 9 -21 Q-6 -26 -23 -14Z',brass,k,1.9);pop()
def builddrop():
 ims=[]
 for j in range(8):
  t=j*tau/8;begin()
  push(31,33,-7+sin(t)*4,.94)
  box(-20,-21,43,44,G(0,-22,1,22,'faf0ca','8a704c'),ink,2.6,4)
  box(-23,-24,41,43,G(0,-24,1,19,'6c9dae','365367','21313b'),ink,2.3,2)
  box(-19,-20,33,35,alpha('172531',.16),'ccd9cc',1,1)
  for x in range(-14,13,6):L([x,-19,x,14],'deefd646',.9)
  for y in range(-14,14,6):L([-18,y,13,y],'deefd646',.9)
  for y in [-6,0,6]:
   v=y-(7-y)*.2*sin(t);P([-16,v-2,-3,v-8,11,v-2,11,v+1,-3,v+7,-16,v+1],G(0,v-6,0,v+5,'fff5b9','e2ac55','b87726'),ink,1.6)
   L([-15,v-2,-3,v+3,10,v-2],ink,1)
  push(14,9,18+5*cos(t),.55);push(-32,-32);symbol('utility');pop();pop()
  pop();ims.append(finish(3))
 strip('build_item_drop',ims)
if __name__=='__main__':
 for i,key in enumerate(upgrades):
  begin();push(3,3,0,.90625);shop(i);pop();finish(3.6).save(ui/(key+'.png'))
 builddrop()
