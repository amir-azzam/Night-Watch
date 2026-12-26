// Run after the production build. The only non-Node dependency is ImageMagick.
// node tools/blender/maps/capture.mjs <round> [--thumbs]
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';

const root = fileURLToPath(new URL('../../../',import.meta.url));
const require = createRequire(root+'game/package.json');
require('tsx/cjs');
const { chromium } = require('playwright-core');
const { startApp } = require('./server/app.ts');
const round = Number(process.argv[2]);
const thumbnails = process.argv.includes('--thumbs');
const shots = root+'docs/screens/v5/maps/round-'+round+'/';
const raw = mkdtempSync(tmpdir()+'/map-capture-');
mkdirSync(shots,{recursive:true});
const delay = ms=>new Promise(resolve=>setTimeout(resolve,ms));
const views = [
  ['city','concept',1950,2320,20,42,-.47],
  ['camp','concept',2440,445,23,40,-.22],
  ['farm','concept',759,3580,17,41,-.39],
  ['hospital','concept',2050,1230,24,41,.14],
  ['hospital','waste_yard',3510,3160,37,44,.33],
  ['railyard','concept',3740,1990,25,39,-.62],
  ['railyard','turntable',2100,3450,28,40,-.32],
];
const app = await startApp({port:Number(process.env.PORT)||3402,profilesPath:null});
const browser = await chromium.launch({executablePath:'/usr/bin/google-chrome',args:[
  '--enable-gpu','--use-angle=gl','--ignore-gpu-blocklist','--enable-unsafe-swiftshader',
]});
const errors = new Set();
const magick = (...args)=>execFileSync('magick',args);
try {
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  page.on('pageerror',e=>errors.add(e.message));
  page.on('console',m=>{if (m.type()==='error') errors.add(m.text());});
  await page.goto('http://localhost:'+app.port+'/?room=MAPS&debug=1');
  await page.getByPlaceholder('Your name').fill('Scout');
  await page.getByRole('button',{name:'Join room'}).click();
  await page.getByRole('heading',{name:'Pick a hero'}).waitFor();
  const room=app.rooms.get('MAPS');
  for(const m of room.members.values()) m.ready=true;
  room.handle(room.host,{t:'start'});
  await page.waitForFunction(()=>window.animReport?.().heroes.length>0);
  await delay(1300);
  await page.evaluate(()=>{
    const g=window.gameScene;
    g.stage.renderer.setAnimationLoop(null);
    for(const o of g.stage.scene.children) if(o!==g.map.root&&!o.isLight&&o.renderOrder!==500) o.visible=false;
  });
  for(const [map,view,x,y,d,pitch,yaw] of views){
    const name=map+(view==='concept'?'':'-'+view);
    await page.evaluate(async id=>{
      const g=window.gameScene;
      g.map.show(id);
      g.stage.setLook(id);
      await Promise.all(g.map.textures.values());
    },map);
    await delay(240);
    const shot=await page.evaluate(([x,y,d,pitch,yaw])=>{
      const {stage}=window.gameScene;
      stage.forget();
      stage.follow(x,y,.02);
      const a=pitch*Math.PI/180;
      stage.camera.position.set(x/100+d*Math.cos(a)*Math.sin(yaw),d*Math.sin(a),y/100+d*Math.cos(a)*Math.cos(yaw));
      stage.camera.lookAt(stage.target);
      stage.scene.fog.near=d+.8;
      stage.scene.fog.far=d+17;
      stage.render();
      return {data:stage.renderer.domElement.toDataURL(), calls:stage.renderer.info.render.calls,tris:stage.renderer.info.render.triangles};
    },[x,y,d,pitch,yaw]);
    console.log(name,shot.calls,shot.tris);
    const file=raw+'/'+name+'.png';
    writeFileSync(file,Buffer.from(shot.data.split(',')[1],'base64'));
    magick(root+'characters/maps/'+map+'/'+view+'.png',file,'-resize','960x540','+append','-quality','89',shots+name+'.jpg');
    if(thumbnails&&view==='concept') magick(file,'-resize','480x270',root+'game/public/art/maps/'+map+'.png');
  }
} finally {
  await browser.close();
  app.close();
  rmSync(raw,{recursive:true,force:true});
  for(const e of errors) console.error(e);
  if(errors.size) process.exitCode=1;
}
