const DAYS=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const MEALS=['breakfast','lunch','dinner'];
const LEVELS=['Very Bad','Bad','Good','Very Good'];
const COLORS=['#F45F82','#FFBE00','#00C995','#B83FF2'];
const API_URL='https://vvgvjfghtkhnqvbhjqcb.supabase.co/functions/v1/unknown-ratings-api';
const SUPABASE_URL='https://vvgvjfghtkhnqvbhjqcb.supabase.co';
const AUTH_URL='https://vvgvjfghtkhnqvbhjqcb.supabase.co/auth/v1';
const API_KEY='sb_publishable_T_WBo0M8GVAE3Eo-bY6QQA_E1YX20vm';
const app=document.getElementById('app');
const DEFAULT_HOMEPAGE_COPY={eyebrow:'MESS EXPERIENCE',title:'How was the food?',description:"Choose a meal to rate it or explore the community's ratings."};
let homepageCopy={...DEFAULT_HOMEPAGE_COPY};
let schedules=[],events=[],messages=[],messageReadIds=[],pageVersion=0,poll=null,messagePoll=null,adminSession=null,connectionIssue='',overallRefresh=null,publicDataLoaded=false,publicDataPromise=null,messagePromise=null,messageFetchedAt=0,messagePanelOpen=false,editingEventId=null,editingMessageId=null;
const summaryCache=new Map(),summaryRequests=new Map();
let summaryPrefetchKey='',summaryPrefetchPromise=null;
const PUBLIC_CACHE_KEY='tu_v2_public_cache';
function restorePublicCache(){try{const x=JSON.parse(safeRead(PUBLIC_CACHE_KEY)||'null');if(x&&Date.now()-x.savedAt<86400000){schedules=x.schedules||[];events=x.events||[];homepageCopy={...DEFAULT_HOMEPAGE_COPY,...(x.homepageCopy||{})}}}catch{}}
function savePublicCache(){safeWrite(PUBLIC_CACHE_KEY,JSON.stringify({savedAt:Date.now(),schedules,events,homepageCopy}))}
const ADMIN_HASH='#manage-7f3a9c2e';
let state={page:'home',day:currentBishkek().weekday,meal:'',category:'',session:null};
function currentBishkek(){
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bishkek',year:'numeric',month:'2-digit',day:'2-digit',weekday:'short'}).formatToParts(new Date());
 const v={};for(const p of parts)if(p.type!=='literal')v[p.type]=p.value;
 const date=v.year+'-'+v.month+'-'+v.day;
 const weekday=new Date(date+'T12:00:00Z').getUTCDay();
 return {date,weekday};
}
function dateFor(day,offset=state.weekOffset||0){
 const now=currentBishkek(),d=new Date(now.date+'T12:00:00Z');
 d.setUTCDate(d.getUTCDate()-now.weekday+day+(offset*7));
 return d.toISOString().slice(0,10);
}
function esc(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function safeRead(k){try{return localStorage.getItem(k)}catch{return null}}
function safeWrite(k,v){try{localStorage.setItem(k,v);return true}catch{return false}}
function readMessageIds(){return messageReadIds}
function markMessagesRead(ids){const valid=ids.filter(x=>typeof x==='string');messageReadIds=[...new Set([...messageReadIds,...valid])].slice(-300);safeWrite('tu_v2_read_messages',JSON.stringify(messageReadIds));updateMessageUI();if(valid.length)api('mark-messages-read',{visitor_token:visitorToken(),message_ids:valid}).then(r=>{if(Array.isArray(r.read_ids)){messageReadIds=[...new Set([...messageReadIds,...r.read_ids])].slice(-300);safeWrite('tu_v2_read_messages',JSON.stringify(messageReadIds));updateMessageUI()}}).catch(()=>{})}
function messageIsUnread(m){return !readMessageIds().includes(m.id)}
function messageTime(v){if(!v)return '';const d=new Date(v);return Number.isNaN(d.getTime())?'':d.toLocaleString()}
function renderMessageCenter(){const panel=document.getElementById('messageCenter');if(!panel)return;panel.hidden=!messagePanelOpen;if(!messagePanelOpen)return;const unread=messages.filter(messageIsUnread);panel.innerHTML='<div class="message-center-head"><div><strong>Notifications</strong><p>'+unread.length+' unread</p></div><div class="message-center-actions"><button class="secondary" id="markAllMessagesRead" '+(!unread.length?'disabled':'')+'>Mark all read</button><button class="secondary" id="closeMessageCenter" aria-label="Close notifications">×</button></div></div>'+(messages.length?'<div class="message-list">'+messages.map(m=>'<article class="message-item '+(messageIsUnread(m)?'unread':'')+'"><div class="message-item-top"><span class="message-type">'+esc(m.is_urgent?'Urgent':m.message_type==='announcement'?'Announcement':'Message')+'</span><time>'+esc(messageTime(m.publish_at))+'</time></div><h3>'+esc(m.title)+'</h3><p>'+esc(m.body)+'</p>'+(messageIsUnread(m)?'<button class="text-action" data-read-message="'+esc(m.id)+'">Mark as read</button>':'<span class="read-label">Read</span>')+'</article>').join('')+'</div>':'<div class="empty">No announcements or messages yet.</div>');const close=document.getElementById('closeMessageCenter');if(close)close.onclick=()=>{messagePanelOpen=false;renderMessageCenter()};const all=document.getElementById('markAllMessagesRead');if(all)all.onclick=()=>markMessagesRead(messages.map(m=>m.id));panel.querySelectorAll('[data-read-message]').forEach(b=>b.onclick=()=>markMessagesRead([b.dataset.readMessage]))}
function updateMessageUI(){const unread=messages.filter(messageIsUnread).length;const badge=document.getElementById('messageUnread');if(badge){badge.textContent=unread>99?'99+':String(unread);badge.hidden=!unread}const slot=document.getElementById('announcementSlot');if(slot){const a=messages.filter(m=>m.message_type==='announcement').sort((x,y)=>Number(!!y.is_pinned)-Number(!!x.is_pinned)||new Date(y.publish_at)-new Date(x.publish_at))[0];slot.innerHTML=a?'<section class="announcement '+(a.is_urgent?'urgent':'')+'"><div class="announcement-meta">'+(a.is_urgent?'<span>URGENT</span>':'<span>ANNOUNCEMENT</span>')+(a.is_pinned?'<span>PINNED</span>':'')+'</div><h2>'+esc(a.title)+'</h2><p>'+esc(a.body)+'</p></section>':''}if(messagePanelOpen)renderMessageCenter()}
function visitorToken(){
 let v=safeRead('tu_v2_visitor_token');
 if(!v||v.length<32){v=(crypto.randomUUID?.().replace(/-/g,'')||String(Math.random()).slice(2).repeat(4))+(crypto.randomUUID?.().replace(/-/g,'')||String(Math.random()).slice(2).repeat(4));safeWrite('tu_v2_visitor_token',v)}
 return v;
}
function adminStore(){try{const raw=sessionStorage.getItem('tu_v2_admin_session');return raw?JSON.parse(raw):null}catch{return null}}
function setAdminStore(v){adminSession=v;try{if(v)sessionStorage.setItem('tu_v2_admin_session',JSON.stringify(v));else sessionStorage.removeItem('tu_v2_admin_session')}catch{}}
function adminTokenExpiry(session){
 if(Number.isFinite(Number(session?.expires_at))&&Number(session.expires_at)>0)return Number(session.expires_at);
 try{const payload=String(session?.access_token||'').split('.')[1];if(!payload)return 0;const normalized=payload.replace(/-/g,'+').replace(/_/g,'/');return Number(JSON.parse(atob(normalized)).exp)||0}catch{return 0}
}
async function refreshAdminSessionIfNeeded(force=false){
 if(!adminSession?.access_token)return false;
 const expiry=adminTokenExpiry(adminSession);
 if(!force&&(!expiry||expiry*1000>Date.now()+90000))return true;
 if(!adminSession.refresh_token)return false;
 const response=await fetch(AUTH_URL+'/token?grant_type=refresh_token',{method:'POST',headers:{'Content-Type':'application/json','apikey':API_KEY},body:JSON.stringify({refresh_token:adminSession.refresh_token})});
 let refreshed={};try{refreshed=await response.json()}catch{}
 if(!response.ok||!refreshed.access_token)throw new Error(refreshed.msg||refreshed.message||'Admin session expired. Please sign in again.');
 setAdminStore(refreshed);return true;
}
adminSession=adminStore();

const TURNSTILE_SITE_KEY='0x4AAAAAAGWsc1KdmocEnq-D',VISIT_TICKET_KEY='tu_v2_visit_ticket';
let visitTicketPromise=null;
function cachedVisitTicket(){try{const x=JSON.parse(safeRead(VISIT_TICKET_KEY)||'null');return x?.ticket&&x.expiresAt>Date.now()+60000?x.ticket:null}catch{return null}}
function ensureVisitTicket(){
 const old=cachedVisitTicket();if(old)return Promise.resolve(old);if(visitTicketPromise)return visitTicketPromise;
 visitTicketPromise=new Promise((resolve,reject)=>{
  let done=false,node=null;const timer=setTimeout(()=>finish(new Error('Verification is taking longer than expected. Please retry.')),90000);
  function finish(err,value){if(done)return;done=true;clearTimeout(timer);if(err)reject(err);else resolve(value)}
  function renderWidget(){
   if(done)return;if(!window.turnstile){finish(new Error('Secure verification is still loading. Please retry.'));return}
   if(!node){node=document.createElement('div');node.id='visitTurnstile';node.setAttribute('aria-hidden','true');node.style.cssText='position:fixed;left:-10000px;top:0;width:1px;height:1px;overflow:hidden';document.body.appendChild(node)}
   try{window.turnstile.render(node,{sitekey:TURNSTILE_SITE_KEY,size:'invisible',appearance:'interaction-only',callback:async token=>{try{const r=await api('verify-visit',{turnstile_token:token,visitor_token:visitorToken()});if(!r.verification_ticket)throw new Error('Verification could not be completed.');safeWrite(VISIT_TICKET_KEY,JSON.stringify({ticket:r.verification_ticket,expiresAt:Date.now()+Number(r.expires_in||43200)*1000}));finish(null,r.verification_ticket)}catch(e){finish(e)}},'error-callback':()=>finish(new Error('Verification failed. Please retry.')),'expired-callback':()=>finish(new Error('Verification expired. Please retry.'))})}catch(e){finish(e)}
  }
  if(window.turnstile)renderWidget();
  else{
   window.addEventListener('turnstile-ready',renderWidget,{once:true});
   let script=document.querySelector('script[data-turnstile-loader]');
   if(!script){
    script=document.createElement('script');
    script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?onload=onTurnstileLoad&render=explicit';
    script.async=true;script.defer=true;script.dataset.turnstileLoader='true';
    script.onerror=()=>finish(new Error('Secure verification could not load. Please retry.'));
    document.head.appendChild(script);
   }
  }
 }).finally(()=>{visitTicketPromise=null});return visitTicketPromise;
}

async function api(action,data={},token=null){
 let bearer=token||API_KEY;const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000);
 const send=()=>fetch(API_URL,{method:'POST',cache:'no-store',credentials:'omit',signal:controller.signal,headers:{'Content-Type':'application/json',...(action==='rating-summary'||action==='rating-summaries'?{'x-region':'ap-southeast-1'}:{}),'apikey':API_KEY,'Authorization':'Bearer '+bearer},body:JSON.stringify({action,...data})});
 try{
  let res=await send();
  if(res.status===401&&token&&adminSession?.refresh_token){
   try{await refreshAdminSessionIfNeeded(true);bearer=adminSession.access_token;res=await send()}
   catch{setAdminStore(null);throw new Error('Admin session expired. Please sign in again.')}
  }
  let json={};try{json=await res.json()}catch{}
  if(!res.ok||json.success===false)throw new Error(json.error||'Request failed ('+res.status+')');
  return json;
 }catch(error){
  if(error.name==='AbortError')throw new Error('The ratings server took too long to respond. Please retry.');
  throw error;
 }finally{clearTimeout(timer)}
}

