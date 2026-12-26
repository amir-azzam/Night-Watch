from draw import *
import shutil
k='150f12';bone='fff0bd';bone2='b79965';rust='a04324';marrow='673320'
shell=['d9a36a','915039','562b28','281921','120f16']
hide=['e6dda1','adb469','767a47','474630','231b1c']
cloth=['c27b52','854437','48252a','251822']
horn=['fff6cd','ebd396','ab7951','4d2d28']
def brush(x,y,u,v,p):return G(x,y,u,v,*p)
def shine(p,w=1):L(p,'fff5c79e',w)
def spur(x,y,a,s=1):
 push(x,y,a,s)
 P('-8 5 Q-4 -9 -5 -32 Q0 -16 9 0 L6 6Z',brush(-6,-14,6,-18,horn),k,2)
 P('-4 -20 -2 -5 6 0 2 1Z','754438');L([-6,1,0,-1,6,2],marrow,1.3);pop()
def blister(x,y,r,t=0,weak=False):
 push(x,y,0,r/20)
 E(0,1,22,21,R(-5,-10,32,'c9792e','652018','220f14'),k,2.4)
 E(0,-1,18,18,R(-5,-7,25,'fffad0','ffd949' if weak else 'ffa32e','f78118' if weak else 'c95214','7a1f15'),'441318',1.7)
 if weak:
  push(0,-1,0,1+.05*sin(t));P('0 -15 C-12 -7 -10 9 0 15 C11 8 12 -9 0 -15Z',R(0,-2,16,'fffadc','ffda32','d9410d'),'c0470b',.8)
  P('0 -12 Q-5 1 0 12 Q5 0 0 -12Z','6a2016');pop()
  for j in range(6):
   push(0,0,j*60);P('-6 -19 -2 -26 6 -26 10 -20 2 -22Z',brush(0,-26,0,-19,horn),k,1.2);pop()
 L('M-16 -7 Q-14 -15 -5 -17','fff1ac',1.9);E(-9,-9,3.8,2.6,'ffffd6');dot(-12,-4,1.25,ivory)
 L('M2 15 Q12 13 15 4','ffcf42',1.4)
 for x,y in [(10,5),(13,-1),(7,9),(-7,11)]:dot(x,y,1.25,'ffd347ac')
 pop()
def husk(x,y,a,s=1):
 push(x,y,a,s)
 P('-18 11 Q-18 -13 0 -22 Q16 -21 21 -8 Q14 12 0 29 L-2 20 -10 25Z',brush(-7,-20,10,18,shell),k,2.4)
 P('-17 8 Q-14 -9 0 -20 L13 -16 1 -15 -12 -3Z','d78b51')
 P('-8 20 Q-4 1 13 -12 Q4 1 0 19 L-3 11Z','2d1920')
 L('M-9 11 Q-4 -6 9 -11','b96a39',1.55);L('M1 15 Q10 8 15 -5','905038',1.3)
 shine('M-13 -4 L-5 -15 2 -18',1.3);pop()
