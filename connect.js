const service='https://lqtamumrzdlspcxfldjj.supabase.co/functions/v1/bltclans';
const redirect='https://xjonikx.github.io/BLTClans/';
const $=id=>document.getElementById(id);
const stateKey='bltclans.oauth.state';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const tell=text=>$('message').textContent=text;
let place='home',tour,leaving=false,loading=false;
let retryToken=null,retryTimer;
function retryLabel(){
 $('login').textContent=retryToken?(place==='amberford'?'Войти в Янтарный Брод':'Проверить героя ещё раз'):'Войти через Twitch';
}
const intro=$('message').textContent;
const choices=[...$('places').querySelectorAll('button')];
function choose(value){
 place=value==='amberford'?'amberford':'home';
 for(const b of choices)b.setAttribute('aria-pressed',String(b.dataset.place===place));
 retryLabel();tell(intro);
}
for(const b of choices)b.onclick=()=>choose(b.dataset.place);
function denied(reason){
 const locked=['noclan','nohome','unowned'].includes(reason);
 $('clan').disabled=locked;
 $('clanHint').hidden=!locked;
 if(!locked){$('clanTile').removeAttribute('tabindex');return}
 $('clanHint').textContent=reason==='noclan'?'Нужно быть в клане':reason==='nohome'?'У клана пока нет доступной резиденции':'Сначала нужен герой в кампании';
 $('clanTile').tabIndex=0;
 $('clanTile').setAttribute('aria-describedby','clanHint');
 choose('amberford');
}
function fail(error){
 if(leaving)return;
 loading=false;$('campaign').disabled=false;
 $('commands').hidden=$('status').hidden=true;
 $('gate').hidden=$('login').hidden=$('places').hidden=false;
 denied(error.reason);
 tell(error.message||'Ошибка подключения');
}
$('login').onclick=()=>{
 if(loading)return;
 if(retryToken){
   const key=retryToken;retryToken=null;return enter(key).catch(fail);
 }
 const state=crypto.randomUUID();
 sessionStorage.setItem(stateKey,JSON.stringify({state,time:Date.now(),place,profile:$('campaign').value}));
 const params=new URLSearchParams({client_id:'jikzu97y2o467loo3th2ggw4ihi8xe',redirect_uri:redirect,
   response_type:'token',scope:'',state,force_verify:'true'});
 location.replace('https://id.twitch.tv/oauth2/authorize?'+params);
};
$('leave').onclick=async()=>{
 $('leave').disabled=true;
 leaving=true;
 if(tour)await Promise.race([tour.close(),wait(2200)]);
 location.replace('./');
};

