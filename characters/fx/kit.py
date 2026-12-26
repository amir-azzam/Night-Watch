from draw import *
classes='tank fighter assassin marksman mage support summoner controller'.split()
tags='offense defense utility build'.split()
other='gold scrip dodge aim_manual aim_auto aim_hybrid'.split()
rar=['common','rare','epic','endgame','evolution']
palette=['b8b9aa','68b6d5','c098cf','f28051','edc264','e27051','80b8d2','92be89','e7b55b']
def symbol(key):
 gold=G(14,6,40,55,'fff7be','f7c657','b46620','ffe697')
 steel=G(18,6,34,56,'fffae3','d4d4c6','8b9b9b','e1dbc1')
 k=ink; a=['83bac7','db8652','d45a4b','d9ba6c','8acfcd','9aca8e','dfb776','b49eca',*palette[5:],'ecb655','98b692','f9c65b','e4b259','91c9c5','e9b55f'][(classes+tags+other).index(key)]
 paint=G(18,9,36,58,mix(a,ivory,.52),a,mix(a,k,.3)); edge=mix(a,ivory,.62)
 def blade():
  P('-4 9 -5 -20 0 -32 5 -20 4 9Z',steel,k,2);P('0 -28 0 8 4 7 4 -19Z','626e70')
  box(-3,10,6,14,'885536',k,2);box(-10,7,20,5,gold,k,1.8,1);box(-4,23,8,4,gold,k,1.5,1)
  for z in range(14,23,4):L([-2,z,2,z-2],ivory,.9)
 if key=='fighter':
  for s in (-1,1):push(32,34,s*43);blade();pop()
  P('32 23 41 32 32 41 23 32Z',paint,k,2);P('32 26 32 35 26 32Z',edge)
 elif key in ['tank','defense']:
  P('6 13 32 4 58 13 55 35 Q52 48 32 60 Q12 48 9 35Z',steel,k,2.7)
  P('12 17 32 10 52 17 49 35 Q46 44 32 53 Q18 44 15 35Z',paint,k,2)
  P('32 11 51 18 48 35 Q44 44 32 52Z','182b35a0')
  if key=='tank':
   P('18 24 23 18 41 18 46 24 44 39 36 44 36 32 43 29 43 26 21 26 21 29 28 32 28 44 20 39Z',steel,k,2)
   L([32,18,32,23],a,3)
  else:
   for i in [19,30]:P([19,i+7,32,i,45,i+7,44,i+13,32,i+7,20,i+13],ivory,k,1.6)
 elif key=='assassin':
  P('4 51 Q10 8 32 4 Q53 9 60 51 L43 44 32 59 21 44Z',G(10,14,37,56,'b6b2a2','464b4e','242832'),k,2.5)
  P('12 40 Q16 19 32 15 Q50 23 52 40 L32 55Z',k);P('14 37 32 32 50 37 32 57Z',paint,k,2)
  P('32 34 32 55 17 38Z','812e2b');L([19,28,27,30],ivory,2.6);L([37,30,45,28],ivory,2.6);L([17,21,31,10,39,14],edge,1.6)
 elif key in ['marksman','aim_manual','aim_auto','aim_hybrid']:
  if key=='marksman':
   for s in [-1,1]:
    push(32,32,0,s,1);P('14 -15 28 -20 24 -10 14 -5 23 -7 19 1 14 3Z',gold,k,1.8);pop()
  r=19 if key=='marksman' else 21
  ring(32,32,r,k,8);ring(32,32,r,steel,4)
  for i in range(4):
   push(32,32,i*90);L([0,-28,0,-13],k,7);L([0,-28,0,-13],paint,3.7);pop()
  if key=='marksman':dot(32,32,7,gold,k,2);dot(32,32,3,k)
  if key!='marksman':
   if key!='aim_manual':
    P('34 15 21 34 30 34 27 48 44 27 35 27Z',paint,k,2)
   if key!='aim_auto':
    push(6,7,0,.94) if key=='aim_manual' else push(19,19,0,.7)
    P('21 17 55 37 41 40 48 54 40 58 33 43 24 52Z',ivory,k,3);pop()
 elif key=='mage':
  P('35 4 C37 20 8 19 14 43 Q18 57 32 59 Q62 56 53 24 Q51 34 45 33 C53 13 38 14 35 4Z',paint,k,2.5)
  P('34 18 23 39 31 54 43 36 34 41 35 31 29 37Z',k)
  P('32 27 25 41 31 51 38 40 31 43Z',ivory)
  P('11 12 18 24 9 30Z',gold,k,1.5)
 elif key=='support':
  for s in [-1,1]:
   push(32,32,0,s,1);P('5 -10 29 -19 26 -7 15 -2 25 -4 21 5 12 7 18 8 15 15 4 17Z',steel,k,2);pop()
  P('24 10 40 10 40 23 52 23 52 40 40 40 40 54 24 54 24 40 12 40 12 23 24 23Z',paint,k,2.5)
  L('16 32 25 32 29 25 34 39 38 32 47 32',k,2.6)
 elif key=='summoner':
  for i in [0,120,240]:
   push(32,32,i);L([-10,-5,-18,-14,-11,-21,11,-21,18,-14,10,-5],k,6);L([-10,-5,-18,-14,-11,-21,11,-21,18,-14,10,-5],steel,3)
   E(0,-21,9,6,paint,k,2);L([-4,-22,4,-22],ivory,1.8);pop()
  P('32 16 46 25 46 40 32 48 18 40 18 25Z',steel,k,2);dot(32,32,9,k);dot(32,32,5,paint);dot(30,30,1.7,ivory)
 elif key=='controller':
  for i in range(6):
   push(32,32,60*i);P('0 4 -4 -7 -4 -16 -10 -21 -8 -25 -3 -22 0 -30 3 -22 8 -25 10 -21 4 -16 4 -7Z',steel,k,1.7);pop()
  P('32 16 46 24 46 40 32 48 18 40 18 24Z',paint,k,2);P('32 21 37 32 32 43 27 32Z',ivory,k,1.6)
 elif key=='offense':
  push(33,31,33)
  for x,y in [(-12,8),(12,8),(0,-2)]:
   push(x,y);P('-5 -4 Q-5 -15 0 -23 Q5 -15 5 -4Z',paint,k,2);box(-5.6,-4,11.2,22,gold,k,2,1);box(-6,15,12,4,steel,k,1.5);L([-2.8,-1,-2.8,12],ivory,1.5);pop()
  pop()
 elif key=='utility':
  push(32,32,42)
  P('-5 -6 Q-21 -21 -6 -30 L-6 -17 0 -14 6 -17 6 -30 Q21 -20 5 -6 L8 20 Q8 30 0 30 Q-8 30 -8 20Z',steel,k,2.5)
  box(-4,-5,8,18,paint,k,1.6,2);dot(0,21,3.7,k);pop()
 elif key=='build':
  for y in [26,15,4]:
   push(0,y);P('4 14 32 1 60 14 60 20 32 33 4 20Z',G(4,10,54,26,ivory,a,'875832'),k,2.4);P('5 14 32 26 59 14 32 2Z',paint,k,1.5);L([32,26,32,31],k,1.7);pop()
  P('20 18 32 12 44 18 32 23Z',k)
 elif key=='dodge':
  for y,x in [(19,9),(31,3),(43,7)]:P([x,y,26,y-2,26,y+2],steel,k,1)
  for x in [14,33]:
   P([x,10,x+12,10,x+28,32,x+12,54,x,54,x+14,32],paint if x==33 else steel,k,2.5)
 elif key=='gold':coin()
 elif key=='scrip':
  push(32,32,-14)
  for x,y in [(-1,7),(1,0),(-1,-6)]:
   push(x,y);box(-26,-14,52,29,paint,k,2.3,3);box(-22,-10,44,21,'3d5145',ivory,1,2)
   for s in [-1,1]:
    L([s*16,-6,s*16,6],a,2);L([s*12,-3,s*12,3],a,1.5)
   P('0 -9 9 0 0 9 -9 0Z',ivory,k,1);P('0 -5 4 0 0 5 -4 0Z',k);pop()
  pop()
def coin():
 dot(32,33,27,G(10,8,47,57,'fff6b2','dba03f','894612'),ink,2.6)
 dot(32,30,25,G(6,16,52,47,'fff2ae','ffdc74','c38226','ffe589'),'774219',1.2)
 dot(32,30,20,G(22,10,46,50,'99551a','d38421','ffc958'),'fff2b7',1.4)
 for a in range(0,360,20):
  push(32,30,a);L([0,-22,0,-24],'8d521b',1.2);pop()
 for s in [2,0]:
  push(32,30+s);P('0 -17 13 -3 0 15 -13 -3Z','77370e' if s else G(0,-15,3,12,'fffbc6','f9ca57','ffed94'),'7b420d',1.7);P('0 -9 6 -3 0 6 -6 -3Z','ac6216');pop()
def icons():
 for key in classes+tags+other:
  begin()
  if key=='offense':push(7,-.4,0,.9)
  elif key in ['aim_manual','aim_auto','aim_hybrid','marksman','scrip','support']:push(3,3,0,.90625)
  else:push()
  symbol(key);pop();finish(4).save(ui/(key+'.png'))
if __name__=='__main__':icons()
