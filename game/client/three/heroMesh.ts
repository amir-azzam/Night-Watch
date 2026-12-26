import * as T from 'three';
import type { HeroId } from '../../shared/types';
import { outfit } from './gear';
import { makeRig, Tailor } from './characters/rig';
import { dress, patterns } from './characters/wardrobe';

const atlases = new Map<HeroId,T.Texture>();
function atlas(id:HeroId) {
  let map=atlases.get(id);
  if(!map) {
    map=new T.TextureLoader().load('models/'+id+'.webp');
    map.colorSpace=T.SRGBColorSpace;
    map.anisotropy=4;
    atlases.set(id,map);
  }
  return map;
}

export function costume(id:HeroId,evolved:boolean) {
  const t=new Tailor();
  dress(t,id);
  outfit(t,id,evolved);
  return t.finish();
}

export function heroMeshes(id:HeroId,mine:boolean,evolved:boolean) {
  const rig=makeRig(), group=new T.Group();
  const {height,width}=patterns[id];
  group.scale.set(width,1,1).multiplyScalar(height/18000);
  group.add(rig.pivot);
  const flash={value:0}, grey={value:0}, rim={value:mine?.145:.048};
  const body = new T.MeshLambertMaterial({vertexColors:true,map:atlas(id)});
  body.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{flash,grey,rim});
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 surface; varying vec3 finish; varying vec3 localP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nfinish=surface; localP=position;');
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float flash, grey, rim; varying vec3 finish; varying vec3 localP;')
      .replace('#include <map_fragment>', '')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 ink = texture2D(map,vMapUv).rgb;
        // The cloth swatch limits paper bleed at a sleeve's outer UV seam.
        vec3 printColor = min(ink, diffuseColor.rgb * 4.2 + .037);
        diffuseColor.rgb=mix(diffuseColor.rgb,mix(printColor,ink,step(.95,finish.x)),finish.x);
        float scuff = fract(sin(dot(floor(localP*1.8),vec3(3.83,37.9,7.43))) * 18421.3);
        diffuseColor.rgb *= .83+.34*scuff;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.3,.6,.1))*.55),grey);`)
      .replace('#include <opaque_fragment>',`
        vec3 eye = normalize(vViewPosition);
        float edge = pow(1.-saturate(dot(normal,eye)),3.);
        float glint = pow(saturate(dot(reflect(-eye,normal),normalize(vec3(-.38,.78,.52)))),16.);
        float wear = smoothstep(.72,1.,scuff)*finish.y;
        outgoingLight += diffuseColor.rgb*(.46+finish.z)+vec3(.006,.007,.009);
        outgoingLight += (.021+glint*.21)*wear;
        outgoingLight += vec3(.91,.96,1.) * (finish.y*glint*.82 + edge*rim*(1.-grey));
        outgoingLight += vec3(1.9,.062,.036)*edge*flash;
        #include <opaque_fragment>`);
  };
  body.customProgramCacheKey=()=> 'crew';
  const mesh=new T.SkinnedMesh(costume(id,evolved),body);
  mesh.bind(rig.skeleton,new T.Matrix4());
  mesh.frustumCulled=false;
  mesh.castShadow=true;
  mesh.renderOrder=2;
  group.add(mesh);
  // Blend against opaque scenery before the normal body writes its own depth.
  // Otherwise the far side of every sleeve would pass GreaterDepth as well.
  const veil=new T.MeshBasicMaterial({depthFunc:T.GreaterDepth,depthWrite:false,blending:T.CustomBlending,
    blendSrc:T.SrcAlphaFactor,blendDst:T.OneMinusSrcAlphaFactor,color:0xffedcf,toneMapped:false});
  veil.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>', 'gl_FragColor=vec4(outgoingLight,.255);');
  };
  const through=new T.SkinnedMesh(mesh.geometry,veil);
  through.bind(rig.skeleton,new T.Matrix4());
  through.frustumCulled=false;
  through.renderOrder=1;
  through.visible=mine;
  group.add(through);
  return {group,rig,flash,grey,body,mesh,through,
    evolve(ev:boolean) {
      mesh.geometry.dispose();
      mesh.geometry=through.geometry=costume(id,ev);
    },
    dispose(){
      mesh.geometry.dispose(); rig.skeleton.dispose(); body.dispose(); veil.dispose();
    },
  };
}