async function post(data,token){
 const headers={'Content-Type':'application/json'};
 if(token)headers['X-Twitch']=token;
 const r=await fetch(service,{method:'POST',headers,body:JSON.stringify(data),credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(11000)});
 if([401,403].includes(r.status))throw Error('Twitch не подтвердил вход. Войдите снова.');
 if(!r.ok)throw Error('Сейчас город недоступен. Повторите вход во время посещения резиденции.');
 return r.json();
}
function transport(ch){
 let listener,last,id=0;
 const jobs=new Map(),assets=new Map();
 function request(body){
    if(ch.readyState!=='open')return Promise.reject(Error('Нет связи с городом'));
    const key=++id;
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>{jobs.delete(key);reject(Error('Ответ от игры не получен'))},45000);
      jobs.set(key,{resolve,reject,timer,length:0});
      ch.send(JSON.stringify({...body,id:key}));
    });
 }
 ch.binaryType='arraybuffer';
 ch.onmessage=({data})=>{
    if(typeof data==='string'){
       const packet=JSON.parse(data);
       if(packet.failed){
          const job=jobs.get(packet.failed);if(job){clearTimeout(job.timer);jobs.delete(packet.failed);job.reject(Error('Ресурс недоступен'))}
       }else{last=packet;listener?.(packet)}
       return;
    }
    const header=new DataView(data),key=header.getUint32(0,true),size=header.getUint32(4,true),job=jobs.get(key);
    if(!job||size>24000000)return;
    job.bytes??=new Uint8Array(size);
    job.bytes.set(new Uint8Array(data,8),job.length);job.length+=data.byteLength-8;
    if(job.length===size){clearTimeout(job.timer);jobs.delete(key);job.resolve(job.bytes)}
 };
 return {
   get open(){return ch.readyState==='open'},
   send:msg=>{if(ch.readyState==='open')ch.send(JSON.stringify(msg))},
   subscribe:fn=>{listener=fn;if(last)fn(last)},
   frame:view=>request({view}),
   json:async path=>JSON.parse(new TextDecoder().decode(await request({path}))),
   read:path=>{
      if(!assets.has(path))assets.set(path,request({path}).catch(e=>{assets.delete(path);throw e}));
      return assets.get(path);
   }
 };
}
async function prepare(peer){
 await peer.setLocalDescription(await peer.createOffer());
 if(peer.iceGatheringState==='complete')return;
 await new Promise(resolve=>{
   const done=()=>{clearTimeout(timer);peer.removeEventListener('icegatheringstatechange',changed);resolve()};
   const changed=()=>{if(peer.iceGatheringState==='complete')done()};
   const timer=setTimeout(done,3600);
   peer.addEventListener('icegatheringstatechange',changed);
   changed();
 });
}
async function automatic(offer,signal){
 const peer=new RTCPeerConnection({iceServers:[{urls:'stun:stun.l.google.com:19302'}]});
 const ch=peer.createDataChannel('city'),bus=transport(ch);
 let pulse;
 const stop=()=>{clearInterval(pulse);bus.send({leave:true});peer.close()};
 signal.addEventListener('abort',stop,{once:true});
 try{
   await prepare(peer);
   signal.throwIfAborted();
   const {id,ticket}=await offer(peer.localDescription.sdp);
   let reply;
   for(let i=0;i<17&&!reply;i++){
     await wait(1000);signal.throwIfAborted();
     ({reply}=await post({op:'result',id,ticket}));
   }
   if(!reply?.startsWith('v=0'))throw Error('Город занят');
   await peer.setRemoteDescription({sdp:reply,type:'answer'});
   for(let i=0;i<150&&!bus.open;i++){signal.throwIfAborted();await wait(100)}
   if(!bus.open)throw Error('Нет соединения');
   pulse=setInterval(()=>bus.send({ping:true}),1800);
   return bus;
 }catch(e){stop();throw e}
}
let statusRunning=false,mapChanged=false,presence;
const campaignKey='bltclans.profile';
const menu=$('campaign');
const validProfile=id=>typeof id==='string'&&/^(rot|native|taom|mod-[a-z0-9-]{1,39})$/.test(id);
function addProfile(id){
 if(validProfile(id)&&![...menu.options].some(o=>o.value===id))menu.add(new Option(id.slice(4).replace(/-[a-f0-9]{10}$/i,'').toUpperCase(),id));
}
function restoreProfile(id){
 if(!validProfile(id))return;
 addProfile(id);menu.value=id;mapChanged=true;
}
function showSync(){
 if(!presence)return;
 const id=menu.value,label=menu.selectedOptions[0].textContent;
 const stamp=presence.campaigns?.[id]??(id===presence.profile?presence.synced:null);
 $('sync').textContent=stamp?label+' · Герои обновлены '+new Date(stamp).toLocaleString('ru-RU',{dateStyle:'short',timeStyle:'short'}):
   label+' · Ведущий ещё не синхронизировал героев этой кампании.';
}
try{restoreProfile(localStorage.getItem(campaignKey))}catch{}
async function status(){
 if(statusRunning||$('gate').hidden)return;
 statusRunning=true;
 const line=$('gameStatus');
 try{
   const info=await post({op:'presence'});
   if(typeof info.online!=='boolean')throw Error();
   line.dataset.online=String(info.online);
   line.textContent=info.online?'Игра онлайн':'Игра офлайн';
   presence=info;
   for(const id of Object.keys(info.campaigns||{}))addProfile(id);
   addProfile(info.profile);
   if(!loading&&!mapChanged&&validProfile(info.profile)&&menu.value!==info.profile){
     menu.value=info.profile;selectMap();
   }
   showSync();
 }catch{
   if(!presence)$('sync').textContent='Нет данных о синхронизации';
   delete line.dataset.online;line.textContent='Статус игры недоступен';
 }finally{statusRunning=false}
}
let generation=0;
async function selectMap(){
 const seq=++generation,id=$('campaign').value;
 const url=id==='rot'?'./campaign-map.html':'./campaign-map-'+id+'.html';
 const link=$('map'),note=$('mapHint');
 note.hidden=true;
 link.removeAttribute('href');link.setAttribute('aria-disabled','true');link.textContent='Проверяем…';
 try{
   if(id!=='rot'){
     const res=await fetch(url.replace('.html','.version.js'),{cache:'no-store',signal:AbortSignal.timeout(9000)});
     if(seq!==generation)return;
     if(res.status===404){link.textContent='Ожидает карту';note.textContent='Карта появится после первого экспорта из '+$('campaign').selectedOptions[0].textContent+'.';note.hidden=false;return}
     if(!res.ok||!(await res.text()).includes("'ready'"))throw Error();
   }
   if(seq!==generation)return;
   link.href=url;link.removeAttribute('aria-disabled');link.textContent='Открыть ↗';
 }catch{if(seq===generation)link.textContent='Нет связи'}
}
menu.onchange=()=>{
 mapChanged=true;
 try{localStorage.setItem(campaignKey,menu.value)}catch{}
 denied(null);choose('home');showSync();selectMap();
};
selectMap();status();
setInterval(()=>{if(!document.hidden&&!$('gate').hidden){status();if(!$('map').hasAttribute('href'))selectMap()}},25000);
async function enter(token){
 loading=true;menu.disabled=true;
 $('login').hidden=$('places').hidden=true;
 tell('Проверяем владельца героя в кампании…');
 const {stroll}=await import('./walk.js?v=11');
 let bus;
 try{bus=tour=await stroll(place,token,automatic,menu.value)}
 catch(e){
   if(['noclan','nohome','empty','unowned','unsynced','pending','prisoner','inactive','child','race','appearance'].includes(e.reason)){
     retryToken=token;clearTimeout(retryTimer);
     retryTimer=setTimeout(()=>{retryToken=null;retryLabel()},120000);
   }
   retryLabel();
   throw e;
 }
 tell('Загружаем улицы и здания…');
 const {load}=await import('./town.js?v=9');
 try{await load(bus)}catch(e){bus.close();throw e}
 $('gate').hidden=true;
}
async function begin(){
 if(!location.hash&&!location.search)return;
 const params=new URLSearchParams((location.hash||location.search).slice(1));
 history.replaceState(null,'',location.pathname);
 const saved=JSON.parse(sessionStorage.getItem(stateKey)||'null');
 sessionStorage.removeItem(stateKey);
 if(!saved||saved.state!==params.get('state')||Date.now()-saved.time>600000)throw Error('Срок входа истёк. Начните заново.');
 const token=params.get('access_token');
 if(!token)throw Error('Вход через Twitch отменён.');
 restoreProfile(saved.profile);selectMap();showSync();
 choose(saved.place);
 return enter(token);
}
begin().catch(fail);
