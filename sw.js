const C='casa-liberta-v1',F=['./','./index.html','./manifest.json','./icon-192.png','./icon-512.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(F)));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C&&x!=='casa-data').map(x=>caches.delete(x)))));self.clients.claim()});
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET')return;
  const html=e.request.mode==='navigate'||e.request.url.endsWith('.json');
  const net=()=>fetch(e.request).then(r=>{const cp=r.clone();caches.open(C).then(c=>c.put(e.request,cp));return r});
  e.respondWith(html?net().catch(()=>caches.match(e.request).then(r=>r||caches.match('./index.html'))):caches.match(e.request).then(r=>r||net()));
});

// --- Calcolo delle attività di oggi (stessa logica dell'app) ---
const pad=n=>String(n).padStart(2,'0');
const key=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const parse=k=>{const[y,m,d]=k.split('-').map(Number);return new Date(y,m-1,d)};
const diff=(a,b)=>Math.round((parse(key(b))-parse(key(a)))/864e5);
const grace=ev=>ev<7?0:ev<14?2:ev<30?3:4;
function piano(S){
  const r=new Date(),cut=(S.set&&S.set.cut!=null)?S.set.cut:4;
  const D=r.getHours()<cut?new Date(r.getFullYear(),r.getMonth(),r.getDate()-1,23,59):r;
  const k=key(D),w=D.getDay(),done=(S.done&&S.done[k])||[];
  const due=t=>{if(!t.d.includes(w))return false;if(t.ev===1)return true;if(S.snooze&&S.snooze[t.id]&&S.snooze[t.id]>k)return false;const L=S.last[t.id];if(!L)return true;return diff(parse(L),D)>=t.ev-grace(t.ev)};
  const daily=S.tasks.filter(t=>t.ev===1&&t.d.includes(w));
  const per=S.tasks.filter(t=>t.ev>1&&(done.includes(t.id)||(due(t)&&S.last[t.id]!==k)));
  const od=t=>S.last[t.id]?diff(parse(S.last[t.id]),D)-t.ev:99;
  const extra=per.filter(t=>t.ev>=12).sort((a,b)=>done.includes(b.id)-done.includes(a.id)||od(b)-od(a)).slice(0,2);
  const big=[...per.filter(t=>t.ev<12),...extra];
  const left=x=>x.filter(t=>!done.includes(t.id));
  return{daily,big,dailyLeft:left(daily),bigLeft:left(big)};
}
const corto=n=>n.split(':')[0].replace(/,.*$/,'').trim();
const lista=a=>a.map(t=>corto(t.n)).join(' · ');
const minuti=a=>a.reduce((s,t)=>s+t.min,0);

async function componi(slot,fallback){
  try{
    const c=await caches.open('casa-data'),r=await c.match('./__data.json');
    if(!r)return fallback;
    const S=await r.json(),p=piano(S);
    if(slot==='sera'){
      const L=[...p.dailyLeft,...p.bigLeft];
      if(!L.length)return{title:'Tutto fatto oggi 🌿',body:'Niente da fare stasera. Goditi la serata: Mia approva.'};
      const lav=L.some(t=>t.id==='lavello')?'🎧 ':'';
      return{title:lav+'Ti restano '+L.length+(L.length===1?' cosa':' cose')+' (circa '+minuti(L)+' min)',body:lista(L)};
    }
    if(slot==='sabato'||slot==='lunmar'){
      const B=p.bigLeft;
      if(!B.length)return{title:'Oggi niente compiti grandi 🌿',body:'Solo la routine: '+lista(p.dailyLeft)};
      return{title:'Oggi: '+B.length+(B.length===1?' compito':' compiti')+', circa '+minuti(B)+' min',body:lista(B)+(slot==='sabato'?' — poi il pomeriggio è tuo.':'')};
    }
    if(slot==='test'){const L=[...p.dailyLeft,...p.bigLeft];return{title:'Prova riuscita 🎉',body:L.length?'Oggi ti restano: '+lista(L):'Oggi hai già fatto tutto!'}}
  }catch(e){}
  return fallback;
}
self.addEventListener('push',e=>{
  let d={title:'Casa della Libertà',body:'Dai un\'occhiata ai compiti di oggi.'};
  try{d=Object.assign(d,e.data.json())}catch(x){}
  e.waitUntil(componi(d.slot||d.tag,d).then(n=>self.registration.showNotification(n.title,{body:n.body,icon:'icon-192.png',badge:'icon-192.png',tag:d.tag||'casa'})));
});
self.addEventListener('notificationclick',e=>{
  e.notification.close();
  e.waitUntil(clients.matchAll({type:'window'}).then(l=>{for(const c of l)if('focus' in c)return c.focus();return clients.openWindow('./index.html')}));
});