def back(t,side,rear,pulse,breaks):
 push(0,0,-12 if side else 0,1 if side else 1.1,1.1 if side else 1)
 for s in [-1,1]:
  for j in range(3):
   push(s*(51-8*j),-26+j*24,s*(54+22*j),.85+sin(t+j)*.05)
   spur(0,0,0,1.3);pop()
 E(0,0,65,70,brush(-35,-54,22,65,shell),k,4)
 r=random.Random(53)
 for i in range(16):
  a=i*tau/16;x=sin(a)*52;y=cos(a)*53
  husk(x,y,-degrees(a),.86+r.random()*.35)
 for i in range(23):
  a=i*2.399;v=16+(i/23)**.6*34;x=cos(a)*v;y=sin(a)*v
  E(x,y,10,13,'1f1218','ad562b',1.6)
  L([x-7,y+6,x-3,y+10,x+3,y+9],'e99943',1.2)
 for s in [-1,1]:
  push(0,0,0,s,1)
  for i in range(3):
   y=-32+i*26;L([18,y+6,33,y-5,50,y-5,56,y+3],'2c1a1b',5);L([18,y+6,33,y-5,50,y-5,56,y+3],'e47625',1.7)
  for x,y,v in [(42,-31,10),(52,-8,6),(37,7,12),(46,30,7),(23,36,6),(20,12,4)]:
   blister(x,y,v)
  pop()
 for i in range(3):
  if side:husk(-21+i*4,38+i*14,-8,.95-i*.09)
  else:husk(0,14+i*17,0,1.05-i*.1)
 if not breaks:
  push(0,-30 if side else -36)
  for s in (-1,1):
   push(0,0,0,s,1)
   P('16 -21 Q45 -31 44 -10 Q39 11 22 25 L32 4 33 -9Z',brush(19,-20,43,8,horn),k,2.5)
   shine('M35 -21 L40 -16 40 -8',1.6);pop()
  blister(0,0,24+1.1*cos(t)+pulse*4,t,True)
  pop()
 else:
  E(0,-32,26,23,'2b1014','c2431e',3)
  for i in range(6):
   push(0,-31,i*60);P([-7,-22,-4,-11,9,-21],rust,k,1.3);pop()
 pop()
def hair(t,side,back):
 for s in [-1,1]:
  push(0,0,0,s,1)
  for i in range(5):
   x=23+i*3;v=29+6*i+4*sin(i+t);w=x+18+7*cos(t+i)
   P(f'M{x-15} -21 Q{x+12} -18 {x+8} 6 Q{x+6} 29 {w} {v} Q{x+7} {v-2} {x+4} {v-8} L{x+5} {v+10} Q{x-14} 24 {x-15} -21Z',brush(x-11,-17,x+7,16,['965942','49282a','2d1921','1c131a']),k,1.5)
   L(f'M{x-9} -17 Q{x+6} -1 {x+1} 19 L{w-10} {v-6}','80503c',1.3)
  pop()
def crown(side):
 for s in [-1,1]:
  push(0,0,0,s,1)
  P('0 -22 Q20 -26 38 -51 Q38 -36 28 -24 L47 -35 Q40 -19 28 -13 L28 -5 11 -13 0 -8Z',brush(4,-37,15,-10,horn),k,2)
  P('9 -20 Q16 -24 26 -30 L20 -18Z','41211e')
  P('20 -18 33 -23 25 -14Z','62301f')
  shine('M3 -20 L16 -25 31 -39',1.5);L([9,-15,23,-12,30,-16],bone,1.1);pop()
 P('-11 -16 0 -46 11 -16 0 -6Z',brush(-8,-24,10,-20,horn),k,2)
 P('0 -32 5 -17 0 -12 -5 -17Z','702616',k,1.3);dot(-1,-19,1.8,'ffbb32')
