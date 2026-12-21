const service='https://lqtamumrzdlspcxfldjj.supabase.co/functions/v1/bltclans';
const redirect='https://xjonikx.github.io/BLTClans/';
const $=id=>document.getElementById(id);
const stateKey='bltclans.oauth.state';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const tell=text=>$('message').textContent=text;
let place='home';
const intro=$('message').textContent,description=$('detail').textContent;
function choose(value){
 place=value;
 $('graphics').hidden=place!=='live';
 for(const b of $('places').children)b.setAttribute('aria-pressed',String(b.dataset.place===place));
 tell(place==='live'?'Присоединитесь к ведущему, когда он посетит Янтарный Брод или резиденцию вашего клана.':intro);
 $('detail').textContent=place==='live'?'Прямое соединение с Bannerlord · Нужна активная миссия':description;
}
for(const b of $('places').children)b.onclick=()=>choose(b.dataset.place);
let pc,channel,leaving=false,tour;
function leave(){leaving=true;if(channel?.readyState==="open")channel.send(JSON.stringify({leave:true}));pc?.close()}
function fail(text){
 if(leaving)return;
 leaving=true;
 pc?.close();$('commands').hidden=$('status').hidden=true;
 $('gate').hidden=false;$('login').hidden=false;
 $('places').hidden=$('detail').hidden=false;
 tell(text);
}
$('login').onclick=()=>{
 const state=crypto.randomUUID();
 sessionStorage.setItem(stateKey,JSON.stringify({state,time:Date.now(),place,original:$('original').checked}));
 const params=new URLSearchParams({client_id:'jikzu97y2o467loo3th2ggw4ihi8xe',redirect_uri:redirect,
   response_type:'token',scope:'',state,force_verify:'true'});
 location.replace('https://id.twitch.tv/oauth2/authorize?'+params);
};
$('leave').onclick=async()=>{
 $('leave').disabled=true;
 leave();
 if(tour)await Promise.race([tour.close(),wait(2200)]);
 location.replace('./');
};
addEventListener('pagehide',leave);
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
async function connect(token,original){
 $('login').hidden=true;tell('Проверяем владельца героя…');
 pc=new RTCPeerConnection({iceServers:[{urls:'stun:stun.l.google.com:19302'}]});
 const ch=channel=pc.createDataChannel('city'),bus=transport(ch);
 const beat=setInterval(()=>{if(bus.open)bus.send({ping:true});else if(leaving)clearInterval(beat)},1800);
 await prepare(pc);
 const {id,ticket}=await post({op:'join',offer:pc.localDescription.sdp},token);
 token=null;
 tell('Ожидаем ответ из резиденции…');
 let reply;
 for(let i=0;i<18;i++){
    await wait(i<4?800:1400);
    ({reply}=await post({op:'result',id,ticket}));
    if(reply)break;
 }
 if(!reply)throw Error('Ведущий пока не в резиденции. Войдите, когда он посетит город.');
 if(reply==='unowned')throw Error('У этого аккаунта нет доступного героя в этом городе. В резиденцию могут войти участники её клана.');
 if(reply==='busy')throw Error('Герой уже в городе. Закройте предыдущую вкладку и повторите вход.');
 if(reply==='full')throw Error('Все места заняты. Попробуйте позже.');
 tell('Соединяемся с игрой…');
 await pc.setRemoteDescription({sdp:reply,type:'answer'});
 for(let i=0;i<150&&ch.readyState!=='open';i++)await wait(100);
 if(!bus.open)throw Error('Прямое соединение с игрой недоступно в этой сети.');
 ch.onclose=()=>fail('Связь с резиденцией завершена.');
 pc.onconnectionstatechange=()=>{if(pc.connectionState==='failed')fail('Связь с игрой прервана.')};
 tell('Загружаем город…');
 bus.original=original;
 const {load}=await import('./town.js?v=9');
 await load(bus);
 if(!leaving){$('gate').hidden=true;$('status').hidden=false;$('status').textContent='Загрузка города…'}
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
 choose(saved.place||'live');
 $('places').hidden=$('detail').hidden=true;
 if(place==='live')return connect(token,saved.original);
 $('login').hidden=true;tell('Проверяем владельца героя в кампании…');
 const {stroll}=await import('./walk.js?v=9');
 const bus=tour=await stroll(place,token,automatic);
 tell('Загружаем улицы и здания…');
 const {load}=await import('./town.js?v=9');
 try{await load(bus)}catch(e){bus.close();throw e}
 $('gate').hidden=true;
}
begin().catch(e=>fail(e.message||'Ошибка подключения'));
