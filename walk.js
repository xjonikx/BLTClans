import {streets} from './streets.js';
const cloud='https://lqtamumrzdlspcxfldjj.supabase.co';
const apikey='sb_publishable_IqzgEZTYV3d8oLP3ii2dZw_ygwWLgB0';
const options=()=>({signal:AbortSignal.timeout(16000),credentials:'omit',redirect:'error'});
async function json(url,init={}){
 const response=await fetch(url,{...options(),...init});
 if(!response.ok)throw Error('Не удалось получить данные города. Повторите вход.');
 return response.json();
}
// Realtime only invalidates the snapshot. No viewer data or commands travel
// over the public channel. Reconnect and use periodic sync if WebSocket fails.
function subscribe(style,wake){
 let ws,again,pulse,closed=false,seq=0;
 function open(){
   if(closed)return;
   ws=new WebSocket(cloud.replace('https:','wss:')+'/realtime/v1/websocket?apikey='+apikey+'&vsn=1.0.0');
   const topic='realtime:bltclans-tour-'+style;
   const send=(topic,event,payload)=>ws.send(JSON.stringify({topic,event,payload,ref:String(++seq)}));
   ws.onopen=()=>{
     send(topic,'phx_join',{config:{broadcast:{self:false,ack:false},presence:{enabled:false},postgres_changes:[],private:false}});
     pulse=setInterval(()=>{if(ws.readyState===1)send('phoenix','heartbeat',{})},22500);
   };
   ws.onmessage=e=>{
     if(typeof e.data!=='string')return;
     const m=JSON.parse(e.data);
     if(m.topic===topic&&(m.event==='phx_reply'||(m.event==='broadcast'&&m.payload?.event==='refresh')))wake();
   };
   ws.onclose=()=>{clearInterval(pulse);if(!closed)again=setTimeout(open,7000)};
 }
 open();
 return ()=>{closed=true;clearTimeout(again);clearInterval(pulse);ws?.close()};
}
export async function stroll(style,token,dial,profile){
 let ticket,closed=false,data;
 async function call(op,body={},auth){
   const headers={apikey,'Content-Type':'application/json'};
   if(auth)headers['X-Twitch']=auth;
   const response=await fetch(cloud+'/functions/v1/bltclans-walk',{...options(),method:'POST',headers,cache:'no-store',keepalive:op==='leave',
      body:JSON.stringify({op,style,rev:data?.revision,ticket,...body,...(auth?{profile}:{})})});
   const result=await response.json();
   if(!response.ok){
     const text=result.error==='revision'?'План города обновился. Перезагрузите страницу.':
       result.error==='unsynced'?'Ведущему нужно один раз открыть эту кампанию с BLTClans и дождаться синхронизации на карте мира.':
       result.error==='empty'?'Кампания загружена, но в ней пока нет героев зрителей.':
       result.error==='unowned'?'У этого Twitch-аккаунта нет героя в выбранной кампании. Проверьте выбор мода.':
       result.error==='conflict'?'Этот логин уже связан с другим Twitch-аккаунтом. Обратитесь к ведущему.':
       result.error==='prisoner'?'Герой в плену. Войти можно после освобождения.':
       result.error==='inactive'?'Герой временно недоступен в игре.':
       result.error==='child'?'Герой ещё не достиг совершеннолетия.':
       result.error==='race'?'Модель этой расы пока не поддерживается в городе.':
       result.error==='appearance'?'Герой найден. Игра пока не смогла передать его внешность.':
       result.error==='noclan'?'Нужно быть в клане.':
       result.error==='nohome'?'У клана пока нет доступной резиденции.':
       result.error==='pending'?'Герой найден. Модуль ещё готовит его внешность. Повторите вход через минуту.':
       result.error==='expired'?'Сеанс завершён. Возможно, герой вошёл в другой вкладке.':
       [401,403].includes(response.status)?'Twitch не подтвердил владельца героя.':'Связь с городом прервалась. Повторяю…';
     throw Object.assign(Error(result.heroName?result.heroName+' · '+text:text),{status:response.status,reason:result.error});
   }
   return result;
 }
 if(style!=='amberford')style=(await call('locate',{},token)).style;
 if(!['amberford','empire','vlandia','sturgia'].includes(style))throw Error('Город недоступен');
 const [pack,palette]=await Promise.all([json('./cities/'+style+'.json'),json('./cities/palette.json')]);
 data=pack;
 const plan=streets(data.runs),session='walk-'+data.revision;
 data.cells=[...plan.cells.values()];data.palette=palette;
 const outfit=requested=>call('resource',{requested});
 const plaza=plan.key(data.points.plaza);
 const joined=await call('enter',{src:plaza},token);token=null;
 ticket=joined.ticket;
 if(joined.title)data.title=joined.title;
 const spot='bltclans.walk.'+joined.room+'.'+joined.hero+'.'+data.revision;
 let start;
 try{start=Number(localStorage.getItem(spot))}catch{}
 if(!plan.cells.has(start))start=plaza;
 // Separate arrivals at the same plaza while preserving an unoccupied saved spot.
 const space=id=>joined.others.every(p=>{
   const [x,y]=plan.centre(id),[u,v]=plan.centre(p.dst);
   return Math.hypot(x-u,y-v)>1.05;
 });
 if(!space(start)){
   const [x,y]=plan.centre(start);
   let best=Infinity,choice=start;
   for(const id of plan.cells.keys()){
     const [a,b]=plan.centre(id),distance=Math.hypot(x-a,y-b);
     if(distance<best&&space(id)){best=distance;choice=id}
   }
   start=choice;
 }
 let me=plan.actor(0,start),peers=new Map(),assets=new Map();
 let own;
 try{own=await outfit(joined.model)}
 catch(e){call('leave').catch(()=>{});throw e}
 function read(path){
   if(!/^models\/[0-9a-f]{64}\.bin$/.test(path))throw Error('Некорректная модель');
   if(!assets.has(path))assets.set(path,call('resource',{requested:path.slice(7)})
     .then(({payload})=>Uint8Array.from(atob(payload),c=>c.charCodeAt(0)).buffer)
     .catch(e=>{assets.delete(path);throw e}));
   return assets.get(path);
 }
 let listener,dirty=true,last=0,seq=0,latest=0,refreshTimer,heartbeat,disconnect;
 let pending=null,inFlight=false,needsSync=false,online=true,retryAt=0;
 let mission=null,channel=null,attempt=null,announced=null,retry=0,landed=start,stamp=0;
 function detach(){
   attempt?.abort();attempt=null;channel=null;
   if(mission){
     mission=null;me=plan.actor(0,landed);dirty=true;
     if(!closed)move('stop');
   }
 }
 async function attach(sid){
   const controller=attempt=new AbortController();
   stamp=performance.now();
   try{
     const bus=await dial(offer=>call('attach',{sid,offer,src:plan.key(me.row.pos)}),controller.signal);
     if(closed||attempt!==controller)return;
     channel=bus;stamp=performance.now();
     bus.subscribe(packet=>{
       if(closed||attempt!==controller||packet.session!==sid||!packet.host)return;
       const row=packet.guests?.find(x=>x.slot===packet.mine);
       if(!row)return;
       stamp=performance.now();
       const key=plan.key(row.pos);
       if(plan.cells.has(key))landed=key;
       if(!mission){mission=bus;pending=null}
       listener(packet);
     });
   }catch{
     if(attempt===controller){detach();retry=performance.now()+12000;dirty=true}
   }
 }
 function save(){
   try{localStorage.setItem(spot,mission?landed:plan.key(me.row.pos))}catch{}
 }
 function close(){
   if(closed)return;
   closed=true;save();detach();disconnect?.();clearTimeout(refreshTimer);clearInterval(heartbeat);
   return call('leave').catch(()=>{});
 }
 function receive(snapshot){
   if(snapshot.time<latest||closed)return;
   latest=snapshot.time;
   if(announced!==snapshot.live){
     announced=snapshot.live;retry=0;
     detach();
   }
   const ids=new Set();
   for(const p of snapshot.others){
     if(!plan.cells.has(p.src)||!plan.cells.has(p.dst))continue;
     ids.add(p.id);
     let a=peers.get(p.id);
     if(a?.seq===p.seq)continue;
     const command=p.action==='idle'?'stop':p.action;
     if(!a||Math.hypot(a.row.pos[0]-plan.centre(p.src)[0],a.row.pos[1]-plan.centre(p.src)[1])>1.3||p.action!=='walk'){
       a=plan.actor(p.id,p.src);peers.set(p.id,a);
     }
     a.model=p.model;a.seq=p.seq;
     if(p.action==='walk'||p.action==='crouch'||p.age<5.5)a.command(command,p.dst);
     if(p.action==='walk')a.tick(Math.min(p.age,400));
   }
   for(const id of peers.keys())if(!ids.has(id))peers.delete(id);
   dirty=true;
 }
 receive(joined);
 function flush(delay=0){
   if(closed||inFlight)return;
   clearTimeout(refreshTimer);
   refreshTimer=setTimeout(async()=>{
     const move=pending;pending=null;needsSync=false;inFlight=true;
     try{
       const snapshot=await call(move?'move':'sync',move||{});
       receive(snapshot);online=true;retryAt=0;
     }catch(e){
       if([401,403,409].includes(e.status)){
         close();location.replace('./');return;
       }
       if(e.status!==429){online=false;dirty=true}
       if(move&&!pending)pending=move;
       needsSync=true;retryAt=e.status===429?220:3500;
     }finally{
       inFlight=false;
       if(pending||needsSync)flush(retryAt||180);
     }
   },delay);
 }
 function move(action,cell){
   const src=plan.key(me.row.pos);
   pending={src,dst:action==='walk'?cell:src,action:action==='stop'?'idle':action,serial:++seq};
   flush(65);
 }
 function wake(){if(!needsSync){needsSync=true;flush(210)}}
 addEventListener('pagehide',close);
 addEventListener('pageshow',e=>{if(e.persisted)location.replace('./')});
 return {
   local:true,open:true,close,
   get inMission(){return !!mission},
   read(path){return mission?mission.read(path):read(path)},
   json(path){
     if(path==='scene')return data;
     if(mission)return mission.json(path);
     if(path==='actor/0')return own;
     if(path.startsWith('actor/')&&peers.has(path.slice(6)))return outfit(peers.get(path.slice(6)).model);
     throw Error('Нет такого персонажа');
   },
   send({action,cell,session:id}){
     if(mission)return mission.send({action,cell,session:id});
     if(!me.command(action,cell)){listener({error:'Проход закрыт'});return}
     move(action,cell);dirty=true;
   },
   subscribe(fn){
     listener=fn;
     disconnect=subscribe(style,wake);
     heartbeat=setInterval(wake,9000);
     if(start!==plaza)move('stop');
   },
   step(dt){
     if(closed)return;
     const now=performance.now();
     if(channel&&(!channel.open||now-stamp>10000)){
       detach();retry=now+4000;wake();
     }
     if(mission)return;
     if(announced&&dial&&!attempt&&now>=retry&&online)attach(announced);
     if(me.tick(dt))dirty=true;
     for(const p of peers.values())if(p.tick(dt))dirty=true;
     if(dirty||now-last>1200){
       if(now-last>1200){save();last=now}
       dirty=false;
       const guests=[me.row,...Array.from(peers.values(),a=>a.row)];
       listener({session,mine:0,guests,label:!online?'Восстанавливаем связь…':attempt?'Подключаемся к ведущему…':announced?'Прогулка · повторяем подключение к игре':(joined.title||'На прогулке')+' · '+guests.length});
     }
   }
 };
}