def face(t,side,rear,jaw,dead):
 if rear:
  E(0,0,30,32,brush(-23,-22,16,20,shell),k,3);crown(0)
  for i in range(7):husk((i-3)*8,7+abs(3-i)*2,(3-i)*6,.52)
  return
 hair(t,side,rear)
 if side:
  P('-17 -20 Q6 -37 23 -16 L26 0 31 9 26 10 24 17 20 20 18 28 4 29 -11 16 -19 0Z',brush(13,-11,-6,26,hide),k,2.5)
  P('4 -1 24 -6 Q22 7 9 6Z',k);P('10 0 21 -3 Q17 5 10 0Z',mix('fff24a',k,min(1,dead*1.4)))
  P('9 9 20 5 14 13 6 12Z','6f6539');P('22 7 27 9 21 10Z',k)
  P(f'M4 14 L24 12 20 {17+jaw} 9 {18+jaw}Z',k,k,1.2)
  for i in range(4):P([8+i*4,14,11+i*4,13,10+i*4,17+i%2*2],bone)
  P(f'M3 17 L11 {18+jaw} 23 {16+jaw} 20 {24+jaw} 10 {26+jaw} -1 21Z',brush(16,16,8,28,hide),k,1.4)
  shine('M17 -7 L24 -9 25 -3',1.9)
  P('-22 -9 Q-5 -22 9 -15 L0 -4 3 7 -6 1 Q1 16 -6 31 L-12 15 -14 26 -26 16Z',brush(-21,-16,0,7,shell),k,1.7)
  L('M-17 -7 L0 -13 -6 -5 -5 4','b27142',1.5)
  push(0,0,-8,.79,1);crown(1);pop()
  return
 P('-24 -14 Q0 -30 24 -14 L24 2 20 11 15 14 14 23 5 31 -5 31 -15 21 -16 14 -23 7Z',brush(-10,-8,9,32,hide),k,2.5)
 for s in [-1,1]:
  push(0,0,0,s,1)
  P('2 -1 10 -7 22 -8 19 3 12 7 5 5Z','221419');P('5 0 12 -3 18 -4 14 1 8 3Z','ffdc26');E(11,-.7,2.8,1.6,'ffffc2')
  P('1 -2 8 -10 22 -10 14 -7Z','f7eaa4')
  P('7 8 21 4 14 11 14 18 9 12Z','536039');shine('M11 9 L19 5',1.2)
  P('0 3 4 10 1 11Z','29191a');L([16,3,15,9,13,12],'633424',1.35);pop()
 P(f'M-13 13 L-4 14 0 13 6 14 13 12 10 {20+jaw} 0 {23+jaw} -10 {20+jaw}Z',k,k,1.3)
 for i in range(6):
  x=-11+i*3.8;P([x,14,x+3.2,14,x+2,17+(i in (0,5))*2],bone)
  P([x+1,20+jaw,x+4,20+jaw,x+2.5,17+jaw],bone2)
 L([-10,22+jaw,-4,27+jaw,3,28+jaw,10,22+jaw],'6a6943',2)
 crown(0)

def joint(a,b,width,armor=0):
 x,y=a;u,v=b;length=hypot(u-x,v-y)
 push(x,y,degrees(atan2(y-v,x-u))+90,width/17,max(length/60,.1))
 P('0 -9 Q20 -10 17 15 L13 28 14 36 9 54 10 62 Q2 70 -10 62 L-12 46 -19 19 Q-22 -8 0 -9Z',brush(-16,7,16,14,hide),k,2.6)
 P('-13 2 Q-5 -5 4 0 L6 14 0 28 -6 40 -3 22 -9 25Z','d7d2929a')
 L('M8 4 Q14 19 3 32 L1 50','484229',1.6);L('M-14 23 L-9 36 -8 46 -4 51','574b2f',1.3);shine('M-15 14 Q-15 0 -8 -3',2.1)
 if armor:
  for j in range(3):husk(1,9+j*17,8,.96-j*.115)
  spur(-12,23,-52,.8)
 else:
  for j in range(3):
   dot(8-j*2,14+j*5,2.3-j*.43,'575538')
  for z in range(2):
   push(0,48+z*6,(-1)**z*6)
   P('-12 -4 Q0 1 12 -4 L11 4 Q0 9 -11 4Z',brush(-10,1,11,2,horn),k,1.4);pop()
 pop()
def foot(x,y,side,s,rear):
 push(x,y,0,s,1)
 if side:
  P('-10 -23 9 -22 Q10 -13 18 -11 L28 -8 32 -1 16 0 6 -2 -5 0 -13 -3 -14 -7Z',brush(3,-18,7,0,hide),k,2.3)
  P('-10 -13 2 -17 9 -11 2 -12 -4 -9Z','70753a');L([-8,-6,0,-9,8,-8,15,-5],'4e4d30',1.4)
  shine('M-10 -8 L-9 -4 -5 -3',1.5)
  for i in range(3):
   push(24-5*i,-6+i,0,.85)
   P('0 -4 Q10 -5 14 3 L6 2 1 4Z',brush(3,-5,5,5,horn),k,1.4);pop()
 else:
  P('-10 -23 10 -23 15 -11 20 -6 16 -2 -12 -2 -15 -10Z',brush(-7,-20,10,-4,hide),k,2.2)
  if not rear:
   for i in range(4):
    push(-11+8*i,-6,-7+i*5)
    P('-5 -4 -2 -10 4 -6 6 -1 3 5 -3 4Z',brush(0,-9,1,2,hide),k,1.3);P('-2 0 3 -2 3 6 -2 5Z',bone2,k,1);pop()
  else:E(2,-7,13,7,brush(-7,-10,5,1,hide),k,1.8)
 pop()