async function loadMessages(force=false){
 if(!force&&Date.now()-messageFetchedAt<18000)return;
 if(messagePromise)return messagePromise;
 messagePromise=api('visitor-messages',{visitor_token:visitorToken()}).then(r=>{
  messages=Array.isArray(r.messages)?r.messages:[];
  messageReadIds=Array.isArray(r.read_ids)?r.read_ids:[];
  messageFetchedAt=Date.now();
  safeWrite('tu_v2_public_messages',JSON.stringify({savedAt:messageFetchedAt,messages,read_ids:messageReadIds}));
  updateMessageUI();
 }).catch(()=>{
  if(!messages.length){try{const c=JSON.parse(safeRead('tu_v2_public_messages')||'null');if(c&&Date.now()-c.savedAt<86400000){messages=Array.isArray(c.messages)?c.messages:[];messageReadIds=Array.isArray(c.read_ids)?c.read_ids:[]}}catch{}}
  updateMessageUI();
 }).finally(()=>{messagePromise=null});
 return messagePromise;
}

async function loadPublic(force=false){
 if(!force&&publicDataLoaded)return false;
 if(publicDataPromise){
  if(force)return publicDataPromise.then(changed=>changed||loadPublic(true));
  return publicDataPromise;
 }
 connectionIssue='';
 publicDataPromise=(async()=>{
  try{
   const result=await api('public-data');
   const nextSchedules=Array.isArray(result.schedule)?result.schedule:[];
   const nextEvents=Array.isArray(result.events)?result.events:[];
   const nextCopy={...DEFAULT_HOMEPAGE_COPY,...(result.homepage_copy||{})};
   const changed=JSON.stringify({schedules,events,homepageCopy})!==JSON.stringify({schedules:nextSchedules,events:nextEvents,homepageCopy:nextCopy});
   schedules=nextSchedules;
   events=nextEvents;
   homepageCopy=nextCopy;
   publicDataLoaded=true;
   savePublicCache();
   return changed;
  }catch{
   const changed=connectionIssue!=='Live data is temporarily unavailable. Please retry.';
   connectionIssue='Live data is temporarily unavailable. Please retry.';
   return changed;
  }finally{
   publicDataPromise=null;
  }
 })();
 return publicDataPromise;
}
let homepageRealtimeClient=null,homepageRealtimeChannel=null,publicSiteRealtimeChannel=null,supabaseLoading=false;
function startHomepageRealtime(){
 if(homepageRealtimeChannel||supabaseLoading)return;
 if(!window.supabase?.createClient){
  supabaseLoading=true;
  const script=document.createElement('script');
  script.src='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.57.4/dist/umd/supabase.js';
  script.async=true;
  script.onload=()=>{supabaseLoading=false;startHomepageRealtime()};
  script.onerror=()=>{supabaseLoading=false};
  document.head.appendChild(script);
  return;
 }
 try{
  homepageRealtimeClient=window.supabase.createClient(SUPABASE_URL,API_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
  homepageRealtimeChannel=homepageRealtimeClient.channel('homepage-copy')
   .on('broadcast',{event:'homepage_copy_updated'},({payload})=>{
    const next=payload?.homepage_copy;
    if(!next||typeof next.title!=='string'||typeof next.description!=='string'||typeof next.eyebrow!=='string')return;
    const updated={...DEFAULT_HOMEPAGE_COPY,...next};
    if(JSON.stringify(updated)===JSON.stringify(homepageCopy))return;
    homepageCopy=updated;
    savePublicCache();
    if(state.page==='home')renderHome();
   })
   .subscribe();
  publicSiteRealtimeChannel=homepageRealtimeClient.channel('public-site')
   .on('broadcast',{event:'public_data_updated'},async()=>{
    const changed=await loadPublic(true);
    if(changed&&['home','category','overall'].includes(state.page))render();
    else if(state.page==='rate')refreshRateMeter();
   })
   .on('broadcast',{event:'public_messages_updated'},()=>loadMessages(true))
   .on('broadcast',{event:'rating_updated'},({payload})=>{
    if(!payload||typeof payload.meal!=='string'||typeof payload.category!=='string')return;
    const key=payload.event_id?'event_'+payload.event_id:[payload.rating_date,payload.meal,payload.category].join('_');
    summaryCache.delete(key);
    try{localStorage.removeItem('tu_v2_summary_'+key)}catch{}
    if(state.page==='overall'){
     if(overallRefresh)overallRefresh();
     else render();
    }else if(state.page==='rate'){
     const current=sessionFor(state.day,state.meal,state.category);
     if(sessionKey(current)===key)refreshRateMeter();
    }
   })
   .subscribe();
 }catch(error){console.warn('Public live updates unavailable:',error);homepageRealtimeChannel=null;publicSiteRealtimeChannel=null}
}
function schedule(day,meal){return schedules.find(x=>Number(x.weekday)===day&&x.meal===meal)||null}
function eventsFor(day,meal){const date=dateFor(day);return events.filter(e=>e.event_date===date&&e.meal===meal)}
function categoryOptions(day,meal){
 if(meal==='breakfast'||meal==='lunch')return ['all',...eventsFor(day,meal).map(e=>e.category)].filter((x,i,a)=>a.indexOf(x)===i);
 const s=schedule(day,meal),base=[];
 if(s?.veg_enabled)base.push('veg');
 if(s?.nonveg_enabled)base.push('nonveg');
 return [...new Set([...base,...eventsFor(day,meal).map(e=>e.category)])];
}
function sessionFor(day,meal,category){
 const event=eventsFor(day,meal).find(e=>e.category===category);
 return {rating_date:dateFor(day),meal,category,event_id:event?.id||null,event_name:event?.event_name||''};
}
function sessionKey(s){return s.event_id?'event_'+s.event_id:[s.rating_date,s.meal,s.category].join('_')}
function editRecord(s){try{return JSON.parse(safeRead('tu_v2_edit_'+sessionKey(s))||'null')}catch{return null}}
function saveEditRecord(s,r){safeWrite('tu_v2_edit_'+sessionKey(s),JSON.stringify(r))}
function counts(summary){return [summary?.very_bad,summary?.bad,summary?.good,summary?.very_good].map(n=>Math.max(0,Math.floor(Number(n)||0)))}
function total(c){return c.reduce((a,b)=>a+b,0)}
function dataFromCounts(c){return {counts:c,total:total(c)}}
function sumSummaries(arr){const c=[0,0,0,0];arr.forEach(s=>counts(s).forEach((n,i)=>c[i]+=n));return {total_ratings:total(c),very_bad:c[0],bad:c[1],good:c[2],very_good:c[3]}}
async function getSummary(s,force=false){
 const key=sessionKey(s),cached=summaryCache.get(key);
 if(!cached){try{const disk=JSON.parse(safeRead('tu_v2_summary_'+key)||'null');if(disk?.value)summaryCache.set(key,disk)}catch{}}
 const current=summaryCache.get(key);
 if(summaryRequests.has(key))return summaryRequests.get(key);
 if(!force&&current&&Date.now()-current.at<8000)return current.value;
 const payload=s.event_id?{event_id:s.event_id}:{rating_date:s.rating_date,meal:s.meal,category:s.category};
 const request=api('rating-summary',payload).then(r=>{
  const value=r.summary||{total_ratings:0,very_bad:0,bad:0,good:0,very_good:0};
  const entry={at:Date.now(),value};summaryCache.set(key,entry);safeWrite('tu_v2_summary_'+key,JSON.stringify(entry));return value;
 }).finally(()=>{if(summaryRequests.get(key)===request)summaryRequests.delete(key)});
 summaryRequests.set(key,request);return request;
}
function prefetchDailySummaries(){
 const date=dateFor(state.day);
 const sessions=[
  {rating_date:date,meal:'breakfast',category:'all',event_id:null},
  {rating_date:date,meal:'lunch',category:'all',event_id:null},
  {rating_date:date,meal:'dinner',category:'veg',event_id:null},
  {rating_date:date,meal:'dinner',category:'nonveg',event_id:null},
  ...events.filter(e=>e.event_date===date).map(e=>({event_id:e.id}))
 ];
 const key=sessions.map(sessionKey).join('|');
 if(summaryPrefetchKey===key&&summaryPrefetchPromise)return summaryPrefetchPromise;
 summaryPrefetchKey=key;
 // Start fetching while the visitor is still on the homepage.
 summaryPrefetchPromise=getSummaries(sessions,true).catch(()=>[]);
 return summaryPrefetchPromise;
}

async function getSummaries(sessions,force=false){
 const values=new Array(sessions.length),missing=[];
 sessions.forEach((s,i)=>{
  const key=sessionKey(s),pending=summaryRequests.get(key);
  if(pending){values[i]=pending;return}
  let cached=summaryCache.get(key);
  if(!cached){try{const disk=JSON.parse(safeRead('tu_v2_summary_'+key)||'null');if(disk?.value){cached=disk;summaryCache.set(key,disk)}}catch{}}
  if(!force&&cached&&Date.now()-cached.at<8000){values[i]=cached.value;return}
  missing.push({i,s,key});
 });
 if(missing.length){
  let batchWorked=false;
  try{
   const response=await api('rating-summaries',{sessions:missing.map(({s})=>s.event_id?{event_id:s.event_id}:{rating_date:s.rating_date,meal:s.meal,category:s.category})});
   const rows=Array.isArray(response.summaries)?response.summaries:[];
   if(response.success===true&&rows.length===missing.length){
    missing.forEach(({i,key},j)=>{
     const item=rows[j];
     if(item?.success){
      const value=item.summary||{total_ratings:0,very_bad:0,bad:0,good:0,very_good:0};
      values[i]=value;
      const entry={at:Date.now(),value};summaryCache.set(key,entry);
      safeWrite('tu_v2_summary_'+key,JSON.stringify(entry));
     }else values[i]=null;
    });
    batchWorked=true;
   }
  }catch{}
  // Compatibility fallback: an unavailable or malformed batch must never blank
  // the entire Overall page when the single-summary endpoint is still healthy.
  if(!batchWorked||missing.some(({i})=>!values[i])){
   const retry=missing.filter(({i})=>!values[i]);
   const recovered=await Promise.allSettled(retry.map(({s})=>getSummary(s,true)));
   recovered.forEach((result,j)=>{
    const index=retry[j].i;
    values[index]=result.status==='fulfilled'?result.value:null;
   });
  }
 }
 return Promise.all(values.map(async value=>{try{return await value}catch{return null}}));
}

function paintMeter(panel,summary){
 if(!panel?.isConnected)return;
 const holder=document.createElement('div');
 holder.innerHTML=meter({counts:counts(summary)},'Taste');
 const fresh=holder.querySelector('.meter-layout'),current=panel.querySelector('.meter-layout');
 if(!fresh||!current){if(fresh)panel.innerHTML=holder.innerHTML;return}
 const oldPaths=current.querySelectorAll('.meter-segment');
 const nextPaths=fresh.querySelectorAll('.meter-segment');
 const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
 const animations=[];
 nextPaths.forEach((next,i)=>{
  const old=oldPaths[i];
  const targetStart=Number(next.getAttribute('data-start')||180);
  const targetEnd=Number(next.getAttribute('data-end')||180);
  const fromStart=Number(old?.getAttribute('data-start')??targetStart);
  const fromEnd=Number(old?.getAttribute('data-end')??targetEnd);
  next.setAttribute('data-start',String(fromStart));
  next.setAttribute('data-end',String(fromEnd));
  next.setAttribute('d',meterArcPath(fromStart,fromEnd));
  animations.push({node:next,fromStart,fromEnd,targetStart,targetEnd,targetD:meterArcPath(targetStart,targetEnd)});
 });
 current.replaceWith(fresh);
 const duration=460;
 animations.forEach(({node,fromStart,fromEnd,targetStart,targetEnd,targetD})=>{
  if(reduced||typeof requestAnimationFrame!=='function'){
   node.setAttribute('d',targetD);node.setAttribute('data-start',String(targetStart));node.setAttribute('data-end',String(targetEnd));return;
  }
  const started=performance.now();
  const animate=now=>{
   if(!node.isConnected)return;
   const progress=Math.min(1,(now-started)/duration);
   const eased=1-Math.pow(1-progress,3);
   const a=fromStart+(targetStart-fromStart)*eased;
   const b=fromEnd+(targetEnd-fromEnd)*eased;
   node.setAttribute('d',meterArcPath(a,b));
   node.setAttribute('data-start',String(a));node.setAttribute('data-end',String(b));
   if(progress<1)requestAnimationFrame(animate);
   else{node.setAttribute('d',targetD);node.setAttribute('data-start',String(targetStart));node.setAttribute('data-end',String(targetEnd))}
  };
  requestAnimationFrame(animate);
 });
}

function setTheme(){document.body.className=state.page==='rate'?'cosmic':state.page==='overall'?'aurora':''}
let historyDepth=0;
function snap(){return {tuRatings:true,page:state.page,day:state.day,meal:state.meal,category:state.category,depth:historyDepth}}
function go(p){state.page=p;historyDepth++;try{history.pushState(snap(),'',p==='admin'?ADMIN_HASH:'#'+p)}catch{historyDepth=Math.max(0,historyDepth-1)}render()}
function back(fallback){if(historyDepth>0){history.back();return}state.page=fallback||'home';render()}
window.addEventListener('popstate',e=>{
 if(e.state?.tuRatings){state.page=e.state.page||'home';state.day=e.state.day??state.day;state.meal=e.state.meal||'';state.category=e.state.category||'';historyDepth=Math.max(0,e.state.depth||0)}
 else{state.page='home';state.meal='';state.category='';historyDepth=0}
 render();
});
function dayNav(){
 return '<nav class="days" aria-label="Choose weekday">'+DAYS.map((d,i)=>'<button type="button" class="day '+(i===state.day?'active':'')+'" data-day="'+i+'" aria-pressed="'+(i===state.day?'true':'false')+'">'+d.slice(0,3)+'</button>').join('')+'</nav>';
}
function bindDays(){
 app.querySelectorAll('[data-day]').forEach(b=>b.onclick=()=>{state.day=Number(b.dataset.day);render()});

}
function bindBack(fallback){const b=document.getElementById('back');if(b)b.onclick=()=>back(fallback)}
function resultCard(title,subtitle,summary,key){
 const c=Array.isArray(summary?.counts)?summary.counts:counts(summary);
 return '<section class="panel result-card" data-result-card="'+esc(key||'')+'"><div class="result-heading"><div><h2>'+esc(title)+'</h2><p>'+esc(subtitle)+'</p></div><span class="pill">'+total(c)+' ratings</span></div>'+meter({counts:c},title)+'</section>';
}
function renderHome(){
 setTheme();
 app.innerHTML='<section class="hero"><div class="kicker">'+esc(homepageCopy.eyebrow)+'</div><h1>'+esc(homepageCopy.title)+'</h1><p>'+esc(homepageCopy.description)+'</p></section><div id="announcementSlot"></div>'+dayNav()+
 '<div class="grid"><button class="tile" data-meal="breakfast"><span class="emoji">☀️</span><span><strong>Breakfast</strong><small>Rate & view results</small></span></button><button class="tile" data-meal="lunch"><span class="emoji">🥗</span><span><strong>Lunch</strong><small>Rate & view results</small></span></button><button class="tile" data-meal="dinner"><span class="emoji">🌙</span><span><strong>Dinner</strong><small>Veg / Non-Veg</small></span></button><button class="tile results" id="overall"><span class="emoji">✦</span><span><strong>Overall Ratings</strong><small>Five daily result meters</small></span></button></div>'+(connectionIssue?'<div class="empty connection-warning" role="status">'+esc(connectionIssue)+' <button class="secondary" id="retryPublic">Retry</button></div>':'<div class="notice live-note">Live community ratings</div>');
 bindDays();updateMessageUI();
 app.querySelectorAll('[data-meal]').forEach(b=>b.onclick=()=>{state.meal=b.dataset.meal;const cats=categoryOptions(state.day,state.meal);if(state.meal==='dinner')go('category');else{state.category=cats[0]||'all';go('rate')}});
 document.getElementById('overall').onclick=()=>go('overall');const retry=document.getElementById('retryPublic');if(retry)retry.onclick=()=>{retry.disabled=true;retry.textContent='Retrying…';loadPublic().then(render).catch(()=>render())};
}
function renderCategory(){
 setTheme();const cats=categoryOptions(state.day,'dinner');
 app.innerHTML='<button class="back" id="back">← All meals</button><div class="kicker">'+DAYS[state.day]+' · DINNER</div><h1>Choose dinner type.</h1><div class="choicegrid">'+(cats.map(c=>'<button class="choice" data-cat="'+esc(c)+'"><span>'+(c==='veg'?'🥬':'🍗')+'</span><h3>'+(c==='veg'?'Veg':'Non-Veg')+'</h3><small>Open rating page</small></button>').join('')||'<div class="empty">No dinner options scheduled for this weekday.</div>')+'</div>';
 bindBack('home');app.querySelectorAll('[data-cat]').forEach(b=>b.onclick=()=>{state.category=b.dataset.cat;go('rate')});
}
async function renderRate(){
 setTheme();const id=++pageVersion,s=sessionFor(state.day,state.meal,state.category);let saved=editRecord(s);
 let cachedSummary=summaryCache.get(sessionKey(s));
  if(!cachedSummary){try{cachedSummary=JSON.parse(safeRead('tu_v2_summary_'+sessionKey(s))||'null');if(cachedSummary?.value)summaryCache.set(sessionKey(s),cachedSummary)}catch{}}
  let liveCounts=counts(cachedSummary?.value||{});
 const meterPanel='<section class="panel" id="liveMeter"><div class="row"><div><h2>Taste</h2><p>How did it taste?</p></div><span class="pill">LIVE METER</span></div>'+meter({counts:liveCounts},'Taste')+'</section>';
 const head='<button class="back" id="back">← '+(state.meal==='dinner'?'Dinner options':'All meals')+'</button><div class="kicker">'+DAYS[state.day]+' · '+state.meal.toUpperCase()+' '+(state.meal==='dinner'?state.category.toUpperCase():'')+'</div><h1>Rate your meal.</h1>';
 let savedRecord=saved;
 const existing=Number(savedRecord?.taste_rating)||0,reviewText=savedRecord?.review||'';
  const savedNotice=savedRecord?'<section class="panel edit-saved" id="savedNotice"><div class="row"><div><h2>Your rating is saved</h2><p>You can change your choice or review at any time from this device.</p></div><span class="pill">SAVED</span></div><button class="secondary edit-trigger" id="editToggle" type="button">✎ Edit my rating</button></section>':'';
  app.innerHTML=head+meterPanel+savedNotice+'<section class="panel" id="votePanel" '+(savedRecord?'hidden':'')+'><h2>'+(savedRecord?'Edit your rating':'Submit your rating')+'</h2><p>Choose one of the four options.</p><form id="vote"><div class="rating"><b>Taste</b><div class="rating-buttons">'+LEVELS.map((x,i)=>'<button type="button" class="rate '+(existing===i+1?'selected':'')+'" data-v="'+(i+1)+'">'+x+'</button>').join('')+'</div></div><div class="review-box"><h3>Write a Review</h3><textarea id="reviewText" maxlength="500" rows="4" placeholder="Write your review here...">'+esc(reviewText)+'</textarea><div class="review-meta"><span class="notice">Optional · Anonymous</span><span class="notice" id="reviewCount">'+reviewText.length+'/500</span></div></div><div class="row" style="margin-top:15px"><span class="notice">Edit access is private and saved on this device.</span><button type="button" class="primary" id="send" '+(!existing?'disabled':'')+'>'+(savedRecord?'Update my rating':'Post rating')+'</button></div><div id="message" class="notice" role="status" style="margin-top:10px"></div></form></section>';
  const bindEditToggle=()=>{const toggle=document.getElementById('editToggle');if(toggle)toggle.onclick=()=>{document.getElementById('votePanel').hidden=false;toggle.hidden=true;};};
  bindEditToggle();
 bindBack(state.meal==='dinner'?'category':'home');
 let chosen=existing;const review=document.getElementById('reviewText');
 review.oninput=()=>document.getElementById('reviewCount').textContent=review.value.length+'/500';
 app.querySelectorAll('.rate').forEach(b=>{b.setAttribute('aria-pressed',String(Number(b.dataset.v)===chosen));b.onclick=()=>{chosen=Number(b.dataset.v);app.querySelectorAll('.rate').forEach(x=>{const selected=x===b;x.classList.toggle('selected',selected);x.setAttribute('aria-pressed',String(selected))});document.getElementById('send').disabled=false}});
 document.getElementById('vote').onsubmit=e=>e.preventDefault();
  document.getElementById('send').addEventListener('click',async()=>{if(!chosen)return;
  const btn=document.getElementById('send'),msg=document.getElementById('message');btn.disabled=true;btn.textContent=savedRecord?'Updating…':'Posting…';
  const beforeCounts=liveCounts.slice(),previous=Number(savedRecord?.taste_rating)||0;
  if(previous>0)liveCounts[previous-1]=Math.max(0,liveCounts[previous-1]-1);
  liveCounts[chosen-1]++;
  const optimisticSummary={total_ratings:total(liveCounts),very_bad:liveCounts[0],bad:liveCounts[1],good:liveCounts[2],very_good:liveCounts[3]};
  paintMeter(app.querySelector('#liveMeter'),optimisticSummary);
  try{
   const reviewValue=review.value.trim();
   let nextRecord,serverSummary=null;
    if(savedRecord?.edit_token){
     const verification_ticket=await ensureVisitTicket();
     const result=await api('edit-rating',{edit_token:savedRecord.edit_token,taste_rating:chosen,review:reviewValue,verification_ticket,visitor_token:visitorToken()});
     serverSummary=result.summary||null;
     nextRecord={...savedRecord,taste_rating:chosen,review:reviewValue};
    }else{
     const verification_ticket=await ensureVisitTicket();
     const result=await api('submit-rating',{visitor_token:visitorToken(),rating_date:s.rating_date,meal:s.meal,category:s.category,taste_rating:chosen,review:reviewValue,event_id:s.event_id||undefined,verification_ticket});
     serverSummary=result.summary||null;
     nextRecord={edit_token:result.edit_token,taste_rating:chosen,review:reviewValue};
    }
    saveEditRecord(s,nextRecord);savedRecord=nextRecord;
    if(serverSummary)liveCounts=counts(serverSummary);
    const nextSummary=serverSummary||{total_ratings:total(liveCounts),very_bad:liveCounts[0],bad:liveCounts[1],good:liveCounts[2],very_good:liveCounts[3]};
    summaryCache.set(sessionKey(s),{at:Date.now(),value:nextSummary});
    safeWrite('tu_v2_summary_'+sessionKey(s),JSON.stringify({at:Date.now(),value:nextSummary}));
    paintMeter(app.querySelector('#liveMeter'),nextSummary);
   const summaryKey=sessionKey(s);
   summaryRequests.delete(summaryKey);
   // Keep the optimistic meter update immediate. The normal live refresh
   // reconciles it with the server shortly, avoiding a second request per vote.
   msg.textContent='Saved — your rating meter has been updated.';
   btn.textContent='Update my rating';btn.disabled=false;
  }catch(err){liveCounts=beforeCounts;paintMeter(app.querySelector('#liveMeter'),{total_ratings:total(liveCounts),very_bad:liveCounts[0],bad:liveCounts[1],good:liveCounts[2],very_good:liveCounts[3]});msg.textContent=err.message||'Unable to submit rating.';btn.disabled=false;btn.textContent=savedRecord?'Update rating':'Post'}
 });
 // Show the form immediately; refresh only the meter after the live summary arrives.
 getSummary(s,false).then(summary=>{
  if(id!==pageVersion)return;
  liveCounts=counts(summary);
  paintMeter(app.querySelector('#liveMeter'),summary);
 }).catch(()=>{
  const panel=app.querySelector('#liveMeter');
  if(panel&&!panel.querySelector('.meter'))panel.innerHTML='<div class="notice">Live ratings could not be loaded. Your rating form is still available.</div>';
 });
}
async function renderOverall(){
 setTheme();const id=++pageVersion;
 const heading='<div class="kicker">THE UNKNOWN · RESULTS</div><h1>Overall Ratings</h1><p>Community ratings for the selected weekday.</p>';
 app.innerHTML='<button class="back" id="back">← Home</button>'+heading+dayNav()+'<div class="empty">Preparing live results…</div>';
 bindBack('home');bindDays();
 // Render from the locally cached menu immediately; refresh menu metadata in the background.
 if(id!==pageVersion||state.page!=='overall')return;
 loadPublic().then(changed=>{
  if(changed&&id===pageVersion&&state.page==='overall')renderOverall();
 }).catch(()=>{});
 const date=dateFor(state.day);
 const regular=[
  {rating_date:date,meal:'breakfast',category:'all',event_id:null},
  {rating_date:date,meal:'lunch',category:'all',event_id:null},
  {rating_date:date,meal:'dinner',category:'veg',event_id:null},
  {rating_date:date,meal:'dinner',category:'nonveg',event_id:null}
 ];
 const dayEvents=events.filter(e=>e.event_date===date);
 const sessions=[...regular,...dayEvents.map(e=>({event_id:e.id}))];
 const results=sessions.map(()=>({total_ratings:0,very_bad:0,bad:0,good:0,very_good:0}));
 const groups={breakfast:[0],lunch:[1],veg:[2],nonveg:[3],overall:sessions.map((_,i)=>i)};
 dayEvents.forEach((event,i)=>{
  const index=i+4;
  if(event.meal==='breakfast')groups.breakfast.push(index);
  else if(event.meal==='lunch')groups.lunch.push(index);
  else if(event.meal==='dinner'&&event.category==='veg')groups.veg.push(index);
  else if(event.meal==='dinner'&&event.category==='nonveg')groups.nonveg.push(index);
 });
 // Paint any saved summaries immediately, even if they are stale; live data refreshes below.
 sessions.forEach((session,i)=>{
  const key=sessionKey(session);
  let entry=summaryCache.get(key);
  if(!entry){try{entry=JSON.parse(safeRead('tu_v2_summary_'+key)||'null');if(entry?.value)summaryCache.set(key,entry)}catch{}}
  if(entry?.value)results[i]=entry.value;
 });
 const sumGroup=key=>sumSummaries(groups[key].map(i=>results[i]));
 const paintCard=key=>{
  const panel=app.querySelector('[data-result-card="'+key+'"]');
  if(!panel)return;
  const summary=sumGroup(key);
  paintMeter(panel,summary);
  const pill=panel.querySelector('.pill');
  if(pill)pill.textContent=summary.total_ratings+' ratings';
 };
 const paintCards=()=>['overall','veg','nonveg','lunch','breakfast'].forEach(paintCard);
 const setStatus=failed=>{
  const node=document.getElementById('resultsStatus');if(!node)return;
  const messages=[];
  if(failed)messages.push(failed+' result '+(failed===1?'request':'requests')+' could not be loaded. Other meters remain available.');
  if(connectionIssue)messages.push('Menu and event details could not be refreshed.');
  node.innerHTML=messages.length?'<span>'+messages.join(' ')+'</span> <button type="button" class="secondary" id="retryResults">Retry</button>':'';
  const retry=document.getElementById('retryResults');
  if(retry)retry.onclick=async()=>{
   retry.disabled=true;retry.textContent='Retrying…';
   summaryCache.clear();summaryRequests.clear();
   sessions.forEach(session=>{try{localStorage.removeItem('tu_v2_summary_'+sessionKey(session))}catch{}});
   publicDataLoaded=false;
   await loadPublic();
   renderOverall();
  };
 };
 const zero={total_ratings:0,very_bad:0,bad:0,good:0,very_good:0};
 app.innerHTML='<button class="back" id="back">← Home</button>'+heading+dayNav()+
 '<div class="results-summary"><span class="results-day">'+DAYS[state.day]+'</span><span> · Selected menu day</span></div>'+
 '<div id="resultsStatus" class="results-status" role="status" aria-live="polite"></div>'+
 '<div class="results-grid">'+
 resultCard('Overall Experience','All meals and dinner categories',zero,'overall')+
 resultCard('Dinner · Veg','Vegetarian dinner',zero,'veg')+
 resultCard('Dinner · Non-Veg','Non-vegetarian dinner',zero,'nonveg')+
 resultCard('Lunch Overall','Lunch ratings',zero,'lunch')+
 resultCard('Breakfast Overall','Breakfast ratings',zero,'breakfast')+
 '</div>';
 bindBack('home');bindDays();paintCards();
 // Revalidate saved values against the server without delaying the first visible meters.
 const prefetchKey=sessions.map(sessionKey).join('|');
 const loaded=await (summaryPrefetchKey===prefetchKey&&summaryPrefetchPromise
  ?summaryPrefetchPromise
  :getSummaries(sessions,true));
 if(id!==pageVersion||state.page!=='overall')return;
 loaded.forEach((summary,i)=>{if(summary)results[i]=summary});
 paintCards();
 setStatus(loaded.filter(x=>!x).length);
 let refreshing=false;
 overallRefresh=async()=>{
  if(refreshing||id!==pageVersion||state.page!=='overall')return;
  refreshing=true;
  try{
   const refreshed=await getSummaries(sessions,true);
   if(id!==pageVersion||state.page!=='overall')return;
   refreshed.forEach((summary,i)=>{if(summary)results[i]=summary});
   paintCards();
   setStatus(refreshed.filter(x=>!x).length);
  }finally{refreshing=false}
 };
}
async function verifyAdmin(){
 if(!adminSession?.access_token)return false;
 try{if(!await refreshAdminSessionIfNeeded()){setAdminStore(null);return false}const r=await api('admin-check',{},adminSession.access_token);if(!r.is_admin){setAdminStore(null);return false}return true}
 catch{setAdminStore(null);return false}
}
function renderAdminLogin(error=''){
 setTheme();
 app.innerHTML='<button class="back" id="back">← Home</button><div class="kicker">SECURE ADMINISTRATION</div><h1>Admin sign in.</h1><section class="panel"><p>Use the administrator account created in Supabase Authentication.</p><form id="adminLogin"><label>Email</label><input class="field" id="adminEmail" type="email" autocomplete="username" required><label style="display:block;margin-top:12px">Password</label><input class="field" id="adminPassword" type="password" autocomplete="current-password" required><button class="primary" id="loginButton" style="margin-top:15px">Sign in</button><p id="loginError" class="notice" role="alert" style="margin-top:12px">'+esc(error)+'</p></form></section>';
 bindBack('home');
 document.getElementById('adminLogin').onsubmit=async e=>{
  e.preventDefault();const btn=document.getElementById('loginButton'),errorNode=document.getElementById('loginError');btn.disabled=true;btn.textContent='Signing in…';
  try{
   const res=await fetch(AUTH_URL+'/token?grant_type=password',{method:'POST',headers:{'Content-Type':'application/json','apikey':API_KEY},body:JSON.stringify({email:document.getElementById('adminEmail').value.trim(),password:document.getElementById('adminPassword').value})});
   const session=await res.json();if(!res.ok)throw new Error(session.msg||session.message||'Sign in failed');
   setAdminStore(session);if(!await verifyAdmin())throw new Error('This account is not on the administrator allow-list.');
   await renderAdmin();
  }catch(error){setAdminStore(null);errorNode.textContent=error.message||'Unable to sign in';btn.disabled=false;btn.textContent='Sign in'}
 };
}
function timeValue(v){return String(v||'').slice(0,5)}
async function renderAdmin(){
 setTheme();const ok=await verifyAdmin();if(!ok){renderAdminLogin();return}
 const id=++pageVersion;app.innerHTML='<div class="kicker">SECURE ADMINISTRATION</div><h1>Admin studio</h1><div class="empty">Loading admin workspace…</div>';
 let data,s,e,dash,msgs,audit;
 try{data=await api('admin-data',{},adminSession.access_token);s={schedule:data.schedule||[]};e={events:data.events||[]};dash={stats:data.stats||{}};msgs={messages:data.messages||[]};audit={logs:data.logs||[]}}
 catch(err){app.innerHTML='<div class="empty">'+esc(err.message)+'</div><button class="secondary" id="adminRetry">Retry</button>';document.getElementById('adminRetry').onclick=renderAdmin;return}
 if(id!==pageVersion)return;schedules=s.schedule||[];events=e.events||[];homepageCopy={...DEFAULT_HOMEPAGE_COPY,...(data.homepage_copy||{})};let messageRows=msgs.messages||[];const stats=dash.stats||{};
 let scheduleDay=currentBishkek().weekday,scheduleMeal='breakfast';
 const scheduleDefaults=(d,m)=>({weekday:d,meal:m,opens_at:'07:00:00',closes_at:'10:00:00',veg_enabled:true,nonveg_enabled:false});
 const selectedSchedule=()=>schedules.find(x=>Number(x.weekday)===scheduleDay&&x.meal===scheduleMeal)||scheduleDefaults(scheduleDay,scheduleMeal);
 const scheduleFields='<div class="schedule-picker"><label for="scheduleDaySelect">Day</label><select class="field" id="scheduleDaySelect">'+DAYS.map((day,d)=>'<option value="'+d+'" '+(d===scheduleDay?'selected':'')+'>'+day+'</option>').join('')+'</select><label>Meal</label><div class="schedule-meal-picker">'+MEALS.map(m=>'<button type="button" class="schedule-meal '+(m===scheduleMeal?'active':'')+'" data-schedule-meal="'+m+'">'+m[0].toUpperCase()+m.slice(1)+'</button>').join('')+'</div></div><div id="scheduleEditor"></div>';
 const renderEvents=()=>events.map(ev=>'<article class="admin-list-item"><div><strong>'+esc(ev.event_name||ev.meal)+'</strong><p>'+esc(ev.event_date)+' · '+esc(ev.meal)+' · '+esc(ev.category)+' · '+esc(timeValue(ev.opens_at))+'–'+esc(timeValue(ev.closes_at))+'</p><span class="status-chip '+(ev.active?'is-live':'')+'">'+(ev.active?'Active':'Inactive')+'</span></div><div class="admin-item-actions"><button class="secondary" data-event-edit="'+esc(ev.id)+'">Edit</button>'+(ev.active?'<button class="secondary danger-action" data-event-delete="'+esc(ev.id)+'">Deactivate</button>':'<button class="secondary" data-event-reactivate="'+esc(ev.id)+'">Reactivate</button>')+'</div></article>').join('')||'<div class="empty">No event sessions yet.</div>';
 const messageStatus=m=>{if(m.expires_at&&new Date(m.expires_at).getTime()<=Date.now())return 'Expired';if(m.status==='scheduled'&&new Date(m.publish_at).getTime()<=Date.now())return 'Published';return m.status[0].toUpperCase()+m.status.slice(1)};
 const renderMessages=filter=>messageRows.filter(m=>filter==='all'||(filter==='expired'?m.expires_at&&new Date(m.expires_at).getTime()<=Date.now():m.status===filter)).map(m=>'<article class="admin-list-item"><div><div class="admin-message-title"><strong>'+esc(m.title)+'</strong>'+(m.is_pinned?'<span class="status-chip">Pinned</span>':'')+(m.is_urgent?'<span class="status-chip is-urgent">Urgent</span>':'')+'</div><p>'+esc(m.message_type)+' · Publishes '+esc(messageTime(m.publish_at))+(m.expires_at?' · Expires '+esc(messageTime(m.expires_at)):'')+'</p><span class="status-chip '+(messageStatus(m)==='Published'?'is-live':'')+'">'+esc(messageStatus(m))+'</span></div><div class="admin-item-actions"><button class="secondary" data-message-edit="'+esc(m.id)+'">Edit</button>'+(m.status==='published'||m.status==='scheduled'?'<button class="secondary" data-message-unpublish="'+esc(m.id)+'">Unpublish</button>':'')+'<button class="secondary danger-action" data-message-delete="'+esc(m.id)+'">Delete</button></div></article>').join('')||'<div class="empty">No messages in this view.</div>';
 const auditRatingName=v=>({1:'Very Bad',2:'Bad',3:'Good',4:'Very Good'})[Number(v)]||'Unknown';
 const auditSummary=x=>{const d=x.details||{};if(x.action==='rating.corrected')return 'Rating changed: '+auditRatingName(d.before?.taste_rating)+' → '+auditRatingName(d.after?.taste_rating)+(d.rating_date?' · Menu date '+String(d.rating_date):'')+(d.meal?' · '+String(d.meal):'');if(x.action==='ratings.bulk_deleted')return String(d.deleted_count??d.requested_count??0)+' rating(s) removed';return x.entity_type||'Admin change'};
 const auditDetails=x=>{const d=x.details||{},parts=[];if(x.actor_user_id)parts.push('Admin user: '+String(x.actor_user_id));if(d.reason)parts.push('Reason: '+String(d.reason));if(d.before?.taste_rating!==undefined&&d.after?.taste_rating!==undefined)parts.push('Before: '+auditRatingName(d.before.taste_rating)+' · After: '+auditRatingName(d.after.taste_rating));if(Array.isArray(d.ratings)&&d.ratings.length)parts.push('Removed menu entries: '+d.ratings.map(r=>String(r.rating_date||'')+' '+String(r.meal||'')+' '+auditRatingName(r.taste_rating)).join('; '));if(d.deleted_count!==undefined)parts.push('Deleted: '+d.deleted_count);if(d.requested_count!==undefined)parts.push('Selected: '+d.requested_count);if(d.rating_date)parts.push('Menu date: '+String(d.rating_date));if(d.meal)parts.push('Meal: '+String(d.meal));if(d.category)parts.push('Category: '+String(d.category));return parts};
 const renderAuditRows=(logs,query='')=>(logs||[]).filter(x=>!query||[x.action,x.entity_type,auditSummary(x),...(auditDetails(x)||[])].join(' ').toLowerCase().includes(query.toLowerCase())).map(x=>{const details=auditDetails(x);return '<details class="audit-entry"><summary><span><strong>'+esc(String(x.action||'Admin change').replace(/[._]/g,' '))+'</strong><small>'+esc(auditSummary(x))+'</small></span><time>'+esc(messageTime(x.created_at))+'</time></summary>'+(details.length?'<div class="audit-detail">'+details.map(v=>'<p>'+esc(v)+'</p>').join('')+'</div>':'')+'</details>'}).join('')||'<p class="notice">No matching admin activity.</p>';
 let auditRows=audit.logs||[];
 const audits=renderAuditRows(auditRows);
 const localNow=()=>new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,16);
 let ratingRows=[],ratingTotal=0,ratingPage=0;
 const selectedRatingIds=new Set(),ratingPageSize=50;
 const ratingLabel=value=>["","Very Bad","Bad","Good","Very Good"][Number(value)]||"Unknown";
 const clearPublicSummaryCache=()=>{summaryCache.clear();summaryRequests.clear();try{for(let i=localStorage.length-1;i>=0;i--){const key=localStorage.key(i);if(key&&key.startsWith("tu_v2_summary_"))localStorage.removeItem(key)}}catch{}};
 const updateBulkState=()=>{const count=selectedRatingIds.size,button=document.getElementById("bulkDeleteRatings"),all=document.getElementById("selectAllRatings");if(button){button.disabled=!count;button.textContent=count?"Remove "+count+" selected rating"+(count===1?"":"s"):"Remove selected ratings"}const selectedLabel=document.getElementById("bulkSelectedLabel");if(selectedLabel)selectedLabel.textContent=count?count+" selected":"No ratings selected";if(all){const boxes=document.querySelectorAll("[data-rating-select]");all.checked=boxes.length>0&&Array.from(boxes).every(x=>x.checked);all.indeterminate=boxes.length>0&&Array.from(boxes).some(x=>x.checked)&&!all.checked}};
 const renderRatingRows=()=>{const host=document.getElementById("adminRatingsList");if(!host)return;if(!ratingRows.length){host.innerHTML='<div class="empty">No ratings match these filters.</div>';return}
   host.innerHTML=ratingRows.map(row=>{const menuDate=String(row.rating_date||"").slice(0,10);const dateParts=menuDate.split("-").map(Number);const ratingDay=dateParts.length===3&&dateParts.every(Number.isFinite)?new Date(Date.UTC(dateParts[0],dateParts[1]-1,dateParts[2])).getUTCDay():-1;const dayName=ratingDay>=0?DAYS[ratingDay]:"Unknown day";const mealName=({breakfast:"Breakfast",lunch:"Lunch",dinner:"Dinner"})[String(row.meal||"").toLowerCase()]||"Unknown meal";return '<article class="rating-admin-row"><div class="rating-admin-compact"><label class="checkline"><input type="checkbox" data-rating-select="'+esc(row.id)+'" '+(selectedRatingIds.has(row.id)?'checked':'')+' aria-label="Select rating"></label><div class="rating-admin-main"><strong>'+esc(dayName)+' · '+esc(mealName)+'</strong><small>'+esc(menuDate)+' · '+esc(messageTime(row.created_at))+'</small></div><span class="rating-value rating-value-'+Number(row.taste_rating)+'">'+esc(ratingLabel(row.taste_rating))+'</span></div>'+(row.review?'<p class="rating-admin-review">'+esc(row.review)+'</p>':'')+'<details class="rating-edit-details"><summary>Correct rating / view details</summary><div class="rating-correction"><label>Correct rating</label><select class="field" data-correct-value="'+esc(row.id)+'">'+[1,2,3,4].map(n=>'<option value="'+n+'" '+(Number(row.taste_rating)===n?'selected':'')+'>'+esc(ratingLabel(n))+'</option>').join('')+'</select><button class="secondary" type="button" data-correct-rating="'+esc(row.id)+'">Save correction</button></div><small class="rating-admin-time">Rating ID: '+esc(row.id)+'</small></details></article>'}).join("");
   host.querySelectorAll("[data-rating-select]").forEach(box=>box.onchange=()=>{if(box.checked)selectedRatingIds.add(box.dataset.ratingSelect);else selectedRatingIds.delete(box.dataset.ratingSelect);updateBulkState()});
   host.querySelectorAll("[data-correct-rating]").forEach(button=>button.onclick=async()=>{const id=button.dataset.correctRating,select=host.querySelector('[data-correct-value="'+id+'"]'),value=Number(select?.value);if(![1,2,3,4].includes(value)){alert("Choose a valid rating.");return}if(!confirm("Correct this genuine rating to "+ratingLabel(value)+"? The action will be recorded."))return;button.disabled=true;button.textContent="Saving…";try{await api("admin-correct-rating",{id,taste_rating:value},adminSession.access_token);clearPublicSummaryCache();await loadRatingRows(ratingPage);await refreshAdminAudit();await refreshAdminCount()}catch(err){alert(err.message);button.disabled=false;button.textContent="Save correction"}});
 };
 const loadRatingRows=async(page=0)=>{ratingPage=Math.max(0,page);selectedRatingIds.clear();const host=document.getElementById("adminRatingsList"),count=document.getElementById("ratingResultsCount"),label=document.getElementById("ratingsPageLabel");if(host)host.innerHTML='<div class="empty">Loading ratings…</div>';if(count)count.textContent="Loading…";
   const payload={page:ratingPage,date_from:document.getElementById("ratingDateFrom")?.value||"",date_to:document.getElementById("ratingDateTo")?.value||"",meal:document.getElementById("ratingMealFilter")?.value||"",category:document.getElementById("ratingCategoryFilter")?.value||"",rating:document.getElementById("ratingValueFilter")?.value?Number(document.getElementById("ratingValueFilter").value):"",search:document.getElementById("ratingSearch")?.value||""};
   try{const result=await api("admin-list-ratings",payload,adminSession.access_token);ratingRows=result.ratings||[];ratingTotal=Number(result.total)||0;renderRatingRows();const start=ratingTotal?ratingPage*ratingPageSize+1:0,end=Math.min((ratingPage+1)*ratingPageSize,ratingTotal);if(count)count.textContent=start+"–"+end+" of "+ratingTotal+" genuine ratings";if(label)label.textContent="Page "+(ratingPage+1)+" of "+Math.max(1,Math.ceil(ratingTotal/ratingPageSize));const prev=document.getElementById("ratingsPrev"),next=document.getElementById("ratingsNext");if(prev)prev.disabled=ratingPage===0;if(next)next.disabled=(ratingPage+1)*ratingPageSize>=ratingTotal}
   catch(err){if(host)host.innerHTML='<div class="empty">'+esc(err.message)+'</div>';if(count)count.textContent="Could not load ratings";if(label)label.textContent="Page "+(ratingPage+1)}updateBulkState();
 };
 const refreshAdminAudit=async()=>{try{const result=await api("admin-audit-history",{},adminSession.access_token);auditRows=result.logs||[];const host=document.querySelector("#admin-activity .audit-list");if(host)host.innerHTML=renderAuditRows(auditRows,document.getElementById("auditSearch")?.value||"")}catch{}};
 const refreshAdminCount=async()=>{try{const result=await api("admin-dashboard",{},adminSession.access_token),stats=result.stats||{},cards=document.querySelectorAll("#admin-dashboard .admin-stat");const values=[Number(stats.total_ratings||0).toLocaleString(),Number(stats.active_events||0).toLocaleString(),Number(stats.published_messages||0).toLocaleString(),Number(stats.drafts||0).toLocaleString()+" / "+Number(stats.scheduled||0).toLocaleString()];cards.forEach((card,index)=>{const value=card.querySelector("strong");if(value&&values[index]!==undefined)value.textContent=values[index]})}catch{}};

 app.innerHTML='<div class="admin-top row"><div><div class="kicker">SECURE ADMINISTRATION</div><h1>Admin studio</h1><p>Manage the live site from one place.</p></div><button class="secondary" id="logout">Sign out</button></div>'+

 '<section class="panel admin-section" id="admin-dashboard"><div class="row"><div><h2>Dashboard</h2><p>Current site activity and publishing status.</p></div><button class="secondary" id="refreshAdmin">Refresh</button></div><div class="admin-stats"><div class="admin-stat"><span>Total ratings</span><strong>'+Number(stats.total_ratings||0).toLocaleString()+'</strong></div><div class="admin-stat"><span>Active events</span><strong>'+Number(stats.active_events||0)+'</strong></div><div class="admin-stat"><span>Published messages</span><strong>'+Number(stats.published_messages||0)+'</strong></div><div class="admin-stat"><span>Drafts / scheduled</span><strong>'+Number(stats.drafts||0)+' / '+Number(stats.scheduled||0)+'</strong></div></div><div class="admin-home-heading"><h2>Management</h2><p>Choose a section to open its dedicated workspace.</p></div><div class="admin-home-grid"><button type="button" class="admin-home-tile" data-admin-open="admin-votes"><span class="admin-tile-icon">▤</span><strong>Vote management</strong><small>Find, correct and moderate genuine votes</small><span class="admin-tile-arrow">Open section →</span></button><button type="button" class="admin-home-tile" data-admin-open="admin-schedule"><span class="admin-tile-icon">▦</span><strong>Meal schedule</strong><small>Manage weekly meal timings and availability</small><span class="admin-tile-arrow">Open section →</span></button><button type="button" class="admin-home-tile" data-admin-open="admin-events"><span class="admin-tile-icon">✦</span><strong>Special events</strong><small>Create and manage temporary meal sessions</small><span class="admin-tile-arrow">Open section →</span></button><button type="button" class="admin-home-tile" data-admin-open="admin-messages"><span class="admin-tile-icon">✉</span><strong>Messages & announcements</strong><small>Publish, schedule and review messages</small><span class="admin-tile-arrow">Open section →</span></button><button type="button" class="admin-home-tile" data-admin-open="admin-activity"><span class="admin-tile-icon">◷</span><strong>Audit history</strong><small>Review recent administrator actions</small><span class="admin-tile-arrow">Open section →</span></button><button type="button" class="admin-home-tile" data-admin-open="admin-security"><span class="admin-tile-icon">◇</span><strong>Security & settings</strong><small>Review access and protection information</small><span class="admin-tile-arrow">Open section →</span></button></div></section>'+

 '<section class="panel admin-section" id="admin-votes"><div class="row"><div><h2>Genuine vote management</h2><p>Search submitted ratings, correct mistakes, or remove suspicious entries. Every change is recorded in the admin audit log.</p></div><span class="status-chip">Real votes only</span></div><div class="rating-quick-filters"><input class="field" id="ratingSearch" maxlength="120" placeholder="Search review or rating ID…" aria-label="Search review or rating ID"><select class="field" id="ratingMealFilter" aria-label="Filter by meal"><option value="">All meals</option><option value="breakfast">Breakfast</option><option value="lunch">Lunch</option><option value="dinner">Dinner</option></select><button class="primary" type="button" id="applyRatingFilters">Search</button></div><details class="rating-advanced-filters"><summary>Advanced filters <span>Dates · Category · Rating</span></summary><div class="rating-advanced-grid"><label>From date<input class="field" type="date" id="ratingDateFrom"></label><label>To date<input class="field" type="date" id="ratingDateTo"></label><label>Category<select class="field" id="ratingCategoryFilter"><option value="">All categories</option><option value="all">All</option><option value="veg">Veg</option><option value="nonveg">Non-Veg</option></select></label><label>Rating<select class="field" id="ratingValueFilter"><option value="">All ratings</option><option value="1">Very Bad</option><option value="2">Bad</option><option value="3">Good</option><option value="4">Very Good</option></select></label></div><div class="row"><button class="primary" type="button" id="applyAdvancedRatingFilters">Apply filters</button><button class="secondary" type="button" id="resetRatingFilters">Reset</button></div></details><div class="row admin-form-actions"><span class="notice" id="ratingResultsCount" role="status">Loading ratings…</span></div><details class="rating-bulk-tools"><summary>Bulk moderation <span id="bulkSelectedLabel">No ratings selected</span></summary><div class="rating-bulk-content"><label class="checkline"><input type="checkbox" id="selectAllRatings"> Select all on this page</label><label for="bulkDeleteReason">Reason for bulk removal (required)</label><textarea class="field" id="bulkDeleteReason" rows="2" maxlength="500" placeholder="Explain why these ratings should be removed…"></textarea><button class="secondary danger-action" type="button" id="bulkDeleteRatings" disabled>Remove selected ratings</button><span class="notice" id="bulkRatingMessage" role="status"></span></div></details><div class="rating-admin-list" id="adminRatingsList"><div class="empty">Loading recent ratings…</div></div><div class="row rating-pagination"><button class="secondary" type="button" id="ratingsPrev" disabled>← Previous</button><span class="notice" id="ratingsPageLabel">Page 1</span><button class="secondary" type="button" id="ratingsNext" disabled>Next →</button></div></section>'+ '<section class="panel admin-section" id="admin-schedule"><h2>Weekly meal schedule</h2><p>Manage all 21 weekday and meal combinations. These times are informational; ratings remain open 24/7.</p><form id="scheduleForm">'+scheduleFields+'<button class="primary" id="saveSchedule">Save all 21 schedule entries</button><span class="notice" id="scheduleMsg" role="status"></span></form></section>'+
 '<section class="panel admin-section" id="admin-events"><div class="row"><div><h2>Temporary events</h2><p>Manage one-off meal sessions. Existing ratings are preserved when an event is deactivated.</p></div><span class="status-chip">'+events.filter(x=>x.active).length+' active</span></div><details class="admin-create-panel" id="eventCreatePanel"><summary><span>＋ Create temporary event</span><small>Set a date, meal and availability</small></summary><form id="eventForm"><div class="admin-grid"><div class="adminbox"><label>Date</label><input class="field" id="eventDate" type="date" required><label>Meal</label><select class="field" id="eventMeal"><option value="breakfast">Breakfast</option><option value="lunch">Lunch</option><option value="dinner">Dinner</option></select><label>Category</label><select class="field" id="eventCategory"><option value="all">All</option><option value="veg">Veg</option><option value="nonveg">Non-Veg</option></select></div><div class="adminbox"><label>Event name</label><input class="field" id="eventName" maxlength="150" placeholder="Special event"><label>Opens</label><input class="field" id="eventOpen" type="time" value="12:00" required><label>Closes</label><input class="field" id="eventClose" type="time" value="15:00" required></div></div><div class="row admin-form-actions"><button class="primary" id="saveEvent">Create event</button><button class="secondary" type="button" id="cancelEventEdit" hidden>Cancel edit</button><span class="notice" id="eventMsg" role="status"></span></div></form></details><div class="admin-list admin-event-list">'+renderEvents()+'</div></section>'+
 '<section class="panel admin-section" id="admin-messages"><div class="row"><div><h2>Messages & announcements</h2><p>Manage the homepage text separately from visitor announcements and notifications.</p></div><span class="status-chip">'+messageRows.length+' messages</span></div><section class="adminbox homepage-copy-box"><div class="row"><div><h3>Homepage text</h3><p>Controls the heading shown above the meal buttons.</p></div><span class="status-chip">Live site copy</span></div><form id="homepageCopyForm"><label for="homeEyebrow">Small label</label><input class="field" id="homeEyebrow" maxlength="32" required value="'+esc(homepageCopy.eyebrow)+'"><label for="homeTitle">Main heading</label><input class="field" id="homeTitle" maxlength="90" required value="'+esc(homepageCopy.title)+'"><label for="homeDescription">Description</label><textarea class="field" id="homeDescription" rows="2" maxlength="180" required>'+esc(homepageCopy.description)+'</textarea><div class="homepage-copy-preview"><small>PREVIEW</small><span id="homeCopyPreviewEyebrow">'+esc(homepageCopy.eyebrow)+'</span><strong id="homeCopyPreviewTitle">'+esc(homepageCopy.title)+'</strong><p id="homeCopyPreviewDescription">'+esc(homepageCopy.description)+'</p></div><div class="row admin-form-actions"><button class="primary" id="saveHomepageCopy">Save homepage text</button><span class="notice" id="homepageCopyMsg" role="status"></span></div></form></section><details class="admin-create-panel" id="messageCreatePanel"><summary><span>＋ Create message</span><small>Announcement, notification or scheduled message</small></summary><form id="messageForm"><div class="admin-grid"><div class="adminbox"><label>Title</label><input class="field" id="messageTitle" maxlength="150" required placeholder="Message title"><label>Message type</label><select class="field" id="messageType"><option value="announcement">Homepage announcement</option><option value="notification">Notification</option><option value="message">General message</option></select><label>Message</label><textarea class="field" id="messageBody" rows="5" maxlength="5000" required placeholder="Write the message visitors will see…"></textarea></div><div class="adminbox"><label>Publishing status</label><select class="field" id="messageStatus"><option value="draft">Save as draft</option><option value="published">Publish</option><option value="scheduled">Schedule</option><option value="archived">Archive</option></select><label>Publish date & time</label><input class="field" id="messagePublishAt" type="datetime-local" value="'+localNow()+'" required><label>Expiry date & time (optional)</label><input class="field" id="messageExpiresAt" type="datetime-local"><label class="checkline"><input type="checkbox" id="messagePinned"> Pin this message</label><label class="checkline"><input type="checkbox" id="messageUrgent"> Mark as urgent</label></div></div><div class="row admin-form-actions"><button class="primary" id="saveMessage">Create message</button><button class="secondary" type="button" id="cancelMessageEdit" hidden>Cancel edit</button><span class="notice" id="messageMsg" role="status"></span></div></form></details><div class="message-history-head"><h3>Message history</h3><select class="field" id="messageFilter" aria-label="Filter messages"><option value="all">All messages</option><option value="draft">Drafts</option><option value="scheduled">Scheduled</option><option value="published">Published</option><option value="archived">Archived</option><option value="expired">Expired</option></select></div><div class="admin-list" id="adminMessageList">'+renderMessages('all')+'</div></section>'+
 '<section class="panel admin-section" id="admin-activity"><div class="row"><div><h2>Audit history</h2><p>Recent administrator changes, with details available when expanded.</p></div><button class="secondary" type="button" id="refreshAudit">Refresh</button></div><input class="field audit-search" id="auditSearch" placeholder="Search actions, records or details…" aria-label="Search audit history"><div class="audit-list">'+audits+'</div></section>'+
 '<section class="panel admin-section" id="admin-security"><h2>Security & settings</h2><p>Protection controls currently used by the live application.</p><div class="security-status-grid"><article class="security-status"><span class="status-chip is-live">Enabled</span><strong>Admin authorization</strong><small>Supabase Auth session plus server-side admin_users allow-list.</small></article><article class="security-status"><span class="status-chip is-live">Server-side</span><strong>Privileged credentials</strong><small>Service-role credentials are kept inside the Edge Function, not the browser.</small></article><article class="security-status"><span class="status-chip is-live">Enabled</span><strong>Visit verification</strong><small>Cloudflare Turnstile issues a reusable visit ticket for rating submissions.</small></article><article class="security-status"><span class="status-chip is-live">Enabled</span><strong>API rate limiting</strong><small>Requests are checked by a server-side rate limiter.</small></article></div><p class="security-note">Password security is managed separately in Supabase Authentication settings. Review the leaked-password protection setting in the Supabase Dashboard.</p></section>';
 editingEventId=null;editingMessageId=null;

 const adminPages=["admin-votes","admin-schedule","admin-events","admin-messages","admin-activity","admin-security"];
 const adminTitles={"admin-votes":"Vote management","admin-schedule":"Meal schedule","admin-events":"Special events","admin-messages":"Messages & announcements","admin-activity":"Audit history","admin-security":"Security & settings"};
 const showAdminHome=()=>{document.getElementById("admin-dashboard").hidden=false;adminPages.forEach(id=>{const el=document.getElementById(id);if(el)el.hidden=true});document.getElementById("adminHomeBack")?.remove();window.scrollTo({top:0,behavior:"smooth"})};
 const openAdminPage=id=>{if(!adminPages.includes(id))return;document.getElementById("admin-dashboard").hidden=true;adminPages.forEach(key=>{const el=document.getElementById(key);if(el)el.hidden=key!==id});const page=document.getElementById(id);if(!page)return;let back=document.getElementById("adminHomeBack");if(!back){back=document.createElement("div");back.id="adminHomeBack";back.className="admin-page-toolbar";page.prepend(back)}back.innerHTML='<button type="button" class="secondary" id="adminBackButton">← All admin tools</button><span>'+adminTitles[id]+'</span>';document.getElementById("adminBackButton").onclick=showAdminHome;window.scrollTo({top:0,behavior:"smooth"})};
 app.querySelectorAll("[data-admin-open]").forEach(tile=>tile.onclick=()=>openAdminPage(tile.dataset.adminOpen));
 showAdminHome();

 const homepageCopyForm=document.getElementById('homepageCopyForm');
 const updateHomepagePreview=()=>{document.getElementById('homeCopyPreviewEyebrow').textContent=document.getElementById('homeEyebrow').value;document.getElementById('homeCopyPreviewTitle').textContent=document.getElementById('homeTitle').value;document.getElementById('homeCopyPreviewDescription').textContent=document.getElementById('homeDescription').value};
 ['homeEyebrow','homeTitle','homeDescription'].forEach(id=>document.getElementById(id).addEventListener('input',updateHomepagePreview));
 homepageCopyForm.onsubmit=async ev=>{ev.preventDefault();const btn=document.getElementById('saveHomepageCopy'),msg=document.getElementById('homepageCopyMsg');const next={eyebrow:document.getElementById('homeEyebrow').value.trim(),title:document.getElementById('homeTitle').value.trim(),description:document.getElementById('homeDescription').value.trim()};btn.disabled=true;msg.textContent='Saving…';try{const result=await api('admin-save-homepage-copy',{...next,previous_value:homepageCopy},adminSession.access_token);homepageCopy={...DEFAULT_HOMEPAGE_COPY,...result.homepage_copy};msg.textContent=result.realtime_sent?'Homepage text saved. Open public pages updated instantly.':'Homepage text saved. Public pages will update when they reconnect or refresh.';savePublicCache()}catch(err){msg.textContent=err.message}finally{btn.disabled=false}};
 document.getElementById('auditSearch').oninput=e=>{const host=document.querySelector('#admin-activity .audit-list');if(host)host.innerHTML=renderAuditRows(auditRows,e.target.value)};
 document.getElementById('refreshAudit').onclick=refreshAdminAudit;
 document.getElementById("applyRatingFilters").onclick=()=>loadRatingRows(0);
 document.getElementById("applyAdvancedRatingFilters").onclick=()=>loadRatingRows(0);
 document.getElementById("resetRatingFilters").onclick=()=>{["ratingDateFrom","ratingDateTo","ratingMealFilter","ratingCategoryFilter","ratingValueFilter","ratingSearch"].forEach(id=>{const el=document.getElementById(id);if(el)el.value=""});loadRatingRows(0)};
 document.getElementById("ratingSearch").onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();loadRatingRows(0)}};
 document.getElementById("ratingsPrev").onclick=()=>loadRatingRows(ratingPage-1);
 document.getElementById("ratingsNext").onclick=()=>loadRatingRows(ratingPage+1);
 document.getElementById("selectAllRatings").onchange=e=>{document.querySelectorAll("[data-rating-select]").forEach(box=>{box.checked=e.target.checked;if(box.checked)selectedRatingIds.add(box.dataset.ratingSelect);else selectedRatingIds.delete(box.dataset.ratingSelect)});updateBulkState()};
 document.getElementById("bulkDeleteRatings").onclick=async()=>{const ids=[...selectedRatingIds],reason=document.getElementById("bulkDeleteReason").value.trim(),message=document.getElementById("bulkRatingMessage"),button=document.getElementById("bulkDeleteRatings");if(!ids.length)return;if(reason.length<5){message.textContent="Enter a reason of at least 5 characters.";return}if(!confirm("Permanently remove "+ids.length+" selected genuine rating(s)? Their public totals will decrease. An audit record will be retained."))return;button.disabled=true;message.textContent="Removing selected ratings…";try{const result=await api("admin-delete-ratings",{ids,reason},adminSession.access_token);message.textContent=result.deleted_count+" ratings removed. Audit entry recorded.";document.getElementById("bulkDeleteReason").value="";clearPublicSummaryCache();await loadRatingRows(ratingPage);await refreshAdminAudit();await refreshAdminCount()}catch(err){message.textContent=err.message;updateBulkState()}};
 loadRatingRows(0);

 app.querySelectorAll('[data-admin-scroll]').forEach(b=>b.onclick=()=>document.getElementById(b.dataset.adminScroll)?.scrollIntoView({behavior:'smooth',block:'start'}));
 document.getElementById('logout').onclick=()=>{setAdminStore(null);renderAdminLogin()};document.getElementById('refreshAdmin').onclick=renderAdmin;
 const renderScheduleEditor=()=>{const item=selectedSchedule(),host=document.getElementById('scheduleEditor');if(!host)return;host.innerHTML='<div class="adminbox schedule-editor"><div class="schedule-editor-title"><div><strong>'+DAYS[scheduleDay]+' · '+scheduleMeal[0].toUpperCase()+scheduleMeal.slice(1)+'</strong><small>Only this meal will be edited.</small></div><span class="status-chip">Selected</span></div><div class="schedule-time-grid"><label>Opens<input class="field" type="time" id="scheduleOpen" value="'+timeValue(item.opens_at)+'" required></label><label>Closes<input class="field" type="time" id="scheduleClose" value="'+timeValue(item.closes_at)+'" required></label></div><div class="schedule-options"><label class="checkline"><input type="checkbox" id="scheduleVeg" '+(item.veg_enabled?'checked':'')+'> Veg enabled</label><label class="checkline"><input type="checkbox" id="scheduleNonveg" '+(item.nonveg_enabled?'checked':'')+'> Non-Veg enabled</label></div></div>'};
 document.getElementById('scheduleDaySelect').onchange=e=>{scheduleDay=Number(e.target.value);renderScheduleEditor()};
 app.querySelectorAll('[data-schedule-meal]').forEach(b=>b.onclick=()=>{scheduleMeal=b.dataset.scheduleMeal;app.querySelectorAll('[data-schedule-meal]').forEach(x=>x.classList.toggle('active',x===b));renderScheduleEditor()});
 renderScheduleEditor();
 document.getElementById('scheduleForm').onsubmit=async ev=>{ev.preventDefault();const btn=document.getElementById('saveSchedule'),msg=document.getElementById('scheduleMsg'),o=document.getElementById('scheduleOpen').value,c=document.getElementById('scheduleClose').value;if(!o||!c||o>=c){msg.textContent='Closing time must be later than opening time.';return}btn.disabled=true;msg.textContent='Saving '+DAYS[scheduleDay]+' '+scheduleMeal+'…';const rows=[];for(let d=0;d<7;d++)for(const m of MEALS){const existing=schedules.find(x=>Number(x.weekday)===d&&x.meal===m)||scheduleDefaults(d,m);rows.push({...existing,weekday:d,meal:m,opens_at:timeValue(existing.opens_at),closes_at:timeValue(existing.closes_at)})}const target=rows.find(x=>x.weekday===scheduleDay&&x.meal===scheduleMeal);Object.assign(target,{opens_at:o,closes_at:c,veg_enabled:document.getElementById('scheduleVeg').checked,nonveg_enabled:document.getElementById('scheduleNonveg').checked});try{await api('admin-save-schedule',{schedule:rows},adminSession.access_token);schedules=rows;msg.textContent='Saved '+DAYS[scheduleDay]+' '+scheduleMeal+'.';publicDataLoaded=false;publicDataPromise=null;await loadPublic();renderScheduleEditor()}catch(err){msg.textContent=err.message}finally{btn.disabled=false}};
 const resetEventForm=()=>{editingEventId=null;document.getElementById('eventForm').reset();document.getElementById('eventOpen').value='12:00';document.getElementById('eventClose').value='15:00';document.getElementById('saveEvent').textContent='Create event';document.getElementById('cancelEventEdit').hidden=true;document.getElementById('eventCreatePanel').open=false};
 document.getElementById('cancelEventEdit').onclick=resetEventForm;
 document.getElementById('eventForm').onsubmit=async ev=>{ev.preventDefault();const btn=document.getElementById('saveEvent'),msg=document.getElementById('eventMsg');btn.disabled=true;msg.textContent='Saving…';const meal=document.getElementById('eventMeal').value,category=document.getElementById('eventCategory').value;if((meal==='breakfast'||meal==='lunch')&&category!=='all'){msg.textContent='Breakfast and lunch events must use All.';btn.disabled=false;return}if(meal==='dinner'&&category==='all'){msg.textContent='Dinner events must use Veg or Non-Veg.';btn.disabled=false;return}try{await api('admin-save-event',{id:editingEventId||undefined,event_date:document.getElementById('eventDate').value,meal,category,event_name:document.getElementById('eventName').value,opens_at:document.getElementById('eventOpen').value,closes_at:document.getElementById('eventClose').value,active:true},adminSession.access_token);msg.textContent=editingEventId?'Event updated.':'Event created.';resetEventForm();publicDataLoaded=false;publicDataPromise=null;await loadPublic();await renderAdmin()}catch(err){msg.textContent=err.message;btn.disabled=false}};
 document.getElementById('cancelEventEdit').onclick=resetEventForm;
 app.querySelectorAll('[data-event-edit]').forEach(b=>b.onclick=()=>{const x=events.find(v=>v.id===b.dataset.eventEdit);if(!x)return;editingEventId=x.id;document.getElementById('eventCreatePanel').open=true;document.getElementById('eventDate').value=x.event_date;document.getElementById('eventMeal').value=x.meal;document.getElementById('eventCategory').value=x.category;document.getElementById('eventName').value=x.event_name||'';document.getElementById('eventOpen').value=timeValue(x.opens_at);document.getElementById('eventClose').value=timeValue(x.closes_at);document.getElementById('saveEvent').textContent='Save event changes';document.getElementById('cancelEventEdit').hidden=false;document.getElementById('admin-events').scrollIntoView({behavior:'smooth',block:'start'})});
 app.querySelectorAll('[data-event-delete]').forEach(b=>b.onclick=async()=>{if(!confirm('Deactivate this event? Existing ratings will be preserved.'))return;b.disabled=true;try{await api('admin-delete-event',{id:b.dataset.eventDelete},adminSession.access_token);publicDataLoaded=false;publicDataPromise=null;await loadPublic();await renderAdmin()}catch(err){alert(err.message);b.disabled=false}});
 app.querySelectorAll('[data-event-reactivate]').forEach(b=>b.onclick=async()=>{const x=events.find(v=>v.id===b.dataset.eventReactivate);if(!x)return;try{await api('admin-save-event',{id:x.id,event_date:x.event_date,meal:x.meal,category:x.category,event_name:x.event_name||'',opens_at:timeValue(x.opens_at),closes_at:timeValue(x.closes_at),active:true},adminSession.access_token);publicDataLoaded=false;publicDataPromise=null;await loadPublic();await renderAdmin()}catch(err){alert(err.message)}});
 const resetMessageForm=()=>{editingMessageId=null;document.getElementById('messageForm').reset();document.getElementById('messagePublishAt').value=localNow();document.getElementById('saveMessage').textContent='Create message';document.getElementById('cancelMessageEdit').hidden=true;document.getElementById('messageCreatePanel').open=false};
 document.getElementById('cancelMessageEdit').onclick=resetMessageForm;
 document.getElementById('messageForm').onsubmit=async ev=>{ev.preventDefault();const btn=document.getElementById('saveMessage'),msg=document.getElementById('messageMsg');btn.disabled=true;msg.textContent='Saving…';const title=document.getElementById('messageTitle').value.trim(),body=document.getElementById('messageBody').value.trim(),publishValue=document.getElementById('messagePublishAt').value,expiresValue=document.getElementById('messageExpiresAt').value;if(!title||!body||!publishValue){msg.textContent='Enter a title, message and publish date.';btn.disabled=false;return}const publishAt=new Date(publishValue),expiresAt=expiresValue?new Date(expiresValue):null;if(Number.isNaN(publishAt.getTime())||(expiresAt&&(!Number.isFinite(expiresAt.getTime())||expiresAt<=publishAt))){msg.textContent='Expiry must be later than the publish time.';btn.disabled=false;return}try{await api('admin-save-message',{id:editingMessageId||undefined,title,body,message_type:document.getElementById('messageType').value,status:document.getElementById('messageStatus').value,publish_at:publishAt.toISOString(),expires_at:expiresAt?expiresAt.toISOString():null,is_pinned:document.getElementById('messagePinned').checked,is_urgent:document.getElementById('messageUrgent').checked},adminSession.access_token);msg.textContent=editingMessageId?'Message updated.':'Message saved.';resetMessageForm();await loadMessages(true);await renderAdmin()}catch(err){msg.textContent=err.message;btn.disabled=false}};
 const bindMessageActions=()=>{app.querySelectorAll('[data-message-edit]').forEach(b=>b.onclick=()=>{const m=messageRows.find(x=>x.id===b.dataset.messageEdit);if(!m)return;editingMessageId=m.id;document.getElementById('messageCreatePanel').open=true;document.getElementById('messageTitle').value=m.title;document.getElementById('messageType').value=m.message_type;document.getElementById('messageBody').value=m.body;document.getElementById('messageStatus').value=m.status;document.getElementById('messagePublishAt').value=new Date(new Date(m.publish_at).getTime()-new Date(m.publish_at).getTimezoneOffset()*60000).toISOString().slice(0,16);document.getElementById('messageExpiresAt').value=m.expires_at?new Date(new Date(m.expires_at).getTime()-new Date(m.expires_at).getTimezoneOffset()*60000).toISOString().slice(0,16):'';document.getElementById('messagePinned').checked=!!m.is_pinned;document.getElementById('messageUrgent').checked=!!m.is_urgent;document.getElementById('saveMessage').textContent='Save message changes';document.getElementById('cancelMessageEdit').hidden=false;document.getElementById('admin-messages').scrollIntoView({behavior:'smooth',block:'start'})});app.querySelectorAll('[data-message-unpublish]').forEach(b=>b.onclick=async()=>{try{const m=messageRows.find(x=>x.id===b.dataset.messageUnpublish);if(!m)return;await api('admin-save-message',{id:m.id,title:m.title,body:m.body,message_type:m.message_type,status:'draft',publish_at:m.publish_at,expires_at:m.expires_at,is_pinned:m.is_pinned,is_urgent:m.is_urgent},adminSession.access_token);await loadMessages(true);await renderAdmin()}catch(err){alert(err.message)}});app.querySelectorAll('[data-message-delete]').forEach(b=>b.onclick=async()=>{if(!confirm('Permanently delete this message?'))return;try{await api('admin-delete-message',{id:b.dataset.messageDelete},adminSession.access_token);await loadMessages(true);await renderAdmin()}catch(err){alert(err.message)}})};
 document.getElementById('messageFilter').onchange=e=>{document.getElementById('adminMessageList').innerHTML=renderMessages(e.target.value);bindMessageActions()};bindMessageActions();
}
function render(){
 if(state.page!=='admin')startHomepageRealtime();
 if(poll){clearInterval(poll);poll=null}
 if(messagePoll){clearInterval(messagePoll);messagePoll=null}
 if(state.page!=='admin')messagePoll=setInterval(()=>{if(document.visibilityState==='visible')loadMessages(true)},25000);
 if(state.page==='home')renderHome();
 else if(state.page==='category')renderCategory();
 else if(state.page==='rate'){renderRate();poll=setInterval(()=>{if(document.visibilityState==='visible'&&state.page==='rate')refreshRateMeter()},20000)}
 else if(state.page==='overall'){renderOverall();poll=setInterval(()=>{if(document.visibilityState==='visible'&&state.page==='overall'&&overallRefresh)overallRefresh()},30000)}
 else if(state.page==='admin')renderAdmin();
}
async function refreshRateMeter(){
  const s=sessionFor(state.day,state.meal,state.category);try{const r=await getSummary(s,true);paintMeter(app.querySelector('#liveMeter'),r)}catch{}
 }
