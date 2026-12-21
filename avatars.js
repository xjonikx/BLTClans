// Rig, skinning, outfit assembly and skin palette adapted from BLTHouse house3d/viewer.js.
import * as T from './vendor/three.js';
import {GLTFLoader} from './vendor/loader.js';
const loader=new GLTFLoader();
let skin;
let gradients;
function gradient(key,t){
 const list=skin[key+'_color_gradient_points'];
 const x=T.MathUtils.clamp(t,0,1)*(list.length-1);
 const at=i=>new T.Color(...list[i].point.split(',').map(Number));
 return at(Math.floor(x)).lerp(at(Math.ceil(x)),x%1);
}
function mapFrom(value,srgb){
 const tex=new T.TextureLoader().load('data:image/webp;base64,'+value);
 tex.flipY=false;if(srgb)tex.colorSpace=T.SRGBColorSpace;
 return tex;
}
function layer(n,look,item){
 const mat=n.material,extra=n.geometry.userData;
 if(!extra.markColor&&!extra.dyeMask)return;
 if(!mat.userData.layers){
  const u={a:{value:new T.Color()},b:{value:new T.Color()},ink:{value:new T.Color()},paint:{value:0}};
  if(extra.markColor)u.layer={value:mapFrom(extra.markColor,true)};
  if(extra.markNormal)u.relief={value:mapFrom(extra.markNormal,false)};
  if(extra.dyeMask)u.maskDye={value:mapFrom(extra.dyeMask,false)};
  mat.userData.layers=u;
  mat.customProgramCacheKey=()=>Object.keys(u).join('_');
  mat.onBeforeCompile=shader=>{
   Object.assign(shader.uniforms,u);
   shader.fragmentShader='uniform vec3 a,b,ink; uniform float paint; uniform sampler2D layer,relief,maskDye;\n'+shader.fragmentShader
    .replace('#include <map_fragment>',`#include <map_fragment>
    ${u.layer?'vec4 m=texture2D(layer,vMapUv); diffuseColor.rgb=mix(diffuseColor.rgb,m.rgb*ink,m.a);':''}
    ${u.maskDye?'vec2 dyes=texture2D(maskDye,vMapUv).rg*paint;diffuseColor.rgb*=mix(mix(vec3(1.),a,dyes.r),b,dyes.g);':''}`)
    .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
    ${u.relief?'#ifdef USE_NORMALMAP_TANGENTSPACE\nvec2 slope=texture2D(relief,vMapUv).rg-vec2(.5);normal=normalize(normal+tbn*vec3(slope.x,-slope.y,0.));\n#endif':''}`);
  };
  mat.needsUpdate=true;
 }
 const u=mat.userData.layers;
 u.a.value.setHex(look.colors[0]&0xffffff);u.b.value.setHex(look.colors[1]&0xffffff);
 u.paint.value=item?.useTeamColor?1:0;
 if(extra.markColor)u.ink.value.copy(look.tags.includes('scar')?new T.Color(1,1,1):gradient('tattoo',look.face.CurrentFaceTattooColorOffset1));
}
function eyeMaterial(n,look){
 const mat=n.material;
 if(!mat.userData.iris){
  const a=n.geometry.attributes.position;
  const side=new Float32Array(a.count);
  for(let i=0;i<a.count;i++)side[i]=a.getX(i)>0?1:-1;
  n.geometry.setAttribute('eyeSide',new T.BufferAttribute(side,1));
  mat.userData.iris={iris:{value:new T.Color()},blind:{value:0}};
  mat.roughness=.29;mat.metalness=0;
  mat.onBeforeCompile=shader=>{
   Object.assign(shader.uniforms,mat.userData.iris);
   shader.vertexShader='attribute float eyeSide;varying float side;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nside=eyeSide;');
   shader.fragmentShader='uniform vec3 iris; uniform float blind; varying float side;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
   #include <map_fragment>
   float irisMask=smoothstep(.04,.96,texture2D(map,vMapUv).a);
   diffuseColor.rgb*=mix(vec3(1.),iris*2.0,irisMask);
   if(side*blind>.5)diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.39,.36,.30),irisMask*.93);
   `);
  };
  mat.needsUpdate=true;
 }
 mat.userData.iris.iris.value.copy(gradient('eye',look.face.CurrentEyeColorOffset));
 mat.userData.iris.blind.value=look.tags.includes('blindrighteye')?1:look.tags.includes('blindlefteye')?-1:0;
}
const originals=new WeakMap();
function original(n){
 if(!originals.has(n)){
  const rest=n.geometry.userData.rest;
  originals.set(n,rest?new Float32Array(Uint8Array.from(atob(rest),x=>x.charCodeAt(0)).buffer):n.geometry.attributes.position.array.slice());
 }
 return originals.get(n);
}
// Transfer the facial surface displacement to attached brows, hair and beard.
function fit(n,head,flip){
 if(n.userData.fitted===head.uuid+flip)return;
 n.userData.fitted=head.uuid+flip;
 const p=n.geometry.attributes.position,source=original(n),base=original(head),target=head.geometry.attributes.position.array;
 for(let k=0;k<source.length;k+=3){
  let x=source[k]*(flip?-1:1),y=source[k+1],z=source[k+2],best=Infinity,idx=0;
  for(let j=0;j<base.length;j+=3){
   const d=(base[j]-x)**2+(base[j+1]-y)**2+(base[j+2]-z)**2;
   if(d<best){best=d;idx=j}
  }
  p.setXYZ(k/3,x+target[idx]-base[idx],y+target[idx+1]-base[idx+1],z+target[idx+2]-base[idx+2]);
 }
 p.needsUpdate=true;
}
function shapeClothing(n,face){
 const w=face.CurrentWeight-.5, b=face.CurrentBuild-.5;
 if(!Number.isFinite(w+b)||n.userData.shape===w+'_'+b)return;
 const pos=n.geometry.attributes.position,rest=original(n);
 const smooth=T.MathUtils.smoothstep;
 for(let i=0;i<pos.count;i++){
  const x=rest[i*3],y=rest[i*3+1],z=rest[i*3+2],width=Math.abs(x);
  const waist=smooth(z,.6,.96)*(1-smooth(z,1.05,1.44));
  const chest=smooth(z,1,1.34)*(1-smooth(z,1.4,1.56));
  const leg=smooth(z,.12,.58)*(1-smooth(z,.65,.95));
  const trunk=1-smooth(width,.24,.42);
  const muscle=chest*b, fat=waist*w;
  const lateral=trunk*(.25*fat+.12*chest*w+.22*muscle+.10*leg*(w+b));
  const depth=trunk*(.36*fat+.18*chest*w+.24*muscle+.14*leg*(w+b))+
    (1-trunk)*(1-smooth(width,.46,.70))*(.12*w+.19*b);
  pos.setXYZ(i,x*(1+lateral),y*(1+depth)+trunk*.025*fat,z);
 }
 pos.needsUpdate=true;n.geometry.computeBoundingSphere();n.userData.shape=w+'_'+b;
}
function assemble(loaded,msg,mode){
  const look=msg.looks[mode],face=look.face;
  skin=gradients[msg.gender];
  const hero=loaded.find(([k])=>k==='face')[1];
  let rig,head;
  hero.scene.traverse(n=>{
   if(!n.isSkinnedMesh||!n.geometry.userData.sculpted)return;
   rig=n.skeleton;if(!n.userData.smooth){n.geometry.computeVertexNormals();n.userData.smooth=true}
   if(n.geometry.userData.rest)head=n;
   if(face&&n.material.name==='eye_mat')eyeMaterial(n,look);
   if(face&&n===head)n.material.color.copy(gradient('skin',face.CurrentSkinColorOffset));
  });
  if(!rig||!head)throw Error('Деформации головы не загружены');
  const group=new T.Group();
  for(const [k,g] of loaded){
   const node=g.scene.children.find(n=>n.userData.slot);
   node.traverse(n=>{
    if(!n.isSkinnedMesh)return;
    layer(n,look,msg.state[mode][k]);
    if(['body','legs','gloves','cape','hands'].includes(k))shapeClothing(n,face);
    if(k!=='face')n.bind(rig,new T.Matrix4());
    if(['hair','beard','brows'].includes(k)){
     n.material.alphaTest=.28;n.material.metalness=0;n.material.roughness=.78;n.material.alphaToCoverage=true;
     if(face){fit(n,head,k==='hair'&&face.IsHairFlipped);n.material.color.copy(gradient('hair',face.CurrentHairColorOffset))}
    }
    if(face&&k==='hands')n.material.color.copy(gradient('skin',face.CurrentSkinColorOffset));
   });
   group.add(g.scene);
  }

  group.scale.setScalar(face?.scale||1);
  return {group,hero,rig};
}

