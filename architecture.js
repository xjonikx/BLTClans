// BLTClans architecture. Local coordinates in metres (east, north, up).
// Batch faces by material. UV density is independent of each lot's dimensions.
import * as T from './vendor/three.js';
const {sin,cos,hypot,PI}=Math;
const period={stone:4.2,cut:3.1,timber:2.4,board:2.7,cloth:1.9,plaster:3.3,slate:2.6,tile:2.7,street:4.1,grass:8.3,rock:6};
function build({lots,camera,scene}){
 const north=scene.endsWith('sturgia'),south=scene.endsWith('empire');
 const grade=y=>camera?camera.base+camera.grade*y:Math.max(0,Math.min(6,(y-12)*.4));
 const batches=new Map(),paint=new T.Color();
 let seed=672,ox=0,oy=0,oz=0,angle=0;
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 function frame(x,y,z,a,fn){
   const old=[ox,oy,oz,angle];
   ox+=cos(angle)*x-sin(angle)*y;oy+=sin(angle)*x+cos(angle)*y;oz+=z;angle+=a;
   fn();[ox,oy,oz,angle]=old;
 }
 function face(mat,rgb,p,uv=null,light=1){
   if(!batches.has(mat))batches.set(mat,{pos:[],uv:[],col:[],indices:[]});
   const b=batches.get(mat),n=b.pos.length/3,scale=period[mat]||1;
   const c=cos(angle),s=sin(angle);
   paint.setHex(rgb).multiplyScalar(light);
   for(let i=0;i<p.length;i++){
     const [x,y,z]=p[i];
     b.pos.push(ox+c*x-s*y,oz+z,-oy-s*x-c*y);
     const [u,v]=uv?uv[i]:[x,y];
     b.uv.push(u/scale,v/scale);
     b.col.push(paint.r,paint.g,paint.b);
   }
   for(let i=2;i<p.length;i++)b.indices.push(n,n+i-1,n+i);
 }
 function box(mat,col,x,y,z,w,d,h,l=1){
   const u=x-w/2,v=y-d/2,r=u+w,t=v+d,q=z+h;
   const a=[u,v,z],b=[r,v,z],c=[r,t,z],e=[u,t,z],A=[u,v,q],B=[r,v,q],C=[r,t,q],E=[u,t,q];
   const uv=[[u,z],[r,z],[r,q],[u,q]],side=[[v,z],[t,z],[t,q],[v,q]];
   face(mat,col,[a,b,B,A],uv,l);face(mat,col,[b,c,C,B],side,l);
   face(mat,col,[c,e,E,C],uv,l);face(mat,col,[e,a,A,E],side,l);
   face(mat,col,[A,B,C,E],null,l);face(mat,col,[e,c,b,a],null,l*.66);
 }
 function drum(mat,col,x,y,z,r,h,top=r,n=12){
   const cap=[],w=2*PI*r/n;
   for(let i=0;i<n;i++){
     const point=(j,k,b)=>[x+k*cos(j*2*PI/n),y+k*sin(j*2*PI/n),z+b];
     const a=point(i,top,h);cap.push(a);
     face(mat,col,[point(i,r,0),point(i+1,r,0),point(i+1,top,h),a],[[w*i,z],[w*(i+1),z],[w*(i+1),z+h],[w*i,z+h]]);
   }
   face(mat,col,cap);
 }
 const stone=0xeff4ff,cut=0xd2d7de,oak=0xb4a394,iron=0x524d49;
 function merlons(w,d,h){
   for(let j=0;j<4;j++)frame(0,0,h,j*PI/2,()=>{
     const size=j%2?d:w,b=j%2?w:d,n=Math.max(2,Math.round(size/1.94));
     for(let i=0;i<n;i++)box('cut',cut,size*((i+.5)/n-.5),.36-b/2,0,size*.53/n,.69,1.08);
   });
 }
 function roof(w,d,z,h,hip=.12){
   const a=w/2+.24,b=d/2+.29,r=a*(1-hip),length=hypot(b,h);
   const mat=south?'tile':north?'board':'slate',tint=north?0xe0d5c1:south?0xf3ebde:0xffebcc;
   for(const k of [-1,1]){
     face(mat,tint,[[-k*a,k*b,z],[-k*r,0,z+h],[k*r,0,z+h],[k*a,k*b,z]],[[-a,0],[-r,length],[r,length],[a,0]],1.18);
     face(mat,tint,[[k*a,-k*b,z],[k*a,k*b,z],[k*r,0,z+h]],[[-b,0],[b,0],[0,hypot(a-r,h)]]);
     box('timber',oak,0,k*b,z-.17,2*a+.13,.16,.22);
   }
   box(mat,tint,0,0,z+h-.09,2*r+.26,.25,.19);
 }
 function door(){
   box('cut',cut,0,0,-.08,1.96,.29,2.65);
   box('board',0x584a40,0,-.15,-.02,1.63,.09,2.44);
   box('board',0xe8c39c,0,-.21,0,1.52,.08,2.38);
   for(const z of [.32,1.9])box('timber',iron,0,-.27,z,1.52,.04,.113);
   box('timber',0xf3d294,.48,-.31,1.02,.105,.1,.15);
   box('cut',0xf9ead9,0,-.03,2.51,2.12,.41,.17);
   box('stone',stone,0,-.12,-.17,2.05,.62,.22);
 }
 function windowAt(x,y,z){
   box('timber',0x53463c,x,y,z,.94,.13,1.32);
   box('timber',rand()<.096?0xedb460:0x403f42,x,y-.081,z+.079,.72,.066,1.09);
   box('timber',oak,x,y-.121,z,.073,.085,1.27);
   box('timber',oak,x,y-.121,z+.82,.88,.085,.081);
   box('cut',0xc2b6ab,x,y-.08,z-.045,1.11,.34,.12);
   if(rand()>.46)for(const k of [-1,1])box('board',0xc4b9a2,x+k*.675,y-.07,z+.019,.37,.09,1.23);
 }
 function house(w,d,h,entry){
   const tileH=Math.min(h-3.17,Math.max(1.6,Math.min(h*.36,d*.53)));
   const eave=h-tileH,floors=Math.max(1,Math.round(eave/3.05));
   const material=north?'board':south?'cut':'plaster',wallTone=rand()>.42?0xfff8ec:0xe6d7ce;
   const faceWidth=w*.88,faceDepth=d*.88;
   box('stone',stone,0,0,-1.05,faceWidth,faceDepth,4.1);
   box('cut',0x9c9084,0,0,-.85,faceWidth+.11,faceDepth+.11,1.5);
   box('timber',oak,0,0,2.87,w+.06,d+.06,.23);
   if(eave>3.1)box(material,wallTone,0,0,3.06,w*.954,d*.954,eave-3,1.43);
   for(let j=0;j<4;j++)frame(0,0,0,j*PI/2,()=>{
     const width=j%2?d:w,depth=j%2?w:d;
     const length=width*.95,count=Math.max(1,Math.floor(length/2.39)),step=length/count;
     const front=-depth*.48;
     const doorSide=entry?cos(angle-entry.angle)>.99:j===0;
     const offset=entry?(entry.x-ox)*cos(angle)+(entry.y-oy)*sin(angle):0;
     for(const side of [-1,1])box('cut',0xe8e5e0,side*(width*.44-.15),-depth*.44,-.38,.29,.15,3.31);
     for(let k=0;k<count;k++){
       const x=-length*.5+(k+.5)*step;
       if(!doorSide||Math.abs(x-offset)>1.85)windowAt(.87*x,-depth*.44,1.08);
       if(!south&&eave>3.1)box('timber',oak,x-step*.49,front,3.03,.15,.15,eave-3.02);
       for(let f=1;f<floors;f++)windowAt(x,front,eave*f/floors+.83);
     }
     for(let f=2;f<floors;f++)box('timber',oak,0,front,eave*f/floors,length,.18,.19);
     if(doorSide&&!entry)frame(0,-depth*.44,0,0,door);
   });
   box('timber',oak,0,0,eave-.15,w,d,.19);
   roof(w,d,eave,tileH,north?.035:south?.36:.1);
   if(w>6&&rand()>.28){
     box('stone',stone,w*.31,d*.12,eave,.64,.75,tileH+.5);
     box('cut',cut,w*.31,d*.12,h+.41,.8,.89,.23);
   }
 }
 function tower(w,d,h,cap){
   const r=(w+d)*.239;
   drum('stone',stone,0,0,-1.56,r,h+1.55,r*.98,24);
   drum('cut',0xb7afa2,0,0,-1.58,r*1.03,4.54,r,24);
   drum('cut',0xcfc4b0,0,0,h-.84,r,.59,r*1.04,24);
   for(let i=0;i<20;i++)frame(0,0,0,i*PI/10,()=>{
     box('stone',stone,0,r-.38,h-.27,r*.177,.78,1.28);
     if(i%4===0)box('timber',0x393435,0,r*.98,h-5,.38,.16,3.14);
   });
   if(cap)drum('board',0xe5c7aa,0,0,h,r*.91,Math.min(r*.75,7),r*.12,24);
 }
 function wall(w,d,h,base){
   box('stone',stone,0,0,base,w,d,h-base,1.38);
   if(base<3.05)box('cut',0xb7aaa0,0,0,base,w,d+.14,Math.min(h-base,3.05-base));
   box('cut',cut,0,0,h-.83,w,d+.21,.34);
   for(const s of [-1,1]){
     const count=Math.max(2,Math.round(w/1.72));
     for(let i=0;i<count;i++)box('cut',cut,w*((i+.5)/count-.5),s*(d/2-.23),h-.05,w*.56/count,.58,1.08);
   }
 }
 function gate(w,d,h,gap){
   const width=w/2-gap;
   for(const s of [-1,1])frame(s*(gap+width/2),0,0,0,()=>{
     box('cut',cut,0,0,-1.3,width,d,h+1.29);
     for(const k of [-1,1]){
       box('stone',stone,0,k*d/2,-1,width*.74,.59,h+.6);
       box('timber',0x3c3530,0,k*(d/2+.28),h-6,.41,.18,2.02);
     }
     merlons(width,d,h);
   });
   box('stone',stone,0,0,5,gap*2,d,h-6);
   for(let j=0;j<13;j++){
     const a=j*PI/13,b=(j+1)*PI/13;
     for(const k of [-1,1]){
       const p=(u,r)=>[cos(u)*r,k*(d/2+.04),3.7+sin(u)*r];
       face('cut',j%2?cut:stone,[p(a,gap),p(b,gap),p(b,gap+.47),p(a,gap+.47)],[[0,0],[1,0],[1,.54],[0,.54]]);
     }
   }
 }
 function barrel(x,y,z,r,h){
   drum('board',0xe2c198,x,y,z,r*.89,h*.5,r);
   drum('board',0xd3b69a,x,y,z+h*.5,r,h*.5,r*.89);
   for(const t of [.2,.78])drum('timber',iron,x,y,z+h*t,r*.98,.068);
 }
 function props(kind,s,heap){
   if(kind==='table'||kind==='cart'||kind==='wheelbarrow'){
     box('board',0xefcca1,0,0,.9*s,2.58*s,1.18*s,.17*s);
     for(const x of [-1,1])for(const y of [-1,1])box('timber',oak,x*s,y*.46*s,0,.13,.14,s);
     if(kind!=='table')for(const y of [-1,1])box('board',oak,0,y*.55*s,.99*s,s*2.53,.1,.46*s);
   }else if(kind==='torch'||kind==='banner'){
     drum('timber',oak,0,0,0,.073,2.9*s,.069,7);
     if(kind==='torch'){
       drum('timber',iron,0,0,2.49*s,.13,.38*s,.23,8);
       drum('cloth',0xffb35d,0,0,2.87*s,.134,.36*s,.016,7);
     }else box('cloth',0xa43821,.54,0,1.14,1.09,.06,1.67);
   }else if(kind==='wood'||kind==='planks'){
     for(let i=0;i<7;i++)box('board',i%2?oak:0xffe6d3,0,(i%2-.5)*.44,Math.floor(i/2)*.26,2*s,.4,.24);
   }else if(kind==='anvil'){
     drum('board',oak,0,0,0,.44,.67);
     box('timber',iron,0,0,.66,1.05,.49,.32);
   }else if(kind==='target'){
     box('timber',oak,0,0,0,.17,.19,1.61);
     box('board',0xe7d9bb,0,0,.77,1.14,.11,1.14);
     box('cloth',0x9d341c,0,0,1.13,.37,.14,.37);
   }else{
     const r=(kind==='barrel'?.42:.32)*s;
     barrel(0,0,0,r,r*2.8);
     if(heap){barrel(r*2,0,0,r,r*2.5);barrel(r,1.78*r,0,r,r*2.8)}
   }
 }

 const plane=(mat,col,x,y,w,d,dz)=>face(mat,col,[[x-w,y-d],[x+w,y-d],[x+w,y+d],[x-w,y+d]].map(([u,v])=>[u,v,grade(v)+dz]));
 if(camera)plane('grass',0xb7d698,0,0,540,540,-.22);
 else face('grass',0x448894,[[-500,-500,-2.85],[500,-500,-2.85],[500,500,-2.85],[-500,500,-2.85]]);
 for(const [kind,x,y,z,a,w,d,h,...extra] of lots){
   if(kind==='paving'){
     // Use the navmesh plane exactly, including both breaks of the harbour road.
     const r=d/2/Math.hypot(1,camera?.grade||((y>12&&y<27)?.4:0));
     const cy=y-.098*sin(camera?Math.atan(camera.grade):y>12&&y<27?Math.atan(.4):0);
     plane('street',0xeeeae1,x,cy,w*.5,r,-.008);
     if(!camera)box('stone',stone,x,y,grade(cy)-4.5,w,d,4.5-Math.abs(grade(cy)-grade(cy-r))-.05);
     continue;
   }
   const [q,v,s,t,floor]=extra;
   const entry=kind==='house'?{x:q,y:v,angle:Math.atan2(t-v,s-q)+PI/2}:null;
   if(entry)frame(q,v,floor,entry.angle,door);
   frame(x,y,z,a,()=>{
     switch(kind){
       case 'house':case 'inn':house(w,d,Math.max(4.8,h),entry);break;
       case 'wall':wall(w,d,h,q||-1.6);break;
       case 'keep':case 'square':{
         const fort=kind==='keep',cap=fort&&scene.endsWith('vlandia');
         if(cap){tower(w,d,h*.74,true);break}
         box('stone',stone,0,0,-1.7,w*.93,d*.93,h+1.68);
         merlons(w*.93,d*.93,h);
         if(fort){
           for(const i of [-1,1])for(const j of [-1,1])frame(i*w*.39,j*d*.39,0,0,()=>tower(7,7,h+2,north||!camera));
           frame(0,-d*.47,0,0,door);
           for(let m=0;m<4;m++)frame(0,0,0,m*PI/2,()=>{
             for(let k=-2;k<=2;k++)for(let level=5;level<h-2;level+=5)windowAt(k*2.35,-(m%2?w:d)*.466,level);
           });
         }
         break;
       }
       case 'tower':tower(w,d,h,q);break;
       case 'gate':gate(w,d,Math.max(h,9),q);break;
       case 'tent':
         for(const i of [-1,1])for(const j of [-1,1])box('timber',oak,i*w*.46,j*d*.46,-.32,.11,.11,3.5);
         for(const side of [-1,1])box('timber',oak,0,side*d*.46,2.95,w,.12,.17);
         const stripe=rand()>.5?0x955734:0x516968;
         for(let j=0;j<8;j++){
           const l=w*(j/8-.5),r=l+w/8;
           for(const sign of [-1,1]){
             const u=d*sign*.5,f=3.12;
             const cloth=j===1||j===6?stripe:0xf9cd94;
             face('cloth',cloth,[[l,0,4.35],[r,0,4.35],[r,u*.52,3.47],[l,u*.52,3.47]],null,1.35);
             face('cloth',cloth,[[l,u*.52,3.47],[r,u*.52,3.47],[r,u,f],[l,u,f]],null,1.25);
             box('cloth',cloth,(l+r)/2,u,f-.34,r-l,.04,.35,1.2);
           }
         }
         break;
       case 'stands':
         for(let i=0;i<8;i++)box(north?'board':'stone',stone,0,d*((i+.5)/8-.5),-1,w,d/8+.01,2.1+i*h*.076);
         if(q){
           for(const j of [-1,0,1])for(const k of [-1,1])box('timber',oak,j*w*.47,k*d*.41,0,.26,.23,h);
           roof(w,d,h,3,.04);
         }
         break;
       case 'well':
         drum('cut',cut,0,0,-.37,w*.46,1.35);
         drum('grass',0x426674,0,0,.98,w*.394,.03);
         drum('stone',stone,0,0,1,.41,1.85);
         drum('cut',cut,0,0,2.48,.61,.41,1.21);
         break;
       case 'monument':drum('cut',cut,0,0,-.67,w*.39,h+.67,w*.24,12);break;
       case 'rail':case 'fence':box('stone',stone,0,0,-.79,w,d,h+.79);break;
       case 'rock':drum('rock',stone,0,0,-1,w*.62,h+1,w*.31,7);break;
       case 'tree':{
         const size=(10+rand()*8)*w;
         drum('timber',oak,0,0,0,.32*w,size,.068,7);
         for(let j=0;j<10;j++)frame(0,0,size*(.41+j*.052),j*2.399,()=>{
           const r=size*(.13+rand()*.1)*(north?1-j*.064:1);
           const tint=[0xb2c783,0xdae09a,0x9fb870,0xc0c281][j%4];
           const x=rand()*r*.77;
           face('crown',tint,[[x-r,r*.46,-r*.64],[x+r,r*.46,-r*.64],[x+r,-r*.6,r*1.28],[x-r,-r*.6,r*1.28]],[[0,0],[1,0],[1,1],[0,1]]);
         });
         break;
       }
       case 'goods':for(let i=-1;i<=1;i++)drum('tile',0xe8a169,i*.53,0,.01,.23,.34,.28,7);break;
       default:props(kind,w,q);
     }
   });
 }
 return batches;
}