if(location.hash===ADMIN_HASH)state.page='admin';
historyDepth=0;try{history.replaceState(snap(),'',state.page==='admin'?ADMIN_HASH:'#'+state.page)}catch{}
restorePublicCache();
try{const cached=JSON.parse(safeRead('tu_v2_public_messages')||'null');if(cached&&Date.now()-cached.savedAt<86400000){messages=Array.isArray(cached.messages)?cached.messages:[];messageReadIds=Array.isArray(cached.read_ids)?cached.read_ids:[]}}catch{}
if(state.page!=='admin')startHomepageRealtime();
const connectionStatus=document.getElementById('connectionStatus');
const connectionStatusText=document.getElementById('connectionStatusText');
const connectionRetry=document.getElementById('connectionRetry');
function showConnectionStatus(message,canRetry=false){
 if(!connectionStatus||state.page==='admin')return;
 connectionStatusText.textContent=message;
 connectionStatus.hidden=false;
 connectionRetry.hidden=!canRetry;
}
async function retryPublicConnection(){
 if(!navigator.onLine){showConnectionStatus('You appear to be offline. Check your connection and retry.',true);return}
 showConnectionStatus('Connection restored. Refreshing public data…',false);
 const results=await Promise.allSettled([loadPublic(true),loadMessages(true)]);
 const dataChanged=results[0].status==='fulfilled'&&results[0].value===true;
 if(state.page==='overall'&&overallRefresh)await overallRefresh();
 else if(state.page==='rate')await refreshRateMeter();
 else if(dataChanged&&['home','category'].includes(state.page))render();
 if(connectionIssue)showConnectionStatus('Connection restored, but some live data could not be refreshed. Please retry.',true);
 else if(connectionStatus)connectionStatus.hidden=true;
}
if(connectionRetry)connectionRetry.onclick=retryPublicConnection;
window.addEventListener('offline',()=>showConnectionStatus('You are offline. Cached information may be out of date.',true));
window.addEventListener('online',()=>{if(state.page!=='admin')retryPublicConnection()});
if(!navigator.onLine)showConnectionStatus('You are offline. Cached information may be out of date.',true);
const messageBell=document.getElementById('messageBell');if(messageBell)messageBell.onclick=()=>{messagePanelOpen=!messagePanelOpen;renderMessageCenter()};
if(state.page!=='admin')prefetchDailySummaries();
render();
loadPublic().then(changed=>{
 if(state.page!=='admin')prefetchDailySummaries();
 if(changed&&(state.page==='home'||state.page==='category'))render();
}).catch(()=>{});
if(state.page!=='admin')loadMessages(true);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){if(state.page==='rate')refreshRateMeter();else if(state.page==='overall'&&overallRefresh)overallRefresh();if(state.page!=='admin')loadMessages(true)}});

