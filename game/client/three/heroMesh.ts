import * as T from 'three';
import type { HeroId } from '../../shared/types';
import { outfit } from './gear';
import { hullOf, makeRig, Tailor } from './characters/rig';
import { dress, patterns, type Dressed } from './characters/wardrobe';

const atlases = new Map<HeroId,T.Texture>();
function atlas(id:HeroId) {
  let map=atlases.get(id);
  if(!map) {
    map=new T.TextureLoader().load('models/'+id+'.webp');
    map.colorSpace=T.SRGBColorSpace;
    map.anisotropy=8;
    atlases.set(id,map);
  }
  return map;
}

export function costume(id:HeroId,evolved:boolean,look:Dressed={}) {
  const t=new Tailor();
  dress(t,id,look);
  outfit(t,id,evolved,look);
  return t.finish();
}

/** Run something while the page has nothing better to do. Returns a way to call it off. */
function whenIdle(work:()=>void) {
  if (typeof requestIdleCallback==='function') {
    const id=requestIdleCallback(work);
    return ()=>cancelIdleCallback(id);
  }
  const id=setTimeout(work,1500);
  return ()=>clearTimeout(id);
}

export function heroMeshes(id:HeroId,mine:boolean,evolved:boolean) {
  const rig=makeRig(), group=new T.Group();
  // Every width and depth is modelled, so a turned arm or head is never squeezed.
  group.scale.setScalar(patterns[id].height/18000);
  group.add(rig.pivot);
  const flash={value:0}, grey={value:0}, rim={value:mine?.14:.035}, open={value:mine?0:1};
  const body = new T.MeshLambertMaterial({vertexColors:true,map:atlas(id)});
  body.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{flash,grey,rim,open});
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 surface; attribute float shade; varying vec4 finish; varying float open3; varying vec3 localP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nfinish=surface; open3=shade; localP=position;');
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float flash, grey, rim, open; varying vec4 finish; varying float open3; varying vec3 localP;
        float speck(vec3 p) { return fract(sin(dot(p,vec3(12.99,78.23,37.72)))*43758.55); }
        float cloud(vec3 p) {
          vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
          return mix(mix(mix(speck(i),speck(i+vec3(1,0,0)),f.x),mix(speck(i+vec3(0,1,0)),speck(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(speck(i+vec3(0,0,1)),speck(i+vec3(1,0,1)),f.x),mix(speck(i+vec3(0,1,1)),speck(i+vec3(1,1,1)),f.x),f.y),f.z);
        }`)
      .replace('#include <map_fragment>', '')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 ink = texture2D(map,vMapUv).rgb;
        // Broad stains and fine grain. The drawings bring their own, so they get little of it.
        float stain = cloud(localP*.19)*.6+cloud(localP*.53)*.4;
        float grain = cloud(localP*vec3(1.9,1.1,1.9));
        vec3 dyed = diffuseColor.rgb*(.62+.5*stain+.2*grain);
        dyed = mix(dyed,vec3(.12,.066,.036),smoothstep(.62,.86,stain)*.3*finish.y);
        // Lift dark cloth so it does not sink into dark streets, while keeping pale skin and bright yellows rich and unbleached.
        float dyedLuma = dot(diffuseColor.rgb, vec3(.299, .587, .114));
        float inkLuma = dot(ink, vec3(.299, .587, .114));
        float liftMix = 1. - smoothstep(.14, .45, inkLuma);
        vec3 lifted = mix(ink, pow(max(ink, vec3(1e-4)), vec3(.8)) * 1.06, liftMix);
        float highDamp = mix(1., .84, smoothstep(.34, .65, inkLuma));
        float dyedBoost = mix(1.25, .86, smoothstep(.2, .52, dyedLuma));
        float isSkin = 1.-step(.5,abs(finish.w-1.)), isEye = step(1.5,finish.w);
        vec3 flesh = diffuseColor.rgb;
        diffuseColor.rgb = mix(dyed*dyedBoost, lifted*highDamp*(.92+.16*stain), finish.x);
        // Skin and eyes keep the painted colour. Only pores and warmth vary it.
        vec3 bareSkin = mix(flesh, ink, finish.x);
        float deepSkin = 1.-smoothstep(.02,.24,dot(bareSkin, vec3(.299,.587,.114)));
        bareSkin = mix(bareSkin, pow(max(bareSkin,vec3(1e-4)),vec3(.88))*1.03, deepSkin*.8)*(.94+.1*grain);
        diffuseColor.rgb = mix(diffuseColor.rgb, bareSkin, isSkin);
        diffuseColor.rgb = mix(diffuseColor.rgb, flesh, isEye);
        // Folds, sockets and the underside of the jaw see less of the sky.
        // At the rim of a triangle the value can run past its corners, so keep it in range.
        vec3 clear3 = vec3(clamp(open3,.02,1.));
        diffuseColor.rgb *= mix(clear3, pow(clear3,vec3(.75,1.08,1.18)), isSkin);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.3,.6,.1))*.55),grey);`)
      // Folds, straps and rivets stand out where the drawing is light and sink where it is inked.
      .replace('#include <normal_fragment_maps>', `
        vec2 du=dFdx(vMapUv), dv=dFdy(vMapUv);
        const vec3 luma=vec3(.35,.5,.15);
        float relief=dot(sqrt(texture2D(map,vMapUv).rgb),luma);
        vec2 slope=vec2(dot(sqrt(texture2D(map,vMapUv+du).rgb),luma),dot(sqrt(texture2D(map,vMapUv+dv).rgb),luma))-relief;
        vec3 px=dFdx(-vViewPosition), py=dFdy(-vViewPosition);
        vec3 r1=cross(py,normal), r2=cross(normal,px);
        float det=dot(px,r1);
        vec3 tilt=sign(det)*(slope.x*r1+slope.y*r2)*.011*finish.x*(1.-step(.5,finish.w));
        normal=normalize(abs(det)*normal-tilt);`)
      .replace('#include <opaque_fragment>',`
        vec3 eye = normalize(vViewPosition);
        float edge = pow(1.-saturate(dot(normal,eye)),4.);
        vec3 bounce = reflect(-eye,normal);
        float glint = pow(saturate(dot(bounce,normalize(vec3(-.38,.78,.52)))),18.);
        // Metal and wet leather mirror a pale sky and a dark street.
        float sky = smoothstep(-.15,.75,bounce.y);
        float polish = finish.y*(.55+.7*grain);
        float softSkin = 1.-step(.5,abs(finish.w-1.));
        // Light that has passed through the skin comes back red where it turns away.
        outgoingLight += softSkin*diffuseColor.rgb*vec3(.34,.13,.08)*pow(1.-saturate(dot(normal,eye)),1.6);
        outgoingLight = mix(outgoingLight,outgoingLight*(.45+1.25*sky),polish*.7);
        outgoingLight += diffuseColor.rgb*(.2+finish.z*1.3);
        outgoingLight += vec3(.91,.96,1.) * (polish*glint*.7 + edge*rim*(1.-grey));
        outgoingLight += vec3(1.9,.062,.036)*edge*flash;
        #include <opaque_fragment>
        #ifdef OPAQUE
          gl_FragColor.a = open;
        #endif`);
  };
  body.customProgramCacheKey=()=> 'crew';
  const tailor=(ev:boolean)=>{ const geometry=costume(id,ev); return {geometry,hull:hullOf(geometry)}; };
  const worn=tailor(evolved), mesh=new T.SkinnedMesh(worn.geometry,body);
  rig.hull=worn.hull;
  // A costume takes a tenth of a second to make. The evolved one is made ahead, so no fight stops for it.
  let spare:ReturnType<typeof tailor>|null=null;
  const callOff=evolved ? ()=>{} : whenIdle(()=>{ spare=tailor(true); });
  mesh.bind(rig.skeleton,new T.Matrix4());
  mesh.frustumCulled=false;
  mesh.castShadow=true;
  mesh.renderOrder=2;
  // Small parts add nothing to a shadow or to a figure seen through a crowd.
  const bulk=()=>{ mesh.geometry.setDrawRange(0,mesh.geometry.userData.bulk); };
  const all=()=>{ mesh.geometry.setDrawRange(0,Infinity); };
  mesh.onBeforeShadow=bulk;
  mesh.onAfterShadow=all;
  group.add(mesh);
  // Your own hero shows through whoever stands in front. The alpha of the picture is not used for
  // anything else, so it marks what is still open: the hero writes 0 there and everything else 1.
  // First push the depth back to the hero where something hides it and set how strongly it shows,
  // then draw the hero again, scaled by that mark. It writes depth, so an arm behind the body does
  // not show through the body. Last, make the picture opaque again for the page.
  const alphaOnly={blending:T.CustomBlending,blendSrc:T.ZeroFactor,blendDst:T.OneFactor,transparent:true} as const;
  const clear=new T.MeshBasicMaterial({...alphaOnly,depthFunc:T.GreaterDepth,opacity:.9,
    blendSrcAlpha:T.OneFactor,blendDstAlpha:T.OneFactor,blendEquationAlpha:T.MinEquation});
  const ghost=body.clone();
  ghost.transparent=true;
  ghost.blending=T.CustomBlending;
  ghost.blendSrc=T.DstAlphaFactor; ghost.blendDst=T.OneMinusDstAlphaFactor;
  ghost.blendSrcAlpha=T.ZeroFactor; ghost.blendDstAlpha=T.OneFactor;
  ghost.onBeforeCompile=(shader,renderer)=>{
    body.onBeforeCompile(shader,renderer);
    shader.fragmentShader=shader.fragmentShader.replace('outgoingLight += vec3(1.9',`
        outgoingLight = outgoingLight*1.25+vec3(.012,.02,.034)+vec3(.3,.62,1.)*pow(1.-saturate(dot(normal,eye)),2.2)*.85;
        outgoingLight += vec3(1.9`);
  };
  ghost.customProgramCacheKey=()=>'crew-seen-through';
  // Ground decals lie over the edge of a sole. That does not count as hidden, so leave out the
  // lowest few centimetres.
  for(const layer of [clear,ghost]) {
    const patch=layer.onBeforeCompile;
    layer.onBeforeCompile=(shader,renderer)=>{
      patch.call(layer,shader,renderer);
      shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying float standing;')
        .replace('#include <project_vertex>','#include <project_vertex>\nstanding=(modelMatrix*vec4(transformed,1.)).y;');
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying float standing;')
        .replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\nif(standing<.09) discard;');
    };
  }
  const through=new T.Group();
  for(const [i,material] of [clear,ghost].entries()) {
    const layer=new T.SkinnedMesh(mesh.geometry,material);
    layer.bind(rig.skeleton,new T.Matrix4());
    layer.frustumCulled=false;
    layer.renderOrder=2+i;
    layer.onBeforeRender=bulk;
    layer.onAfterRender=all;
    through.add(layer);
  }
  const seal=new T.Mesh(new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(new Float32Array([-1,-1,0,3,-1,0,-1,3,0]),3)),
    new T.ShaderMaterial({...alphaOnly,blendSrcAlpha:T.OneFactor,blendDstAlpha:T.ZeroFactor,depthTest:false,depthWrite:false,
      vertexShader:'void main(){gl_Position=vec4(position,1.);}',fragmentShader:'void main(){gl_FragColor=vec4(1.);}'}));
  seal.frustumCulled=false;
  seal.renderOrder=1000;
  through.visible=mine;
  if(mine) group.add(through,seal);
  return {group,rig,flash,grey,body,mesh,through,
    evolve(ev:boolean) {
      callOff();
      mesh.geometry.dispose();
      const next=ev&&spare ? spare : tailor(ev);
      spare=null;
      mesh.geometry=next.geometry;
      for(const layer of through.children) (layer as T.SkinnedMesh).geometry=mesh.geometry;
      rig.hull=next.hull;
    },
    dispose(){
      callOff();
      mesh.geometry.dispose(); rig.skeleton.dispose(); body.dispose(); clear.dispose(); ghost.dispose();
      seal.geometry.dispose(); seal.material.dispose();
    },
  };
}
