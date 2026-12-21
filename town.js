import * as T from './vendor/three.js';
import {makeActor} from './avatars.js?v=9';
const $=id=>document.getElementById(id);
let timeout;
function hint(text,ms=2000){
 clearTimeout(timeout);$('status').hidden=false;$('status').textContent=text;
 if(ms)timeout=setTimeout(()=>$('status').hidden=true,ms);
}
const stage=$('stage'),ground=$('ground'),ctx=ground.getContext('2d',{alpha:false});
const key=(x,y)=>(y+256)*512+x+256;
const idx=p=>key(Math.floor(p.x*2),Math.floor(p.y*2));
// Same projected size as the mission view in Module/model-view.js.
// One unit of site.span occupies 'size' pixels in both views.
function overviewSpan(scene,site,width,height,tilt){
 const fit=Math.min(width*1.02,height*(1.02+.18*Math.cos(tilt)))*(scene==='blt_clans_vlandia'?1.12:1);
 const size=Math.min(width*(scene==='blt_clans_sturgia' ? .89 : 1),fit);
 return Math.min(site.maxSpan||395,site.span*height/size);
}
export async function load(connection){
 const data=await connection.json('scene');
 const {palette,cells:source,revision,points,title,scene,camera:site}=data;
 document.querySelector('h1').textContent=title||'Янтарный Брод';
 document.title=document.querySelector('h1').textContent+' · BLTClans';
 document.body.dataset.scene=scene||'blt_clans_amberford';
 const cells=new Map(source.map(c=>[key(c[0],c[1]),c]));
 document.body.dataset.revision=revision;document.body.dataset.faces=cells.size;
 function height(p){
   const f=cells.get(idx(p));
   return f?f[2]+(f[3]-f[2])*(2*p.y-f[1]):undefined;
 }
 const world=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,600);
 const gl=new T.WebGLRenderer({canvas:stage,alpha:true,antialias:true});
 const sun=new T.DirectionalLight(0xffe6c6,2.1);
 sun.position.set(-5.7,9.8,5.6);world.add(new T.HemisphereLight(0xfaf4ef,0xbca48e,1.66),sun);
 const local=connection.local;
 let city=null;
 if(local||!connection.original){
   try{
     const style=scene?.replace(/^blt_clans_/,'');
     if(!['vlandia','amberford','sturgia','empire'].includes(style))throw Error('Неизвестный город');
     const pack=local?data:await (await fetch('./cities/'+style+'.json',{signal:AbortSignal.timeout(8500)})).json();
     if(pack.scene!==scene||pack.revision!==revision)throw Error('Планировка города изменилась');
     const buildings=new T.Group();
     city=await (await import('./architecture.js')).landscape(pack,buildings,gl,sun);
     world.add(buildings);world.fog=new T.Fog(0xb9c7ce,310,433);
   }catch(e){if(local)throw e}
 }
 document.body.dataset.render=city?'webgl':'mission';
 function ring(radius,color){
   const o=new T.Mesh(new T.RingGeometry(radius-.028,radius,60),new T.MeshBasicMaterial({color,transparent:true,opacity:.88}));
   o.rotation.x=-Math.PI*.5;world.add(o);return o;
 }
 const halo=ring(.45,0xffdb87),mark=ring(.3,0xffe9ba),streamer=ring(.59,0x83dcff);
 const shadow=new T.Mesh(new T.CircleGeometry(.39,36),new T.MeshBasicMaterial({color:0x191510,transparent:true,opacity:.36}));
 shadow.rotation.x=-Math.PI/2;shadow.scale.y=.68;world.add(shadow);
 let host=null,watching=false;
 mark.visible=streamer.visible=false;
 const me={x:points.plaza[0],y:points.plaza[1],z:0,yaw:Math.PI};
 const entrance=site?site.facing-Math.PI/2:.252;
 let gesture='',azimuth=entrance,elevation=.75,span=18,overview=false;
 let display=null,waiting=null,last='',idleAt=0,dirty=true;
 let main=null,selected=-1,live=null,controller=false,leader=null;
 const people=new Map();
 function release(a){
   if(!a)return;
   a.dispose?.();
   world.remove(a.root);
   a.root.traverse(n=>{
     if(!n.isMesh)return;
     n.geometry.dispose();n.skeleton?.dispose();
     for(const m of [n.material].flat()){for(const t of Object.values(m))if(t?.isTexture)t.dispose();m.dispose()}
   });
 }
 function input(action,cell){
   if(live&&controller)connection.send({action,cell,session:live});
 }
 async function appearance(id,a){
   a.loading=true;
   try{
     const model=await makeActor(await connection.json('actor/'+id),connection.read,palette);
     if(people.get(id)!==a){release(model);return}
     a.model=model;model.update(a.bones);world.add(model.root);
     model.root.traverse(n=>{if(n.isMesh){n.castShadow=false;n.receiveShadow=!!city}});
     model.root.position.copy(a.p);
     if(id==='host')document.body.dataset.host='ready';
   }catch(e){hint('Не удалось загрузить героя. Повторяю…');a.retry=performance.now()+3500}
   finally{a.loading=false}
 }
 function remove(id,a){release(a.model);people.delete(id)}
 function receive(packet){
   if(packet.error){hint(packet.error);return}
   const {session:sceneId,mine,guests}=packet;
   const reset=sceneId!==live||mine!==selected;
   if(sceneId!==live){
     
     for(const [id,a] of people)remove(id,a);
     document.body.dataset.host='offline';
     watching=false;
   }
   live=sceneId;selected=mine;controller=!!live&&mine>=0;
   host=packet.host;
   $('watch').hidden=!host;
   $('emotion').disabled=$('stop').disabled=!!live&&!controller;
   $('state').textContent=local&&!connection.inMission?packet.label:packet.paused?'Игра на паузе':live?(controller?'В городе · '+(guests.length+1):'Наблюдение · '+(guests.length+1)):'Резиденция клана';
   if(reset){gesture='';mark.visible=false;watching=!!host&&!controller}
   const present=new Set();
   main=null;leader=null;
   for(const row of (host?[{slot:'host',pos:host,pose:'',bones:packet.bones},...guests]:local?guests:[])){
     const id=row.slot;present.add(id);
     const [x,y,z,yaw]=row.pos;
     let a=people.get(id);
     if(!a){a={p:new T.Vector3(x,z,-y),retry:0};people.set(id,a)}
     a.goal=new T.Vector3(x,z+.03,-y);
     a.yaw=yaw;a.pose=row.pose;a.bones=row.bones;a.motion=row.result==='walk'?'walk':row.pose||'idle';
     a.model?.update(row.bones);
     if(!a.model&&!a.loading&&performance.now()>a.retry)appearance(id,a);
     if(id==='host')leader=a;
     if(id===mine){
       main=a;
       if(row.result==='blocked'&&a.result!=='blocked')hint('Проход закрыт');
       if(row.result==='rejected'&&a.result!=='rejected')hint('Игра отклонила эмоцию');
       if(row.result!=='walk')mark.visible=false;
       a.result=row.result;
     }
   }
   for(const [id,a] of people)if(!present.has(id))remove(id,a);
   document.body.dataset.mine=mine;
   document.body.dataset.live=live||'';
   document.body.dataset.people=people.size;
   if(local)document.body.dataset.peerPose=guests[1]?.pose||'';
   document.body.dataset.loadedActors=[...people.values()].filter(a=>a.model).length;
 }
 connection.subscribe(receive);
 async function present(image){
   const frame=waiting;
   if(!city){
     const picture=await createImageBitmap(new Blob([image],{type:"image/jpeg"}));
     ground.width=picture.width;ground.height=picture.height;
     ctx.drawImage(picture,0,0);picture.close();
   }
   display=frame;waiting=null;
   const [x,y,z,a,b,v,w,h]=frame;
   // Orthographic zoom on portrait screens can put the near end of the
   // ground plane behind the original eye. Retreat along the same sightline.
   const distance=city?Math.max(260,55+v*.5/Math.tan(b)):260;
   const d=distance*Math.cos(b);
   if(city){
     camera.far=distance*2+120;
     world.fog.near=distance+50;world.fog.far=distance+173;
   }
   camera.position.set(x+Math.sin(a)*d,z+distance*Math.sin(b),-y+Math.cos(a)*d);
   camera.lookAt(x,z,-y);
   camera.top=v/2;camera.bottom=-v/2;camera.right=v*w/h/2;camera.left=-camera.right;
   camera.updateProjectionMatrix();camera.updateMatrixWorld();
   city?.(x,y,z,camera,v);
   if($('commands').hidden){
     $('commands').hidden=false;
     hint('Нажми на мостовую, чтобы идти. Потяни, чтобы повернуть камеру.',3600);
   }
 };
 function resize(){
   gl.setPixelRatio(Math.min(local?1.35:1.6,devicePixelRatio));gl.setSize(innerWidth,innerHeight,false);dirty=true;
 }
 resize();addEventListener('resize',resize);
 function request(t){
   if(waiting||!connection.open)return;
   let [x,y,z]=watching&&host?host:[me.x,me.y,me.z];
   let v=span;
   if(overview&&site){
     x=0;y=0;z=site.base+6.08;
     v=overviewSpan(scene,site,innerWidth,innerHeight,elevation);
   }else if(overview){x=0;y=-5;z=6;v=Math.min(395,Math.max(201,150*innerHeight/innerWidth))}
   const view=[x,y,z+.92,azimuth,elevation,v];
   if(city){waiting=[...view,innerWidth,innerHeight];present();return}
   const hash=view.map(n=>n.toFixed(2)).join(',');
   if(dirty||last!==hash){
      idleAt=t+200;last=hash;dirty=false;
   }else if(!idleAt||t<idleAt)return;
   else idleAt=0;
   const scale=Math.min((idleAt?940:1720)/Math.max(innerWidth,innerHeight),devicePixelRatio*(idleAt?1:1.5));
   waiting=[...view,Math.max(32,Math.round(innerWidth*scale)),Math.max(32,Math.round(innerHeight*scale)),idleAt?76:(overview&&site?94:93)];
   connection.frame(waiting).then(present).catch(()=>{waiting=null;dirty=true;hint('Повторная загрузка вида города…')});
 }
 // Intersect the actual navmesh planes, including the inclined road, using the last presented camera.
 const ray=new T.Raycaster();
 function hit(e){
   if(!display)return;
   const b=stage.getBoundingClientRect();
   ray.setFromCamera(new T.Vector2((e.clientX-b.left)/b.width*2-1,1-(e.clientY-b.top)/b.height*2),camera);
   const {origin:o,direction:d}=ray.ray;
   let best=Infinity,point;
   for(const [i,j,low,hi] of source){
     const m=2*(hi-low);
     const t=(low-m*(o.z+j*.5)-o.y)/(d.y+m*d.z);
     if(!Number.isFinite(t)||t<0||t>=best)continue;
     const x=o.x+t*d.x,y=-o.z-t*d.z;
     if(Math.floor(x*2)===i&&Math.floor(y*2)===j){best=t;point={x,y}}
   }
   return point;
 }
 const touch=new Map(),dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
 let down,startDistance=0,baseZoom=1;
 const zoom=z=>{overview=false;span=T.MathUtils.clamp(z,5.6,55)};
 stage.onwheel=e=>{e.preventDefault();zoom(span*Math.exp(e.deltaY*.001))};
 stage.onpointermove=e=>{
   if(touch.has(e.pointerId))touch.set(e.pointerId,{x:e.clientX,z:e.clientY});
   if(touch.size===2&&startDistance>0){
     const [a,b]=[...touch.values()];zoom(baseZoom*startDistance/Math.max(1,dist(a,b)));
   }
   if(down&&touch.size===1){
     const dx=e.clientX-down.x,dy=e.clientY-down.y;
     if(down.drag||Math.hypot(dx,dy)>6){
       down.drag=true;azimuth=down.az-dx*.009;
       elevation=T.MathUtils.clamp(down.el+dy*.006,.41,1.4);
     }
   }
 };
 stage.onpointerdown=e=>{
   if(e.button!==0||!display)return;
   stage.setPointerCapture(e.pointerId);touch.set(e.pointerId,{x:e.clientX,z:e.clientY});
   if(touch.size>=2){const [a,b]=[...touch.values()];baseZoom=span;startDistance=dist(a,b);down=null;return}
   down={az:azimuth,el:elevation,x:e.clientX,y:e.clientY};
 };
 stage.onpointerup=e=>{
   touch.delete(e.pointerId);if(!down)return;
   const a=down;down=null;if(a.drag)return;
   const p=hit(e);
   if(!controller)return;
   if(live&&!main){hint('Ожидание появления героя в игре');return}
   if(!p){hint('Здесь нет прохода');return}
   input('walk',idx(p));
   gesture='';watching=false;mark.visible=true;
   mark.position.set(p.x,height(p)+.04,-p.y);$('status').hidden=true;
 };
 stage.onpointercancel=e=>{touch.delete(e.pointerId);down=null};
 $('stop').onclick=()=>{if(live)input('stop');gesture='';mark.visible=false};
 $('follow').onclick=()=>{watching=overview=false;azimuth=entrance;elevation=.75;span=18};
 $('watch').onclick=()=>{watching=!!host;overview=false};
 $('overview').onclick=()=>{overview=!overview;watching=false;elevation=overview?(site ? .61 : 1.12):.83;azimuth=overview?(site ? .785398 : .10):entrance};
 $('emotion').onchange=e=>{
   const k=e.target.value;e.target.value='';if(!k)return;
   overview=watching=false;span=Math.min(11,span);
   input(k);
 };
 let now=performance.now();
 function frame(t){
   const elapsed=Math.max(0,(t-now)/1000),dt=Math.min(.09,elapsed);now=t;
   connection.step?.(Math.min(400,elapsed));
   for(const a of people.values()){
      const distance=a.p.distanceTo(a.goal);
      a.p.lerp(a.goal,distance>4?1:Math.min(1,dt*14));
      if(a.model){
        if(local&&!connection.inMission&&a.playing!==a.motion){
          a.playing=a.motion;
          a.model.pose(a.motion).then(()=>{if(a===main)document.body.dataset.clip=a.motion}).catch(()=>hint('Анимация недоступна'));
        }
        const root=a.model.root;root.position.copy(a.p);
        const turn=a.yaw-root.rotation.y;
        root.rotation.y+=Math.atan2(Math.sin(turn),Math.cos(turn))*Math.min(1,dt*12);
        a.model.tick(dt);
      }
   }
   if(main){me.x=main.p.x;me.y=-main.p.z;me.z=main.p.y;gesture=main.pose}
   halo.visible=shadow.visible=!!main;
   halo.position.set(me.x,me.z+.03,-me.y);shadow.position.copy(halo.position);
   streamer.visible=!!leader;
   if(leader)streamer.position.copy(leader.p);
   document.body.dataset.cell=idx(me);
   document.body.dataset.action=main?.result==='walk'?'walk':gesture||'idle';
   request(t);if(display)gl.render(world,camera);
   requestAnimationFrame(frame);
 }
 requestAnimationFrame(frame);
}
