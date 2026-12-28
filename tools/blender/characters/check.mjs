// From game/ after npm run build, run node ../tools/blender/characters/check.mjs /tmp/crew [parts]
// Parts are any of start,crowd,heroes,horde,boss,motion,maps,angles, separated by commas. capture.sh runs
// them side by side. Run perf on its own, since anything else on the GPU changes the numbers.
// Live game, plus controlled poses using the same scene, lights and renderer.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(resolve('package.json'));
const { chromium } = require('playwright-core');
const { WebSocket } = require('ws');
require('tsx/cjs');
const { startApp } = require('./server/app.ts');
const { spawnEnemy } = require('./server/sim/enemies.ts');
const { ENEMY_TYPES } = require('./shared/types.ts');
const { rollChoices } = require('./server/sim/levelup.ts');
const { refreshStats } = require('./server/sim/players.ts');
const { makeBrain } = require('./scripts/bot-brain.ts');
const wire = require('./shared/wire.ts');
const { joints } = require('./client/three/characters/rig.ts');
const out = process.argv[2] ?? '/tmp/crew';
const parts = new Set((process.argv[3] ?? 'start,crowd,heroes,horde,boss,motion,maps').split(','));
const perf = parts.has('perf');
mkdirSync(out, { recursive: true });
const port = Number(process.env.PORT ?? 3401);
const app = await startApp({ port, profilesPath: null });
const site = 'http://localhost:' + app.port;
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome',
  args: ['--enable-gpu', '--use-angle=gl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: {width:1280,height:720} });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if(m.type() === 'error') errors.push(m.text()); });
page.on('response', r => { if(r.status() >= 400) errors.push(r.url()); });
const wait = ms => new Promise(r => setTimeout(r, ms));
const bots = [];
const shot = name => page.screenshot({ path: resolve(out, name + '.jpg'), quality: 94 });
const crew = ['pella','sivra','brontel','ombru','kestil','dorrum','veskir','nacreth','tullo','torven'];
let room;
async function bot(index) {
  const socket = new WebSocket('ws://localhost:' + app.port + '/ws');
  bots.push(socket);
  const decode = wire.snapshotDecoder(), brain = makeBrain(index);
  const send = msg => socket.send(JSON.stringify(msg));
  let id, seq = 0;
  const timer = setInterval(() => {
    const p = room.world?.players.find(o => o.id === id);
    if (p && perf) send({t:'in',s:++seq,...brain(room.world,p)});
  }, 1000/30);
  socket.on('close', () => clearInterval(timer));
  await new Promise(resolve => {
    socket.on('open', () => send({t:'join',room:'CREW',name:'bot'+index}));
    socket.on('message', (data,binary) => {
      const m = binary ? decode(data) : JSON.parse(String(data));
      if (m.t === 'ping') send({t:'pong',n:m.n});
      if (m.t === 'joined') { id = m.you; resolve(); }
      if (m.t === 's' && m.lu?.choices) send({t:'choose',r:m.lu.r,i:0});
    });
  });
}
let timer;
try {
  await page.goto(site + '/?room=CREW&debug=1');
  await page.getByPlaceholder('Your name').fill('Scout');
  await page.getByRole('button',{name:'Join room'}).click();
  await page.getByRole('heading',{name:'Pick a hero'}).waitFor();
  room = app.rooms.get('CREW');
  room.profiles.mayPick = () => true;
  for(let i=1;i<4;i++) await bot(i);
  [...room.members.values()].forEach((m,i) => { m.hero = ['pella','sivra','brontel','torven'][i]; m.ready = true; });
  // The seed picks the map. This one is the City, so that every run has the same backdrop.
  const random = Math.random;
  Math.random = () => 46936/2**31;
  room.handle(room.host,{t:'start'});
  Math.random = random;
  const world = room.world;
  world.spawning = false;
  world.players.forEach((p,i) => Object.assign(p,{x:2400+(i ? 185*i : 0),y:2400,invulnUntil:1e12}));
  await page.waitForFunction(() => window.animReport?.().heroes.length === 4 && window.animReport().ready);
  await wait(1000);
  if(parts.has('start')) await shot('start');
  if(perf || parts.has('crowd')) {
    world.time = 720;
    world.team.level = 22;
    world.spawning = true;
    for (const p of world.players) {
      for (let j = 0; j < 16; j++) {
        const choices = rollChoices({...p,level:22},'level',world.rng);
        const choice = choices[Math.floor(world.rng()*choices.length)];
        if (choice) world.apply(p,choice);
      }
      refreshStats(p);
    }
    const types = [...Array(12).fill('shambler'), ...Array(8).fill('runner'), 'spitter','spitter','bloater','bloater','brute'];
    timer = setInterval(() => {
      world.team.xp = -1e12;
      world.pickups = world.pickups.filter(k => k.kind !== 3);
      world.pickQueue.length = 0;
      if (world.state.kind === 'levelup') for (const p of world.players) world.choose(p.id,world.state.round,0);
      if (world.state.kind === 'countdown') world.state.timeLeft = 0;
      for (const p of world.players) Object.assign(p,{hp:p.stats.maxHp,invulnUntil:0,life:{kind:'alive'}});
      const p = world.players[0], pool = world.enemies;
      let near = 0, brutes = 0;
      for(let i=0;i<pool.high;i++) if(pool.alive[i]){
        if(ENEMY_TYPES[pool.type[i]] === 'brute') brutes++;
        if(Math.abs(pool.x[i]-p.x)<900 && Math.abs(pool.y[i]-p.y)<560) near++;
      }
      for(let i=near;i<155 && i<near+8;i++) {
        const a = Math.random()*Math.PI*2, r = 280+Math.random()*480;
        const type = types[Math.floor(Math.random()*types.length)];
        spawnEnemy(world,type === 'brute' && brutes>=4?'shambler':type,p.x+Math.cos(a)*r,p.y+Math.sin(a)*r*0.6);
      }
    },30);
    await wait(perf?10000:4400);
    await shot(perf?'perf':'crowd');
    const stats = await page.evaluate(async ms => {
      const g = window.gameScene, gl = g.stage.renderer.getContext();
      const gpu = gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL);
      const {frame,work} = g.timing;
      frame.length = work.length = 0;
      const calls = [], tris = [], enemies = [];
      const sample = setInterval(() => {
        const r = window.animReport();
        calls.push(r.calls); tris.push(r.triangles); enemies.push(g.deps.interp.latest.e.length / 6);
      },120);
      await new Promise(r => setTimeout(r,ms));
      clearInterval(sample);
      const q = (a,p) => [...a].sort((a,b)=>a-b)[Math.floor(p*a.length)];
      return {gpu,frames:frame.length,median:q(frame,.5),p99:q(frame,.99),cpu:q(work,.5),cpu99:q(work,.99),
        enemies:q(enemies,.5),calls:q(calls,.5),triangles:q(tris,.5),peakTriangles:Math.max(...tris),players:g.heroes.size};
    },perf?30000:1500);
    console.log(stats);
    writeFileSync(resolve(out,perf?'perf.json':'stats.json'),JSON.stringify(stats,null,2));
    clearInterval(timer);
  }
  if(['heroes','horde','boss','motion','maps','angles'].some(p=>parts.has(p))) {
    await page.evaluate(() => {
      const g = window.gameScene;
      g.stage.renderer.setAnimationLoop(null);
      g.reset();
      g.circles.clear(); g.under.mesh.visible = g.over.mesh.visible = false;
      g.stage.forget(); g.stage.follow(2400,2400,1);
    });
    async function capture(name, setup, args) {
      await page.evaluate(setup,args);
      await wait(350);
      const data = await page.evaluate(() => {
        const s = window.gameScene.stage;
        s.render();
        return s.renderer.domElement.toDataURL('image/jpeg',.96);
      });
      writeFileSync(resolve(out,name+'.jpg'),Buffer.from(data.split(',')[1],'base64'));
    }
    if(parts.has('heroes')) for (const [i,id] of crew.entries()) {
      await capture(id, ({id,i}) => {
        const g = window.gameScene, s = g.stage, snap = g.deps.interp.latest;
        const ps = snap.ps.slice(0,3).map((p,k) => ({...p,h:id,x:2400+(k-1)*155,y:2400,
          aim:[1.57,.87,-1.79][k],ev:k===2,inv:false,dsh:false,ls:0,away:false}));
        if (i===0) s.setLook('camp');
        s.camera.position.set(24,2.70,29.8); s.camera.lookAt(24,1.12,24);
        g.drawPlayers(ps,snap,0,0.016);
        for(const p of ps) for(let k=0;k<35;k++) g.heroes.get(p.id).view.update(p,1/60,p.aim,false);
      },{id,i});
    }
    if(parts.has('horde')) await capture('infected', kinds => {
      const g = window.gameScene, s = g.stage;
      for(const {view} of g.heroes.values()) view.root.visible=false;
      // The horde leaves out whoever the last frame did not show, so point the camera first.
      s.camera.position.set(24,4.3,34); s.camera.lookAt(24,1.3,24); s.render();
      const list = [0,1,2,3,4,5].map((kind,i)=>({id:11+i,kind:kinds.indexOf(['shambler','runner','spitter','bloater','brute','nest'][kind]),x:2010+i*150,y:2400,extra:100,flags:0}));
      const heroes = [{x:2400,y:4400,ls:0}];
      for(let i=0;i<45;i++) g.horde.update(list,heroes,[],undefined,1/60);
      g.fixtures.update(list,null,[],heroes,5,7,6,.016);
    }, ENEMY_TYPES);
    if(parts.has('boss')) for(const split of [false,true]) await capture(split?'split':'tank', split => {
      const g = window.gameScene, s = g.stage;
      g.horde.clear(); s.setLook('hospital');
      const boss = {hp:split?39:99,mhp:100,enraged:split,stunned:false,mark:0};
      const list=[{id:999,x:2400,y:2400,kind:6,extra:boss.hp}];
      // The warning runs its 1.2 s and is caught as the claw crosses the middle of the cone.
      const cone=p=>({id:7,a:.38,arc:2.094,p,o:0});
      for(let i=0;i<195;i++) g.fixtures.update(list,boss,i<130?[]:[cone((i-130)/72)],[{x:2600,y:2800,ls:0}],5,7,6,1/60);
      s.camera.position.set(24,10.3,37); s.camera.lookAt(25.5,1.45,25.6);
    },split);
    if(parts.has('boss')) await capture('sweep', () => {
      const g=window.gameScene,s=g.stage;
      const snap=g.deps.interp.latest;
      const ps=snap.ps.map((p,k)=>({...p,h:['pella','tullo','torven','sivra'][k],x:2150+165*k,y:2640,aim:-1.4,ls:0,inv:false}));
      const tank={id:999,x:2400,y:2280,kind:6,extra:40};
      const boss={hp:40,mhp:100,enraged:false,stunned:false,mark:0};
      s.forget();
      // The camera that leans toward her lives in the renderer here and in the stage on the maps branch.
      if(g.look) g.look(ps[0],tank,1); else s.follow(ps[0].x,ps[0].y,1,tank,[]);
      g.circles.begin(0); g.drawPlayers(ps,snap,0,.016); g.circles.commit();
      for(let i=0;i<64;i++) g.fixtures.update([tank],boss,[{id:8,a:1.02,arc:2.094,p:i/72,o:0}],ps,5,7,6,1/60);
    });
    // Each picture is one hero in one action at four moments, left to right.
    const actions = {run:['run','tullo'],slash:['fire','kestil'],smash:['fire','dorrum'],shoot:['fire','torven'],bow:['fire','veskir'],
      cast:['cast','sivra'],roll:['roll','kestil'],hit:['hit','brontel'],down:['down','ombru'],revive:['revive','pella'],death:['death','nacreth'],win:['win','brontel']};
    if(parts.has('motion')) for (const [name,[action,hero]] of Object.entries(actions)) await capture(name, ([action,hero]) => {
      const g=window.gameScene,s=g.stage,snap=g.deps.interp.latest;
      g.reset();s.setLook('camp'); s.follow(2400,2400,1);
      s.camera.position.set(24,4.4,31.2); s.camera.lookAt(24,1,24);
      const ps=snap.ps.map((p,k)=>({...p,h:hero,x:2115+190*k,y:2400,aim:.55,ls:0,dsh:false,inv:false,ev:false,hp:100}));
      g.drawPlayers(ps,snap,0,.016);
      for (const [i,p] of ps.entries()){
        const h=g.heroes.get(p.id).view;
        if(['run','fire','cast'].includes(action)){
          p.x-=305+i*39;
          for(let j=0;j<40;j++){p.x+=6; h.update(p,1/60,.55,false);}
        }
        if(action==='cast') h.cast(.55);
        if(action==='fire') h.fire(.55);
        if(action==='roll') { p.dsh=p.dodging=true; h.update(p,1/60,.55,false); p.dsh=false; delete p.dodging; }
        if(action==='hit') p.hp=80;
        if(action==='down'||action==='revive'||action==='death') p.ls=1;
        if(action==='revive'||action==='death'){
          for(let j=0;j<45;j++) h.update(p,1/60,.55,false);
          p.ls=action==='death'?2:0;
        }
        const frames=({roll:18,run:19,cast:24,fire:14,down:42,revive:36,death:60,win:70,hit:13})[action];
        const n= Math.floor((i+.5)*frames/4);
        for(let j=0;j<n;j++) {
          if(['run','fire','cast'].includes(action))p.x+=6;
          h.update(p,1/60,.55,action==='win');
        }
      }
    },[action,hero]);
    // Everyone from six sides, painted and in plain grey, under the same lamp and lens. Then their heads.
    if(parts.has('angles')) {
      // Every picture has to be on the card before the first sheet.
      await page.evaluate(crew=>{ const g=window.gameScene, snap=g.deps.interp.latest; g.drawPlayers(crew.map((h,i)=>({...snap.ps[0],id:800+i,h})),snap,0,.016); g.stage.render(); },crew);
      await wait(2500);
    }
    if(parts.has('angles')) for(const evolved of [false,true]) for(const [what,names] of [['crew-1',crew.slice(0,5)],['crew-2',crew.slice(5)],
      ['infected-1',['shambler:0','shambler:1','shambler:2','runner:0']],['infected-2',['runner:1','spitter:0','bloater:0','brute:0']]]) for(const grey of [false,true]) for(const near of [false,true]) {
      const zombies=what.startsWith('infected');
      if(evolved && (zombies || grey || near)) continue;
      const data=await page.evaluate(({names,zombies,grey,near,evolved,kinds,joints})=>{
        const g=window.gameScene, s=g.stage, r=s.renderer, angles=[0,45,90,180,-90,-45], w=near?260:240, h=near?260:320;
        const sheet=document.createElement('canvas'), ink=sheet.getContext('2d'), snap=g.deps.interp.latest;
        sheet.width=w*angles.length; sheet.height=h*names.length;
        g.reset(); g.horde.clear(); s.setLook('camp'); s.follow(2400,2400,1);
        // A long lens stands back far enough that nothing is cut off at the front.
        const wide=s.camera.fov; s.camera.fov=10; s.camera.updateProjectionMatrix();
        const size=r.domElement, put=(col,row)=>ink.drawImage(size,(size.width-size.height*w/h)/2,0,size.height*w/h,size.height,col*w,row*h,w,h);
        const lens=(middle,tall,x=24,z=24)=>{ const d=tall/2/Math.tan(s.camera.fov*Math.PI/360); s.camera.position.set(x,middle+d*.07,z+d); s.camera.lookAt(x,middle,z); };
        // A plain material of the kind the scene already uses.
        let plain; s.scene.traverse(o=>{ if(!plain && o.isMesh && o.material.isMeshLambertMaterial) plain=new o.material.constructor({color:0xb9b4ae}); });
        names.forEach((name,row)=>angles.forEach((angle,col)=>{
          const turn=Math.PI/2+angle*Math.PI/180;
          if(!zombies) {
            const p={...snap.ps[0],id:900+row,h:name,x:2400,y:2400,aim:turn,ev:evolved,inv:false,dsh:false,ls:0,away:false};
            for(const {view} of g.heroes.values()) view.root.visible=false;
            g.drawPlayers([p],snap,0,.016);
            const {view}=g.heroes.get(p.id), body=view.root.getObjectByProperty('isSkinnedMesh',true), tall=body.skeleton.bones[2];
            for(let k=0;k<50;k++) view.update(p,1/60,turn,false);
            view.root.updateMatrixWorld(true);
            const top=tall.getWorldPosition(s.camera.position.clone()).y;
            near?lens(top+.13,.56):lens(top*.62,top*1.75);
            const own=body.material; if(grey) body.material=plain;
            s.render(); put(col,row); body.material=own;
          } else {
            const [kind,look]=name.split(':'), type=kinds.indexOf(kind), count={shambler:3,runner:2}[kind]??1;
            let id=1; while(Math.floor(((id*.618)%1)*7919)%count!==Number(look)) id++;
            for(const {view} of g.heroes.values()) view.root.visible=false;
            g.horde.clear();
            const high=g.horde.heightOf(kind);
            lens(high*.5,high*1.3); s.camera.updateMatrixWorld(); s.render();
            for(let k=0;k<30;k++) { g.horde.update([{id,kind:type,x:2400,y:2400,extra:100,flags:0}],[],[],{x:2400,y:2400},1/60); g.horde.zombies.get(id).facing=turn; }
            g.horde.update([{id,kind:type,x:2400,y:2400,extra:100,flags:0}],[],[],{x:2400,y:2400},0);
            const body=[...g.horde.bodies.values()].find(o=>o.count).mesh, {zcolor,rig}=body.geometry.attributes, was=[zcolor.array.slice(),rig.array.slice()];
            if(near) {
              // Look at the head where the pose has put it.
              const {image}=g.horde.uniforms.bones.value, at=(image.width*body.geometry.attributes.frames.getX(0)+joints.indexOf('head')*3)*4, stand=s.camera.matrix.clone(); body.getMatrixAt(0,stand);
              const from=s.camera.position.clone().set(image.data[at+3],image.data[at+7],image.data[at+11]).applyMatrix4(stand);
              const tall=high*(kind==='brute'?.38:.27); lens(from.y+tall*.24,tall,from.x,from.z);
            }
            if(grey) { for(let i=0;i<rig.count;i++) { zcolor.setXYZ(i,.5,.49,.47); rig.setY(i,0); rig.setZ(i,0); } zcolor.needsUpdate=rig.needsUpdate=true; }
            s.render(); put(col,row);
            if(grey) { zcolor.array.set(was[0]); rig.array.set(was[1]); zcolor.needsUpdate=rig.needsUpdate=true; }
          }
        }));
        s.camera.fov=wide; s.camera.updateProjectionMatrix();
        return sheet.toDataURL('image/jpeg',.92);
      },{names,zombies,grey,near,evolved,kinds:ENEMY_TYPES,joints});
      writeFileSync(resolve(out,[what,near&&'heads',grey&&'grey',evolved&&'evolved'].filter(Boolean).join('-')+'.jpg'),Buffer.from(data.split(',')[1],'base64'));
    }
    if(parts.has('maps')) for(const [i,map] of ['city','camp','farm','hospital','railyard'].entries()) {
      await capture(map, ({i,map,crew})=>{
        const g=window.gameScene,s=g.stage, snap=g.deps.interp.latest;
        g.reset(); g.map.show(map); s.setLook(map); s.follow(2400,2400,1); s.render();
        const ps=snap.ps.map((p,k)=>({...p,h:crew[(i*2+k)%10],x:2150+165*k,y:2450,aim:.98,ls:0,ev:false,inv:false}));
        g.circles.begin(0); g.drawPlayers(ps,snap,0,.016);g.circles.commit();
        const list=Array.from({length:12},(_,k)=>({id:11+k,kind:k%5,x:1900+170*(k%6),y:2100+145*(k%2),extra:100,flags:0}));
        for(let j=0;j<60;j++) g.horde.update(list,ps,[],ps[0],1/60);
      },{i,map,crew});
    }
  }
} finally {
  clearInterval(timer);
  for (const b of bots) b.close();
  await browser.close();
  app.close();
  console.log('Browser errors',errors.length,errors.slice(0,3));
  if(errors.length) process.exitCode=1;
}