function getPercentLabels(counts){
 const total=counts.reduce((a,b)=>a+b,0);
 if(!total)return counts.map(()=> '0%');
 return counts.map(n=>{
  if(!n)return '0%';
  const rounded=Math.round(n*100/total);
  return rounded===0?'<1%':rounded+'%';
 });
}
function meterArcPath(from,to){
 const cx=150,cy=130,r=105;
 const point=deg=>{
  const rad=deg*Math.PI/180;
  return [cx+r*Math.cos(rad),cy-r*Math.sin(rad)];
 };
 const [sx,sy]=point(from),[ex,ey]=point(to);
 const sweep=from-to,large=sweep>180?1:0;
 return `M ${sx.toFixed(3)} ${sy.toFixed(3)} A ${r} ${r} 0 ${large} 1 ${ex.toFixed(3)} ${ey.toFixed(3)}`;
}
function meter(data,title){
 const source=Array.isArray(data&&data.counts)?data.counts:[];
 const safeCounts=LEVELS.map((_,i)=>{
  const n=Number(source[i]??0);
  return Number.isFinite(n)&&n>0?Math.floor(n):0;
 });
 const totalVotes=safeCounts.reduce((a,b)=>a+b,0);
 const labels=getPercentLabels(safeCounts);
 const peakIndex=totalVotes?safeCounts.indexOf(Math.max(...safeCounts)):-1;
 const peakPct=totalVotes?Math.round(safeCounts[peakIndex]*100/totalVotes):0;
 const cx=150,cy=130,r=105,stroke=20;
 const activeCount=safeCounts.filter(n=>n>0).length;
 const gap=activeCount>1?2.8:0;
 const usable=Math.max(0,180-gap*(activeCount-1));
 const track=meterArcPath(180,0);
 let cursor=180;
 const segments=safeCounts.map((n,i)=>{
  const sweep=totalVotes&&n?usable*n/totalVotes:0;
  const start=cursor,end=cursor-sweep,d=meterArcPath(start,end);
  if(n)cursor=end-gap;
  return `<path class="meter-segment" data-index="${i}" data-count="${n}" data-start="${start}" data-end="${end}" d="${d}" fill="none" stroke="${COLORS[i]}" stroke-width="${stroke}" stroke-linecap="butt" stroke-linejoin="round" opacity="${n?1:0}"/>`;
 }).join('');
 const center=totalVotes?`${peakPct}%`:'—';
 const voteText=`${totalVotes} ${totalVotes===1?'vote':'votes'}`;
 const safeTitle=String(title||'Rating').replace(/[&<>"]/g,'');
 return `<div class="meter-layout"><div class="meter">
 <svg class="gauge" viewBox="10 5 280 155" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${safeTitle} meter: ${totalVotes?center:'no votes'}; ${voteText}" preserveAspectRatio="xMidYMid meet">
 <path class="meter-track" d="${track}" fill="none" stroke="#242424" stroke-width="${stroke}" stroke-linecap="butt"/>
 ${segments}
 <text x="150" y="104" text-anchor="middle" class="number" style="fill:${totalVotes?COLORS[peakIndex]:'#f5f5f5'}">${center}</text>
 <text x="150" y="126" text-anchor="middle" class="glabel" style="font-size:11px;letter-spacing:.02em;font-weight:500;fill:#c4c4c4">${voteText}</text>
 </svg></div>
 <div class="legend">${LEVELS.map((l,i)=>`<div class="legendline"><i class="dot" style="background:${COLORS[i]}"></i><span>${l}</span><b>${labels[i]}</b></div>`).join('')}</div></div>`;
}