// The game supplies absolute bone frames in skeleton space. Interpolate each rotation
// on the shortest arc, then derive local matrices in the hierarchy of the actual skin.
export function rigPlayer(rig){
 const bones=rig.bones;
 const joints=bones.map(b=>({b,parent:bones.indexOf(b.parent),p:new T.Vector3(),q:new T.Quaternion(),target:new T.Vector3(),end:new T.Quaternion(),mat:new T.Matrix4()}));
 const side=new T.Vector3(),forward=new T.Vector3(),up=new T.Vector3(),basis=new T.Matrix4(),unit=new T.Vector3(1,1,1);
 let ready=false;
 return {
  update(raw){
   if(!raw||raw.length!==672||joints.length!==28)return;
   const packet=new Int16Array(Uint8Array.from(atob(raw),c=>c.charCodeAt(0)).buffer);
   for(let i=0;i<28;i++){
     const v=joints[i],k=i*9;
     v.target.fromArray(packet,k).multiplyScalar(.001);
     side.fromArray(packet,k+3).normalize();forward.fromArray(packet,k+6).normalize();
     up.crossVectors(side,forward).normalize();forward.crossVectors(up,side).normalize();
     v.end.setFromRotationMatrix(basis.makeBasis(side,forward,up)).normalize();
     if(!ready){v.q.copy(v.end);v.p.copy(v.target);v.b.matrixAutoUpdate=false}
   }
   ready=true;
  },
  tick(dt){
   if(!ready)return false;
   const alpha=1-Math.exp(-dt*24);
   for(const v of joints){
     v.p.lerp(v.target,alpha);v.q.slerp(v.end,alpha);
     v.mat.compose(v.p,v.q,unit);
   }
   for(const v of joints){
     if(v.parent<0)v.b.matrix.copy(v.mat);
     else v.b.matrix.copy(joints[v.parent].mat).invert().multiply(v.mat);
     v.b.matrixWorldNeedsUpdate=true;
   }
   return true;
  }
 };
}
const motionFiles={clap:'applauder',dance:'tavern_dance_norse',surprise:'convo_greeting_surprise',taunt:'taunts_5',
  crouch:'crouch_idle',cheer:'cheering',walk:'walk_forward_unarmed',greet:'greetings_front_villager'};