export async function landscape(data,world,gl,sun){
 const batches=build(data),loader=new T.TextureLoader();
 const uniforms={targetCity:{value:new T.Vector3()},sight:{value:new T.Vector3()},zoomCity:{value:18}};
 const detail=new Set(['cut','stone','slate','tile','plaster','street']);
 function leaves(){
   const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
   const ctx=canvas.getContext('2d');
   let seed=891;
   const r=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
   for(let i=0;i<320;i++){
     const a=r()*PI*2,d=Math.sqrt(r())*105,x=128+cos(a)*d,y=128+sin(a)*d;
     const value=68+Math.round(r()*44+(1-y/256)*70);
     for(let j=0;j<47;j++){
       ctx.fillStyle='rgb('+[value*.8,value,value*.51].join(',')+')';
       ctx.beginPath();ctx.ellipse(x+r()*31-15,y+r()*26-13,1.5+r()*2,1.4+r()*2,r()*PI,0,2*PI);ctx.fill();
     }
   }
   const t=new T.CanvasTexture(canvas);t.colorSpace=T.SRGBColorSpace;return t;
 }
 async function tile(name){
   if(name==='crown')return leaves();
   const image=await loader.loadAsync('./cities/'+name+'.webp');
   image.wrapS=image.wrapT=T.RepeatWrapping;
   image.anisotropy=Math.min(4,gl.capabilities.getMaxAnisotropy());
   if(!name.endsWith('-n'))image.colorSpace=T.SRGBColorSpace;
   return image;
 }
 await Promise.all([...batches].map(async([mat,b])=>{
   const geo=new T.BufferGeometry();
   geo.setAttribute('position',new T.Float32BufferAttribute(b.pos,3));
   geo.setAttribute('uv',new T.Float32BufferAttribute(b.uv,2));
   geo.setAttribute('color',new T.Float32BufferAttribute(b.col,3));
   geo.setIndex(b.indices);geo.computeVertexNormals();
   const [map,normalMap]=await Promise.all([tile(mat),detail.has(mat)?tile(mat+'-n'):null]);
   const surface=new T.MeshPhongMaterial({map,normalMap,vertexColors:true,side:T.DoubleSide,specular:0x10100e,shininess:8});
   surface.normalScale.set(.66,.66);
   if(mat==='crown'){surface.alphaTest=.5;surface.shadowSide=T.DoubleSide}
   // Same foreground reveal as the live view. Depth testing still masks distant actors.
   surface.onBeforeCompile=shader=>{
     Object.assign(shader.uniforms,uniforms);
     shader.vertexShader='varying vec3 cityPos;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ncityPos=position;');
     shader.fragmentShader='varying vec3 cityPos;uniform vec3 targetCity,sight;uniform float zoomCity;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>',`
       #include <clipping_planes_fragment>
       vec3 rel=cityPos-targetCity;
       float z=dot(sight,rel);
       if(zoomCity<55. && z>1.17 && rel.y>-.36){
         float radius=1.6+min(zoomCity*.18,4.2)*smoothstep(3.,10.,z);
         float fade=smoothstep(radius,radius*1.38,length(rel-sight*z));
         if(fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))))>=fade)discard;
       }`);
   };
   const mesh=new T.Mesh(geo,surface);
   mesh.castShadow=!['grass','street'].includes(mat);mesh.receiveShadow=true;world.add(mesh);
 }));
 gl.setClearColor(0xa6b6bd,1);
 sun.position.multiplyScalar(16);sun.intensity=2.76;
 world.add(new T.HemisphereLight(0xcbe5ff,0xa7c8e0,.65));
 gl.shadowMap.enabled=true;gl.shadowMap.type=T.PCFShadowMap;
 const size=Math.min(gl.capabilities.maxTextureSize,innerWidth<690?2048:4096);
 sun.shadow.mapSize.set(size,size);
 Object.assign(sun.shadow.camera,{left:-105,right:105,top:105,bottom:-105,near:1,far:420});
 sun.shadow.camera.updateProjectionMatrix();sun.shadow.normalBias=.044;sun.shadow.bias=-.00015;
 sun.castShadow=true;sun.shadow.autoUpdate=false;sun.shadow.needsUpdate=true;
 return (x,y,z,camera,span)=>{
   uniforms.targetCity.value.set(x,z,-y);
   uniforms.sight.value.copy(camera.position).sub(uniforms.targetCity.value).normalize();
   uniforms.zoomCity.value=span;
 };
}