def hand(x,y,a,s,big,flex):
 push(x,y,a,s*(1.12 if big else .85),1.06 if big else .88)
 for i in range(4):
  push(-14+i*9,11+abs(i-1.5)*1.3,(1.5-i)*(12+flex*9)+5)
  z=24+(i%3)*3
  P(f'M-5 -2 Q-9 9 -5 17 L1 {z} 5 11 6 1Z',brush(-6,4,7,8,shell if big else hide),k,1.9)
  P(f'M-5 13 Q-9 27 4 {z+7} Q-2 21 5 15 L2 11Z',brush(-5,17,4,18,horn),k,1.5)
  L([-4,6,2,5],bone2,1.2);pop()
 P('-13 -5 -11 -14 9 -14 21 -2 21 13 13 20 9 15 4 19 -2 14 -9 18 -18 13Z',brush(-14,2,17,9,shell if big else hide),k,2.1)
 P('10 -5 Q28 -4 30 13 L24 26 23 13 13 9Z',brush(20,0,23,16,horn),k,2)
 for m in range(3):L([-11+9*m,11,-6+7*m,-5],bone2,1.4)
 if big:
  husk(0,-5,6,.87);spur(-12,3,-64,.85);blister(2,-7,6)
 pop()
def robe(x,y,t,side,s):
 push(x,y,-3 if side else 0)
 P('-36 -23 Q0 -42 36 -24 L46 13 58 49 41 43 36 63 28 45 18 67 0 46 -26 66 -24 39 -52 54 -41 21Z',brush(-35,-13,23,58,cloth),k,3)
 for j in range(6):
  u=(j-2.5)*13;v=39+12*sin(j*2.6)+sin(t+j)*4;w=u*1.4-7+sin(t+j)*7
  P([u-10,-16,u+10,-16,w+11,v-12,w+5,v-16,w,v+3,w-6,v-24,w-12,v-13],brush(u-7,-16,w+10,v,cloth),k,1.6)
  L([u-7,-10,w-5,v-18],alpha('dda063',.45),1.3)
  L([u+4,1,w+5,v-22],k,1)
 P('-39 -20 Q0 -9 38 -20 L39 -6 Q0 9 -41 -8Z',brush(0,-20,0,0,shell),k,2)
 for j in range(-3,4):dot(j*11,-9-abs(j)*2,2,bone2,k,1)
 push(10 if side else 0,-8,3,.42);husk(0,0,0);pop()
 pop()