const motions=new Map();
async function motion(key){
 if(!Object.hasOwn(motionFiles,key))throw Error('Неизвестный жест');
 if(!motions.has(key)){
   const url='../BLTHouse/house3d/room/motion-anim_'+motionFiles[key]+'.glb';
   motions.set(key,loader.loadAsync(url).then(model=>model.animations[0]).catch(e=>{motions.delete(key);throw e}));
 }
 return motions.get(key);
}
export async function makeActor(manifest,read,palette){
 const {msg,assets}=manifest;
 const loaded=await Promise.all(Object.entries(msg.parts.civilian).map(async([k,id])=>{
   const packed=await read('models/'+assets['lite+'+id]);
   const raw=await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
   return [k,await loader.parseAsync(raw,'')];
 }));
 gradients=palette;
 const {group,hero,rig}=assemble(loaded,msg,'civilian');
 const root=new T.Group();root.add(group);
 const live=rigPlayer(rig);
 const mix=new T.AnimationMixer(hero.scene);
 const clip=hero.animations.find(c=>c.name.includes('idle'))||hero.animations[0];
 let playing=clip&&mix.clipAction(clip).play(),current='idle',closed=false;
 async function pose(key){
   if(key===current||closed)return;
   current=key;
   let next;
   try{next=key==='idle'?clip:await motion(key)}
   catch(e){if(current===key){current='';await pose('idle');throw e}return}
   if(closed||current!==key||!next)return;
   playing?.fadeOut(.16);
   playing=mix.clipAction(next).reset().fadeIn(.16).play();
 }
 group.traverse(o=>{if(o.isMesh){o.castShadow=true;o.frustumCulled=false}});
 return {root,update:live.update,pose,dispose(){closed=true;mix.stopAllAction()},tick(dt){
   if(live.tick(dt))return;
   if(clip&&playing?.getClip()===clip&&clip.duration>1.3){
     const edge=Math.min(.65,clip.duration*.21);
     if(playing.time<edge||playing.time+dt>=clip.duration-edge)playing.time=edge;
   }
   mix.update(dt);
 }};
}