def pose(key,j,n):
 t=tau*j/n
 act=key.split('_')[0];side=key.endswith(('left','right')) or act in ['idle','windup','charge','stagger','summon','death']
 rear=key.endswith('_up');left=key.endswith('left');s=-1 if left else 1
 walk=act in ['walk','charge'];charge=act=='charge';hurt=act=='hurt'
 wind=[.1,.48,.84,1][j] if act=='windup' else 0
 call=[.14,.74,1,.6][j] if act=='summon' else 0
 atk=[-.42,-.78,1,.43][j] if act=='attack' else 0
 stagger=[.65,1,.88][j] if act=='stagger' else 0
 dead=[0,.14,.33,.59,.83,1][j] if act=='death' else 0
 pulse=max(wind,call,1 if hurt and j==0 else 0)
 bob=4*cos(t*2) if walk else 2.7*cos(t)
 stride=1.4 if charge else 1
 roll=(4*sin(t) if walk else 1.8*sin(t))+(-13 if hurt and j==0 else 0)
 hx=151+roll if side else 160+roll
 hy=181+bob*.5+wind*14+charge*14+stagger*24+dead*69-call*2
 cx=hx+(8+atk*12-17*wind+charge*24+dead*19 if side else 0)
 cy=hy-57+bob*.5+wind*7+charge*10+stagger*6-call*2+dead*35+(8*atk if not side else 0)
 def leg(z):
  phase=t+(0 if z==1 else pi);v=cos(phase)*stride if walk else 0;lift=max(0,sin(phase))*stride if walk else 0
  if side:
   ax=147+z*((9 if walk else 23)+wind*17)+v*39-dead*41;ay=300-((z<0)*12 if not walk else 0)-23*lift
   knee=(169+z*15+v*24+lift*20+dead*16,232+10*bob/5-lift*17+dead*41)
   hip=(hx+z*10,hy)
  else:
   ax=160+z*(36+7*abs(v));ay=300-(11*(1+(-1 if rear else 1)*v)+18*lift if walk and lift>0.01 else 0)
   knee=(160+z*(39+8*lift),229+v*9-lift*21+bob)
   hip=(hx+z*22,hy)
  ankle=(ax,ay-15)
  joint(hip,knee,23);joint(knee,ankle,15,1 if (z*s==-1 if side else z==(-1 if rear else 1)) else 0)
  foot(ax,ay,side,1 if side else z,rear)
 def arm(z):
  big=z*s==-1 if not rear else z==1
  if side:big=z*s==1
  phase=t+(0 if z==1 else pi)
  swing=sin(phase+1.2)*stride if walk else .18*sin(phase)
  if side:
   shoulder=(cx+7-z*7,cy+4+z*12)
   elbow=(cx+21-21*swing+14*z+15*atk,cy+57+z*6-abs(swing)*10)
   wrist=(cx+48-42*swing+z*9,cy+96+z*7-abs(swing)*17)
   angle=-20+swing*17
   if charge:
    elbow=(cx-28+z*23,cy+43+10*swing);wrist=(cx+71 if z==1 else cx-76,cy+49 if z==1 else cy+56+13*swing);angle=-95 if z==1 else 48
   if wind or call:
    b=max(wind,call);angle=-20-129*b
    elbow=(cx+35+z*16+44*b,cy+55-59*b+14*z);wrist=(cx+60+z*19+19*b,cy+93-167*b+17*z)
    if z<0 and wind:elbow=(cx+38,cy+22);wrist=(cx+95,cy+46);angle=-52
    if call:
     elbow=(cx+38*z,cy+57-19*b);wrist=(cx+78*z,cy+90-48*b);angle=z*(-9-82*b)
   if atk:
    elbow=(cx+25+24*atk+10*z,cy+53-42*abs(atk)+8*z);wrist=(cx+40+54*atk,cy+86-61*abs(atk)+z*18);angle=-28-67*atk
   if stagger or dead:
    b=max(stagger,dead);elbow=(cx-13*b,cy+49-35*dead);wrist=(cx+40*z,cy+91-98*dead-z*11);angle=dead*-72*z
  else:
   shoulder=(cx+z*57,cy+6)
   elbow=(cx+z*(81+12*abs(atk)),cy+53+10*swing-45*abs(atk))
   wrist=(cx+z*((84+8*swing+7*atk if rear else 90+8*swing-16*atk)),cy+93+13*swing-39*abs(atk)+(38*atk if not rear else -46*atk))
   angle=-z*(10+14*swing+46*abs(atk))
   if atk>0:angle=(z*23 if not rear else -z*164)
  joint(shoulder,elbow,21 if big else 17,big)
  joint(elbow,wrist,20 if big else 15,big)
  x,y=shoulder;husk(x,y,-z*21,1.19 if big else .99)
  if big:spur(x-z*11,y-4,-z*37,.92);blister(x+1,y-4,9)
  hand(*wrist,angle,1 if side else -z,big,abs(atk)+wind+call)
 def torso():
  push(cx,cy,0,1,1)
  P('-49 -16 Q-6 -38 47 -15 Q55 4 37 33 L26 66 -31 66 -44 30Z',brush(-28,-15,26,45,hide),k,3)
  if side:
   P('-17 -25 Q16 -31 43 -16 L36 -2 26 0 17 -9 2 -5 -8 8Z',brush(0,-24,9,12,shell),k,2)
   for i in range(3):husk(6+12*i,-8+5*i,23,.66-i*.09)
  for z in [-1,1]:
   push(0,0,0,z,1)
   for i in range(4):
    y=i*11;P([4,12+y,38-i*2,-1+y,34-i*2,10+y,3,21+y],brush(15,y,20,y+18,shell),k,1.7)
    L([12,y+10,32-i*2,y+2],bone2,1.5)
   pop()
  pop()
 def hive():
  x=cx-42 if side else cx;y=cy-12 if side else cy-19
  push(x,y,-11+charge*9 if side else 0,.94 if side else 1,1-.36*dead)
  back(t,side,rear,pulse,dead>.5);pop()
 def head():
  x=cx+56+charge*7 if side else cx;y=cy-10 if not rear else cy-43
  y+=stagger*17-12*call+wind*6+charge*8+4*cos(t+.5)+dead*11
  push(x,y,8+16*stagger+dead*61-call*19 if side else roll*.6,1.04 if side else 1.1)
  face(t,side,rear,round(5*max(call,wind,abs(atk),charge)),dead);pop()
 push(320 if left else 0,0,0,s,1)
 if dead>.1:
  for i in range(18):
   a=i*2.399;q=dead*(75+28*sin(i));E(151+q*sin(a),280+q*.15*cos(a),24*dead,8*dead,'541e1b',k,1.7)
 leg(-1);leg(1)
 if side:arm(-1)
 if not rear and not side:hive()
 torso()
 push(hx,hy,dead*18,1,1-dead*.6);robe(0,0,t,side,s);pop()
 if rear:head();arm(1);arm(-1);hive()
 elif side:
  hive()
  if wind or charge or call or dead>.5 or atk>.65:arm(1);head()
  else:head();arm(1)
 else:arm(-1);arm(1);head()
 if call:
  for i in range(5):
   x=100+33*i+9*sin(i+t);y=100-(36+12*sin(i))*call+cos(i+t)*9
   push(x,y,15*sin(t+i),.32+.54*call)
   P('0 -12 Q-15 -17 -16 -8 L-13 5 0 15 13 5 16 -8 Q16 -16 0 -12Z',brush(-5,-15,4,12,shell),k,2.7)
   blister(0,-2,9)
   for z in (-1,1):spur(z*10,0,z*31,.59)
   pop()
 if dead>.35:
  for i in range(12):
   a=i*2.399;q=dead*(82+22*sin(i));x=150+q*cos(a);y=255-88*(sin(pi*dead))*(1+sin(a))*.7+q*sin(a)*.23;husk(x,y,i*42+dead*242,.22+(i%3)*.12)
 pop()
def buildboss(test=False):
 path=enemies/'hive_mother.png';old=enemies/'hive_mother_v2.png'
 meta=json.loads(path.with_suffix('.json').read_text());out=Image.new('RGBA',(1920,4800))
 overview=sheet(6*166,15*158)
 for key,v in meta['rows'].items():
  for j in range(v['frames']):
   begin(320,320,3);pose(key,j,v['frames']);im=finish(5.5)
   x,y,u,b=im.getbbox()
   if min(x,y,320-u,320-b)<3:print(key,j,im.getbbox())
   out.paste(im,(j*320,v['row']*320));show(overview,im,j*166,v['row']*158,155)
 overview.save(fx/'overview.png')
 if test:
  s=sheet(960,640)
  for pos,(i,j) in enumerate([(0,0),(2,1),(3,1),(11,3),(9,5),(1,1)]):show(s,out.crop((j*320,i*320,j*320+320,i*320+320)),pos%3*320,pos//3*320)
  s.save(fx/'detail.png')
 else:
  if not old.exists():shutil.copyfile(path,old)
  out.save(path)
if __name__=='__main__':buildboss()
