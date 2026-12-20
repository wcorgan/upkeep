/* Upkeep · app logic. Data lives on this device (localStorage); backups are JSON files. */
'use strict';
{
/* ───── utilities ───── */
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const iso=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const parseISO=s=>{const[y,m,d]=String(s).split('-').map(Number);return new Date(y,m-1,d)};
const addDays=(s,n)=>{const d=parseISO(s);d.setDate(d.getDate()+n);return iso(d)};
const daysBetween=(a,b)=>Math.round((parseISO(b)-parseISO(a))/86400000);
const dowOf=s=>parseISO(s).getDay();
const mondayOf=s=>addDays(s,-((dowOf(s)+6)%7));
let CLOCK=()=>new Date();
const now=()=>CLOCK().getTime();
const logicalToday=()=>{const d=CLOCK();if(d.getHours()<4)d.setDate(d.getDate()-1);return iso(d)};
const DOW=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const fmtShort=s=>parseISO(s).toLocaleDateString('en-US',{month:'short',day:'numeric'});
const fmtMD=s=>parseISO(s).toLocaleDateString('en-US',{month:'long',day:'numeric'});
const fmtLong=s=>parseISO(s).toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'});
const fmtYear=s=>parseISO(s).toLocaleDateString('en-US',{month:'long',day:'numeric',year:'numeric'});
const plural=(n,w)=>`${n} ${w}${n===1?'':'s'}`;
const r2=n=>Math.round(n*100)/100;
const lb=n=>Math.abs(n-Math.round(n))<.001?String(Math.round(n)):String(r2(n));
const mmss=t=>{t=Math.max(0,t);return`${Math.floor(t/60)}:${String(t%60).padStart(2,'0')}`};
const reduced=()=>window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ───── music ───── */
const MOODS={
  rock:{n:'Rock',d:'Driving guitars for heavy compound lifts.',url:'https://open.spotify.com/playlist/37i9dQZF1DXaWImNAzqnz6?si=b95e2cab62094d71',c:['#7a2a2a','#c0573e']},
  '80s':{n:'80s',d:'Steady, familiar tempo for longer sessions.',url:'https://open.spotify.com/playlist/37i9dQZF1DWX5C5DqVMcOk?si=a80f1a17fa0d43e9',c:['#5b3a8c','#d46aa8']},
  pop:{n:'Pop',d:'Consistent upbeat tempo for moderate cardio.',url:'https://open.spotify.com/playlist/37i9dQZF1DWW3zGGXBB1qW?si=4ca20576a51d40b1',c:['#c25d86','#f2a6b8']},
  personal:{n:'Personalized',d:'Music you know well, for long steady efforts.',url:'https://open.spotify.com/playlist/2852ojgIGbB4gXzqKlKw7i?si=d130a9fb2be64584',c:['#1f5e8c','#5aa6d6']},
  hiphop:{n:'Hip Hop',d:'Even rhythm for pressing and pulling.',url:'https://open.spotify.com/playlist/37i9dQZF1DWURyzas9h4zm?si=0ccdf7f22947415c',c:['#8a5a12','#d9a441']},
  jazz:{n:'Jazz',d:'Calm start; attention on form.',url:'https://open.spotify.com/playlist/37i9dQZF1DX4fmN0DulRNZ?si=caf0fd72e78c4541',c:['#1d3b4f','#4f7f8f']}};
const MUSIC_SLOTS=[['legs','Legs'],['torso','Torso'],['sa','Shoulders and arms'],['long','Long cardio'],['moderate','Moderate cardio'],['hiit','HIIT'],['warm','Warm-up and calibration week']];
const DEF_MUSIC={legs:'rock',torso:'hiphop',sa:'80s',long:'personal',moderate:'pop',hiit:'rock',warm:'jazz'};

/* ───── storage ───── */
const LK='upkeep.v3';
const DEF=()=>({programStart:null,targetDate:'2027-07-17',location:'gym',pullupBar:false,smith:false,weekOffs:[],machineInc:{},notes:{},unavailable:{},music:Object.assign({},DEF_MUSIC),lastBackup:null,age:26,protein:180,dumbbell:{handle:3.15,plates:{'25':0,'10':4,'5':4,'2.5':4,'1.25':4}}});
const nextMonday=s=>dowOf(s)===1?s:addDays(mondayOf(s),7);
function blank(){return{v:3,protein:{},settings:Object.assign(DEF(),{programStart:nextMonday(logicalToday())}),sessions:{},body:{},active:null}}
function loadLocal(){try{const r=localStorage.getItem(LK);if(r){const d=JSON.parse(r);if(d&&d.v===3){d.settings=Object.assign(DEF(),d.settings);if(d.settings.protein===160)d.settings.protein=180;d.settings.music=Object.assign({},DEF_MUSIC,d.settings.music);d.sessions=d.sessions||{};d.body=d.body||{};d.protein=d.protein||{};return d}}}catch(e){}return blank()}
const D=loadLocal();
const SET=()=>D.settings;
let storageOk=true;
function save(){try{localStorage.setItem(LK,JSON.stringify(D));storageOk=true}catch(e){storageOk=false}}
try{navigator.storage&&navigator.storage.persist&&navigator.storage.persist()}catch(e){}

/* ───── derived data ───── */
const sessionsArr=()=>Object.values(D.sessions).sort((a,b)=>a.date===b.date?(a.startedAt||0)-(b.startedAt||0):a.date<b.date?-1:1);
const sessOn=d=>sessionsArr().filter(s=>s.date===d);
const progStart=()=>SET().programStart;
function weekOffActive(d){return(SET().weekOffs||[]).some(m=>{const x=daysBetween(m,d);return x>=0&&x<=6})}
function calWeek(d){const x=daysBetween(progStart(),d);return x<0?0:Math.floor(x/7)+1}
function trainingWeek(d){const w=calWeek(d);if(!w)return 0;return w-(SET().weekOffs||[]).filter(m=>m<=mondayOf(d)).length}
function lastOffEnd(d){const offs=(SET().weekOffs||[]).filter(m=>addDays(m,6)<d).sort();return offs.length?addDays(offs[offs.length-1],7):progStart()}
function weeksSinceOff(d){const x=daysBetween(lastOffEnd(d),mondayOf(d));return x<0?0:Math.floor(x/7)+1}
function resolveWeekOff(){const t=logicalToday();if(weekOffActive(t)||daysBetween(progStart(),t)<0)return;
  if(weeksSinceOff(t)>=17){const m=addDays(lastOffEnd(t),16*7);if(!SET().weekOffs.includes(m)){SET().weekOffs.push(m);save()}}}
function weekOffStatus(){const t=logicalToday();if(weekOffActive(t)){const m=SET().weekOffs.find(m=>{const x=daysBetween(m,t);return x>=0&&x<=6});return{active:true,day:daysBetween(m,t)+1}}
  return{active:false,week:weeksSinceOff(t),available:weeksSinceOff(t)>=12,planned:(SET().weekOffs||[]).find(m=>m>t)}}
const isCalibration=()=>trainingWeek(logicalToday())<=1&&!weekOffActive(logicalToday());
function weekKeys(monday,excl){const end=addDays(monday,6),set={};sessionsArr().filter(s=>s.date>=monday&&s.date<=end&&s.id!==excl).forEach(s=>{if(!set[s.key])set[s.key]=s.date});return set}
function lastDoneDate(key,before){const a=sessionsArr().filter(s=>s.key===key&&s.date<before);return a.length?a[a.length-1].date:null}
function daysSinceLast(){const a=sessionsArr();return a.length?daysBetween(a[a.length-1].date,logicalToday()):null}
function reentryGap(){const g=daysSinceLast();if(g==null||g<7)return 0;for(let i=1;i<g;i++)if(weekOffActive(addDays(logicalToday(),-i)))return 0;return g}

/* ───── exercise lists ───── */
function resolveEx(id){let cur=id;const seen=new Set();
  while(true){if(seen.has(cur))return EX[id];seen.add(cur);
    if(EX[cur].loc==='home'&&SUB[cur]&&!SET().pullupBar){cur=SUB[cur];continue}
    const e=EX[cur],blocked=(e.machine&&SET().unavailable[cur])||(e.smith&&!SET().smith);
    if(blocked&&ALT[cur]){cur=ALT[cur];continue}
    return e}}
function listFor(key,loc,size){const p=PLAN[key][loc],out=[];
  p.g.forEach((grp,gi)=>{if(size==='short'&&!p.short.includes(gi))return;
    const items=grp.map(raw=>{const[id,n]=raw.split('@'),e=resolveEx(id);return n?Object.assign({},e,{sets:Number(n),extra:true}):e});
    items.forEach((e,i)=>out.push({ex:e,pair:items.length>1?items[1-i].id:null,group:gi}))});return out}
function volumePlan(key,loc,size){const v={};listFor(key,loc,size||'full').forEach(({ex})=>ex.mus.forEach(m=>v[m]=(v[m]||0)+ex.sets));return v}

/* ───── loads and progression ───── */
const PLATES=[0,2.5,5,10,25,35,45];
const LOCS=[['gym','Gym'],['home','Home'],['travel','Travel']];
const LOCNAME={gym:'Gym',home:'Home',travel:'Travel'};
const hrMax=()=>Math.round(208-0.7*(Number(SET().age)||26));
function hrText(){const m=hrMax();return`Work: ${Math.round(.9*m)}–${Math.round(.95*m)} bpm. Recovery: about ${Math.round(.7*m)} bpm. Estimated maximum heart rate ${m} bpm (208 − 0.7 × age ${SET().age}).`}
/* adjustable dumbbells: every load reachable with the handle and the plates listed in Plan */
const adjCache={};
function adjSet(single){const d=SET().dumbbell||{},key=JSON.stringify(d)+single;if(adjCache[key])return adjCache[key];
  const h=Number(d.handle)||0,per=single?2:4,pl=d.plates||{};
  const sizes=Object.keys(pl).map(Number).filter(x=>x>0&&Number(pl[x])>0).sort((a,b)=>b-a);
  let combos=[{side:0,pl:[]}];
  sizes.forEach(sz=>{const n=Math.floor(Number(pl[sz])/per),next=[];combos.forEach(c=>{for(let k=0;k<=n;k++)next.push({side:c.side+k*sz,pl:c.pl.concat(Array(k).fill(sz))})});combos=next});
  const map={};combos.forEach(c=>{const w=lb(r2(h+2*c.side));if(!map[w]||c.pl.length<map[w].length)map[w]=c.pl});
  const loads=Object.keys(map).map(Number).sort((a,b)=>a-b);return adjCache[key]={map,loads}}
function platesText(ex,w){if(ex.eq!=='dbAdj'||w==null||w==='')return'';const a=adjSet(!!ex.single),m=a.map[lb(Number(w))];
  if(!m)return`${lb(Number(w))} lb is not possible with the plates listed in Plan.`;
  const each=ex.single?'':' on each dumbbell';return m.length?`Plates per side${each}: ${m.map(lb).join(' + ')}`:'Handle only'}
function packList(keys){const need={},missing=new Set();let any=false;
  (keys||RES_KEYS).forEach(k=>listFor(k,'travel','full').forEach(({ex})=>{if(ex.eq!=='dbAdj')return;any=true;const pl=planned(ex);
    [pl.weight,step(pl.weight,ex,1)].forEach(w=>{const m=adjSet(!!ex.single).map[lb(Number(w))];if(!m){missing.add(ex.name);return}
      const c={};m.forEach(p=>c[p]=(c[p]||0)+1);Object.keys(c).forEach(p=>{need[p]=Math.max(need[p]||0,c[p]*2*(ex.single?1:2))})})}));
  return{need,missing:[...missing],any}}
function packHtml(keys){const p=packList(keys),sizes=Object.keys(p.need).map(Number).sort((a,b)=>b-a);
  return`<div class="row"><span>Handles</span><span class="v num">2 × ${lb(Number(SET().dumbbell.handle)||0)} lb</span></div>${sizes.map(z=>`<div class="row"><span>${lb(z)} lb plates</span><span class="v num">${p.need[z]}</span></div>`).join('')}
  ${p.missing.length?`<div class="row"><span class="small" style="color:var(--warn)">Not reachable with the listed plates: ${esc(p.missing.join(', '))}. Add plates in Plan.</span></div>`:''}`}
function incFor(ex){if(SET().machineInc[ex.id]!=null)return SET().machineInc[ex.id];return{machine:10,cable:5,assisted:10,dbGym:5,dbHome:2.5,barbell:5,ez:5,plate:2.5}[ex.eq]||5}
function step(w,ex,dir){if(ex.eq==='dbAdj'){const L=adjSet(!!ex.single).loads;if(dir>0){const n=L.find(x=>x>w+.01);return n==null?w:n}const b=L.filter(x=>x<w-.01);return b.length?b[b.length-1]:(L[0]||0)}if(ex.eq==='plate'){const i=PLATES.findIndex(p=>p>=w-.01);return PLATES[Math.max(0,Math.min(PLATES.length-1,(i<0?PLATES.length-1:i)+dir))]}return Math.max(0,r2(w+incFor(ex)*dir))}
function roundDown(w,ex){if(ex.eq==='dbAdj'){const L=adjSet(!!ex.single).loads.filter(x=>x<=w+.01);return L.length?L[L.length-1]:(adjSet(!!ex.single).loads[0]||0)}if(ex.eq==='plate'){const a=PLATES.filter(p=>p<=w+.01);return a[a.length-1]||0}const i=incFor(ex);return Math.max(0,r2(Math.floor(w/i+1e-9)*i))}
const START={'t-goblet':35,'t-rdl':30,'t-bss':15,'t-hip-thrust':35,'t-calf':15,'t-calf-seat':25,'t-floor-press':30,'t-row':30,'t-bent-row':25,'t-floor-fly':15,'t-pullover':25,'t-crunch':15,'t-ohp':20,'t-lat-raise':10,'t-rear-delt':10,'t-close-press':20,'t-curl':15,'t-oh-ext':25,'t-hammer':15,'t-rev-curl':10,'t-wrist-curl':15,
  'g-leg-press':90,'g-hack-squat':45,'g-smith-squat':45,'g-db-rdl':30,'g-leg-ext':50,'g-calf-stand':70,'g-calf-lp':90,'g-leg-curl-seat':50,'g-leg-curl-lying':40,'g-calf-seat':45,'g-hip-thrust-m':70,'g-db-hip-thrust':35,'g-db-bss':15,'g-back-ext':10,'g-db-calf-single':15,
  'g-incline-db':30,'g-incline-press-m':50,'g-lat-pd':80,'g-assist-pullup':90,'g-chest-press':60,'g-db-bench':30,'g-cs-row-m':60,'g-cable-row':70,'g-cable-fly-lh':10,'g-pec-deck':50,'g-straight-arm':25,'g-face-pull':25,'g-db-pullover':25,'g-cable-crunch':40,'g-ab-machine':50,
  'g-db-ohp':20,'g-shoulder-press-m':40,'g-cable-lat':5,'g-db-lat-raise':10,'g-rev-pecdeck':40,'g-db-reardelt':10,'g-assist-dip':80,'g-seated-dip':70,'g-assist-chin':90,'g-underhand-pd':70,'g-oh-cable-tri':25,'g-pushdown':30,'g-incline-curl':15,'g-preacher-m':30,'g-rev-cable-curl':20,'g-ez-rev-curl':30,'g-db-wrist-curl':15,'g-cable-wrist':20,'g-pallof-cable':15,
  'h-bss':15,'h-bb-rdl':75,'h-bb-hip-thrust':95,'h-sissy':0,'h-calf-single':15,'h-calf-seated':25,'h-db-bench':30,'h-cs-row':25,'h-incline-db':25,'h-bb-row':65,'h-db-fly':15,'h-pullover':20,'h-crunch':10,'h-db-ohp':20,'h-lat-raise':10,'h-rear-delt':10,'h-crush-press':20,'h-hammer':20,'h-skull':30,'h-ez-curl':40,'h-ez-rev-curl':30,'h-wrist-curl':15};
const BANDS=['Heavy','Medium','Light','None'];
const ADDED={'h-pullup':'Add load: hold a dumbbell between the feet.','h-chinup':'Add load: hold a dumbbell between the feet.','h-knee-raise':'Add load: hold a dumbbell between the feet.','h-rev-crunch':'Add load: hold a dumbbell between the feet.','g-captain':'Add load: hold a dumbbell between the feet.','g-rev-crunch-bench':'Add load: hold a dumbbell between the feet.','h-slide-curl':'Add load: hold a plate on the hips.','h-rollout':'Add range: start further forward so the roll is longer.'};
function historyRows(ex,excludeId){const out=[];sessionsArr().forEach(s=>{if(s.id===excludeId)return;(s.lifts||[]).forEach(l=>{if(l.exId!==ex.id)return;const w=(l.sets||[]).filter(x=>x.k==='w'&&x.reps!=null&&String(x.reps)!=='');if(w.length)out.push({date:s.date,sets:w})})});return out}
function lastSet1(ex){const h=historyRows(ex);if(!h.length)return null;const l=h[h.length-1],s=l.sets[0];return{weight:Number(s.wt)||0,reps:Number(s.reps)||0,band:s.band||'',date:l.date}}
const neckNoPlate=()=>trainingWeek(logicalToday())<4;
function decide(ex){const last=lastSet1(ex),[lo,hi]=RANGES[ex.type];
  if(ex.prog==='neck'){if(neckNoPlate())return{weight:0,reason:'No plate until training week 4. Neck muscles adapt slowly.'};
    if(!last)return{weight:0,reason:'No plate. Add 2.5 lb when set 1 reaches 25 reps.'};
    if(last.reps>=25){const w=r2(last.weight+2.5);return{weight:w,reason:`${lb(w)} lb. Increased from ${lb(last.weight)}: set 1 reached 25 reps last session.`}}
    return{weight:last.weight,reason:`${lb(last.weight)} lb. Unchanged: set 1 was ${last.reps} reps; target ${last.reps+1}.`}}
  if(ex.prog==='band'){if(!last)return{weight:ex.eq==='cable'?START[ex.id]||10:0,band:'Medium',reason:'First session. Choose a resistance that brings failure in range.'};
    if(last.reps>=hi)return{weight:ex.eq==='cable'?step(last.weight,ex,1):0,band:last.band,reason:`Set 1 reached ${last.reps} reps. ${ex.eq==='cable'?'Weight increased one step.':'Step one foot further from the anchor or use a heavier band.'}`};
    return{weight:last.weight,band:last.band,reason:`Unchanged: set 1 was ${last.reps} reps; target ${last.reps+1}.`}}
  if(ex.prog==='assisted'){if(!last){const a=START[ex.id]||80;return{weight:a,reason:`${lb(a)} lb assistance. Estimate. Machine stacks vary.`}}
    if(last.reps>=hi){const w=Math.max(0,step(last.weight,ex,-1));return{weight:w,reason:w===0?'Assistance is at zero. From here the bodyweight rule applies.':`${lb(w)} lb assistance. Reduced from ${lb(last.weight)}: set 1 reached ${last.reps} reps.`}}
    if(last.reps<lo){const w=step(last.weight,ex,1);return{weight:w,reason:`${lb(w)} lb assistance. Increased from ${lb(last.weight)}: set 1 was ${last.reps} reps.`}}
    return{weight:last.weight,reason:`${lb(last.weight)} lb assistance. Unchanged: set 1 was ${last.reps} reps; target ${last.reps+1}.`}}
  if(ex.prog==='bwBand'){if(!last)return{weight:0,band:'Heavy',reason:'First session: start with the heavy band.'};
    const bi=Math.max(0,BANDS.indexOf(last.band||'Heavy'));
    if(last.reps>=10&&bi<3)return{weight:0,band:BANDS[bi+1],reason:`Band to ${BANDS[bi+1]}: set 1 reached ${last.reps} reps on ${BANDS[bi]}.`};
    if(last.reps<6&&bi>0)return{weight:0,band:BANDS[bi-1],reason:`Band to ${BANDS[bi-1]}: set 1 was ${last.reps} reps, below 6.`};
    if(last.reps>=hi&&bi===3)return{weight:0,band:'None',reason:`Set 1 reached ${last.reps} reps unassisted. ${ADDED[ex.id]||''}`};
    return{weight:0,band:BANDS[bi],reason:`Unchanged on ${BANDS[bi]}: set 1 was ${last.reps} reps; target ${last.reps+1}.`}}
  if(ex.prog==='bw'){if(!last)return{weight:0,reason:'Bodyweight. Log the reps completed in perfect form.'};
    if(last.reps>=hi)return{weight:last.weight,reason:`Set 1 reached ${last.reps} reps. ${ADDED[ex.id]||'Add load.'}`};
    return{weight:last.weight,reason:`Unchanged: set 1 was ${last.reps} reps; target ${last.reps+1}.`}}
  if(!last){const w=roundDown(START[ex.id]||10,ex);return{weight:w,reason:`${lb(w)} lb. ${['machine','cable'].includes(ex.eq)?'Estimate. Machine stacks vary.':'Estimate for a first session.'}`}}
  if(last.reps>=hi){const w=step(last.weight,ex,1);return{weight:w,reason:`${lb(w)} lb. Increased from ${lb(last.weight)}: set 1 reached ${last.reps} reps last session.`}}
  if(last.reps<lo){const w=step(last.weight,ex,-1);return{weight:w,reason:`${lb(w)} lb. Decreased from ${lb(last.weight)}: set 1 was ${last.reps} reps, below ${lo}.`}}
  return{weight:last.weight,reason:`${lb(last.weight)} lb. Unchanged: set 1 was ${last.reps} reps; target ${last.reps+1}.`}}
function planned(ex){const d=decide(ex),g=reentryGap();
  if(g&&d.weight>0&&ex.prog!=='assisted'&&lastSet1(ex)){const w=roundDown(d.weight*.9,ex);return Object.assign(d,{weight:w,reason:`${lb(w)} lb. Re-entry: 90% of the planned load, rounded down. ${plural(g,'day')} since the last session.`})}
  d.calibrate=['load','assisted'].includes(ex.prog)&&(isCalibration()||!lastSet1(ex));return d}
function loadText(ex,w){if(w==null||w==='')return'';const n=Number(w);
  if(ex.prog==='assisted')return`${lb(n)} lb assistance`;if(['bw','bwBand'].includes(ex.prog)&&!n)return'Bodyweight';
  if(ex.eq==='plate')return n===0?'No plate':`${lb(n)} lb plate`;
  if(ex.eq==='dbAdj')return ex.single?`${lb(n)} lb dumbbell`:`${lb(n)} lb each`;
  if(ex.eq==='dbGym'||ex.eq==='dbHome')return ex.perSide||/single|wrist|pullover|calf/.test(ex.id)?`${lb(n)} lb dumbbell`:`${lb(n)} lb each`;
  if(ex.eq==='barbell'||ex.eq==='ez')return`${lb(n)} lb total`;if(ex.eq==='band')return'';return`${lb(n)} lb on the stack`}
function warmupPlan(list){const warmed=new Set(),out={};list.forEach(({ex})=>{let n;
  if(['bw','bwBand','assisted'].includes(ex.prog)||ex.eq==='band'||ex.type==='neck')n=1;
  else{const fresh=ex.mus.some(m=>!warmed.has(m));n=!fresh?0:(warmed.size===0?2:1)}
  ex.mus.forEach(m=>warmed.add(m));out[ex.id]=n});return out}
function warmupSets(ex,w,n){w=Number(w)||0;if(ex.type==='neck')return[{wt:0,t:15}];
  if(['bw','bwBand','assisted'].includes(ex.prog)||ex.eq==='band')return[{wt:ex.prog==='assisted'?w:0,t:5}];
  if(n>=2)return[{wt:roundDown(w*.5,ex),t:8},{wt:roundDown(w*.75,ex),t:4}];if(n===1)return[{wt:roundDown(w*.6,ex),t:6}];return[]}
function restAfter(item,kind){if(kind==='u')return REST.warmup;if(item.pair)return REST.pair;return REST[item.ex.type]||90}
function estimate(key,loc,size){const list=listFor(key,loc,size),wp=warmupPlan(listFor(key,loc,'full'));let sets=0,rest=0;
  list.forEach(it=>{for(let i=0;i<(wp[it.ex.id]||0);i++){sets++;rest+=REST.warmup}for(let i=0;i<it.ex.sets;i++){sets++;rest+=restAfter(it,'w')}});
  return Math.round(5+(sets*SET_SEC+rest)/60)}
const e1rm=(w,r)=>w*(1+r/30);
function bestOf(ex,rows){let b=null;rows.forEach(r=>r.sets.forEach(s=>{const w=Number(s.wt)||0,n=Number(s.reps)||0;if(!n)return;
  const v=ex.prog==='load'&&w>0?e1rm(w,n):(['bw','bwBand'].includes(ex.prog)&&!w?n:null);if(v==null)return;if(!b||v>b.v)b={v,w,n}}));return b}

/* ───── recommendation ───── */
function recommend(t){t=t||logicalToday();
  if(weekOffActive(t))return{type:'off'};
  const mon=mondayOf(t),done=weekKeys(mon),doneN=countWeek(mon);
  const dLeft=daysBetween(t,addDays(mon,6))+1,todays=sessOn(t),yest=sessOn(addDays(t,-1));
  const remaining=activeKeys(mon).filter(k=>!done[k]);
  const behind=remaining.length>dLeft-(todays.length?1:0);
  if(!remaining.length)return{type:'met',doneN};
  if(todays.length&&!behind)return{type:'done',doneN,remaining,dLeft};
  const todayRes=todays.some(s=>SESS[s.key].kind==='res'),todayCar=todays.some(s=>SESS[s.key].kind==='cardio');
  const yRes=yest.find(s=>SESS[s.key].kind==='res'),dow=dowOf(t);
  const scored=remaining.map(k=>{const sd=SESS[k];let sc=sd.prio||0;const why=[];
    if(sd.kind==='res')sc+=3;
    const ld=lastDoneDate(k,t),since=ld?daysBetween(ld,t):null;sc+=Math.min(since==null?14:since,14)/2;
    why.push(since==null?'Not done yet in this program.':`Last done ${plural(since,'day')} ago.`);
    if(k==='long'&&dow===4){sc+=8;why.push('Thursday: run club counts toward this session.')}
    if(sd.kind==='res'&&yRes){sc-=6;why.push(`Yesterday was ${SESS[yRes.key].name}. Ranked lower so muscles recover.`)}
    if(sd.kind==='res'&&!yRes)why.push('No resistance session yesterday.');
    if(k==='hiit'&&yest.some(s=>s.key==='legs'))sc-=3;
    if(k==='legs'&&yest.some(s=>s.key==='hiit'))sc-=3;
    if((dow===1||dow===3)&&(k==='hiit'||k==='moderate')){sc+=1.5;why.push(`${DOW[dow]}: evening plans. This is one of the shorter sessions.`)}
    if(todayRes&&sd.kind==='res')sc-=20;if(todayCar&&sd.kind==='cardio')sc-=20;
    return{k,sc,why}}).sort((a,b)=>b.sc-a.sc);
  return{type:'session',key:scored[0].k,why:scored[0].why,doneN,remaining,dLeft,behind,second:todays.length>0}}

/* ───── stats (objective counts, no points) ───── */
const sessionMinutes=s=>(s.entries||[]).reduce((n,e)=>n+(Number(e.min)||0),0);
function workSets(s){let n=0;(s.lifts||[]).forEach(l=>(l.sets||[]).forEach(x=>{if(x.k==='w'&&String(x.reps||'')!=='')n++}));return n}
function stats(){const arr=sessionsArr(),weeks={};arr.forEach(s=>{const m=mondayOf(s.date);(weeks[m]=weeks[m]||new Set()).add(s.key)});
  return{sessions:arr.length,res:arr.filter(s=>SESS[s.key].kind==='res').length,cardio:arr.filter(s=>SESS[s.key].kind==='cardio').length,
    gym:arr.filter(s=>s.loc==='gym'||SESS[s.key].kind==='cardio').length,weeksFull:Object.entries(weeks).filter(([m,k])=>activeKeys(m).every(x=>k.has(x))).length,
    prs:arr.reduce((n,s)=>n+(s.prs||[]).length,0),minutes:arr.reduce((n,s)=>n+sessionMinutes(s),0),sets:arr.reduce((n,s)=>n+workSets(s),0)}}
function proteinWeek(t){let n=0;for(let i=0;i<7;i++)if(D.protein[addDays(t,-i)])n++;return n}
function proteinCard(t){const on=!!D.protein[t],n=proteinWeek(t);
  return`<div class="card"><div class="row" style="border:0;padding:0"><span><span style="font-weight:600">Protein: about ${SET().protein} g today</span><br><span class="tiny">Reached on ${n} of the last 7 days</span></span>
  <button class="chk${on?' on':''}" data-protein="${t}" aria-pressed="${on}" aria-label="Protein target reached today" style="flex:none"></button></div></div>`}
const RAMP_WEEKS=4,EARLY_IV_WEEKS=6;
function activeKeys(mon){const w=trainingWeek(mon);return w>=1&&w<=RAMP_WEEKS?KEYS.filter(k=>k!=='hiit'):KEYS}
const tgt=mon=>activeKeys(mon).length,tgtNow=()=>tgt(mondayOf(logicalToday()));
function countWeek(mon,excl){const d=weekKeys(mon,excl);return activeKeys(mon).filter(k=>d[k]).length}
const earlyIv=o=>!!(o&&o.hr)&&trainingWeek(logicalToday())<=EARLY_IV_WEEKS;
const ivRounds=(o,size)=>size==='short'||earlyIv(o)?o.minR:o.maxR;
function photosDue(){const w=calWeek(logicalToday());if(!w)return false;const from=addDays(progStart(),Math.floor((w-1)/4)*28);return!Object.values(D.body).some(b=>b.date>=from&&b.photos)}
function last4(){const mon=mondayOf(logicalToday());let done=0,target=0;for(let i=1;i<=4;i++){const m=addDays(mon,-7*i);if(m<mondayOf(progStart())||weekOffActive(m))continue;target+=tgt(m);done+=countWeek(m)}return{done,target}}
function bodyDue(){const w=calWeek(logicalToday());if(!w)return false;const from=addDays(progStart(),Math.floor((w-1)/2)*14);return!Object.values(D.body).some(b=>b.date>=from&&b.waist)||photosDue()}
function backupAge(){const b=SET().lastBackup;if(!b)return null;return daysBetween(b,logicalToday())}

/* ───── state ───── */
const S={tab:'today',view:null,pick:null,detail:null,session:null,restEndsAt:null,restTotal:0,summary:null,discardArm:false,exLoc:null,bodyDraft:{},popId:null};
const IDLE_MS=3*3600e3;
function hasActivity(s){if(!s)return false;if(s.kind==='cardio')return(s.entries||[]).length>0||!!(s.iv&&s.iv.at);return(s.lifts||[]).some(l=>l.sets.some(x=>x.done||String(x.reps)!==''))}
function ivMinutes(s){const iv=s.iv;if(!iv||!iv.at)return 0;return Math.max(1,Math.round((Math.min(now(),iv.at+(iv.work+iv.easy)*iv.rounds*1000)-iv.at)/60000))}
function recordFrom(s){const rec={id:s.id,date:s.date,key:s.key,kind:s.kind,size:s.size,startedAt:s.startedAt,endedAt:s.touchedAt||now(),week:s.week};
  if(s.kind==='cardio'){rec.entries=(s.entries||[]).slice();if(s.iv&&s.iv.at)rec.entries.push({mod:'Intervals',min:String(ivMinutes(s)),hr:''});rec.option=s.option||''}
  else{rec.loc=s.loc;rec.lifts=s.lifts.map(l=>({exId:l.exId,swappedFrom:l.swappedFrom||null,sets:l.sets.filter(x=>String(x.reps)!==''||x.done).map(x=>({k:x.k,wt:x.wt,reps:x.reps,band:x.band}))})).filter(l=>l.sets.length);
    rec.prs=s.lifts.filter(l=>l.pr).map(l=>({exId:l.exId,text:l.prText}))}
  return rec}
/* every change saves the session to the log; nothing waits for a Save button */
function persist(){const s=S.session;if(s){s.restEndsAt=S.restEndsAt;s.restTotal=S.restTotal;s.touchedAt=now();D.active=s;if(hasActivity(s))D.sessions[s.id]=recordFrom(s);else delete D.sessions[s.id]}else D.active=null;save()}
function isStale(s){return s.date!==logicalToday()||now()-(s.touchedAt||s.startedAt)>IDLE_MS}
function autoClose(){const s=S.session||D.active;if(!s||!isStale(s))return false;S.session=s;const had=hasActivity(s),name=SESS[s.key].name,d=s.date;closeSession(false);
  if(had)toast('Session saved automatically',`${name}, ${fmtLong(d)}.`);return true}
function restoreActive(){if(!D.active)return;S.session=D.active;S.restEndsAt=D.active.restEndsAt||null;S.restTotal=D.active.restTotal||0;
  if(!autoClose()){S.tab='train';S.view='session'}}

/* ───── sessions ───── */
function liftRow(ex,nw,pair){const nsets=ex.sets;ex=EX[ex.id]||ex;const pl=planned(ex);
  const warm=warmupSets(ex,pl.weight,nw).map(w=>({k:'u',wt:lb(w.wt),reps:'',t:w.t,band:'',done:false}));
  const work=Array.from({length:nsets},()=>({k:'w',wt:pl.weight!=null?lb(pl.weight):'',reps:'',band:pl.band||'',done:false}));
  return{exId:ex.id,pair:pair||null,reason:pl.reason,cal:!!pl.calibrate,nsets,sets:warm.concat(work)}}
function build(key,size,loc){const t=logicalToday(),sd=SESS[key];
  const base={id:`${t}-${key}-${now()}`,date:t,key,kind:sd.kind,size,startedAt:now(),week:trainingWeek(t)};
  if(sd.kind==='cardio')return Object.assign(base,{entries:[],option:key==='hiit'?'A':key==='moderate'?'S':'',warmDone:true,draft:{mod:key==='long'&&dowOf(t)===4?'Run club':'',min:'',hr:''}});
  const list=listFor(key,loc,size),wp=warmupPlan(listFor(key,loc,'full'));
  return Object.assign(base,{loc,warmDone:false,warmIdx:0,warmAt:null,reentry:reentryGap(),estimate:estimate(key,loc,size),lifts:list.map(it=>liftRow(it.ex,wp[it.ex.id]||0,it.pair))})}
function start(key,size){if(S.session)closeSession(false);S.session=build(key,size,SET().location);S.restEndsAt=null;S.restTotal=0;persist();unlockAudio();wake();go(()=>{S.tab='train';S.view='session';S.summary=null})}
function closeSession(show){const s=S.session;if(!s)return;const mon=mondayOf(s.date),had=hasActivity(s);
  if(had){const rec=recordFrom(s);if(show)rec.endedAt=now();D.sessions[rec.id]=rec;
    if(show)S.summary={rec,beforeN:countWeek(mon,rec.id),afterN:countWeek(mon),tgt:tgt(mon),gap:(()=>{const a=sessionsArr().filter(x=>x.id!==rec.id&&x.date<=rec.date);return a.length?daysBetween(a[a.length-1].date,rec.date):null})()}}
  else delete D.sessions[s.id];
  S.session=null;S.discardArm=false;stopRest();releaseWake();persist();
  if(show)go(()=>{S.view=had?'summary':null;if(!had)S.tab='today'});else{S.view=null}}
function finish(){closeSession(true)}
function discard(){const s=S.session;if(s)delete D.sessions[s.id];S.session=null;stopRest();releaseWake();persist();S.discardArm=false;go(()=>{S.view=null})}
function notAtGym(i){const row=S.session.lifts[i],ex=EX[row.exId];SET().unavailable[ex.id]=true;save();swap(i);toast('Marked as not at this gym',`${ex.name} is replaced from now on. Plan → Gym equipment reverses this.`)}
function swap(i){const row=S.session.lifts[i],ex=EX[row.exId],altId=ALT[ex.id];if(!altId)return;let alt=EX[altId];if(alt.smith&&!SET().smith&&ALT[altId]&&ALT[altId]!==ex.id)alt=EX[ALT[altId]];
  const n=liftRow(alt,row.sets.filter(x=>x.k==='u').length,row.pair);n.swappedFrom=ex.id;S.session.lifts[i]=n;persist();render();toast('Alternate in use',`${alt.name} replaces ${ex.name} for this session.`)}
function later(i){const l=S.session.lifts,row=l[i],move=[l.splice(i,1)[0]];if(row.pair){const j=l.findIndex(r=>r.exId===row.pair);if(j>=0)move.push(l.splice(j,1)[0])}move.forEach(r=>l.push(r));persist();render()}
function checkPR(i){const row=S.session.lifts[i],ex=EX[row.exId];if(isCalibration())return;
  const hist=historyRows(ex,S.session.id);if(!hist.length)return;const prev=bestOf(ex,hist);if(!prev)return;
  const cur=bestOf(ex,[{sets:row.sets.filter(x=>x.k==='w'&&String(x.reps)!=='')}]);if(!cur||cur.v<=prev.v+1e-6)return;
  const f=b=>ex.prog==='load'?`${lb(b.w)} lb × ${b.n}`:`${b.n} reps`;const text=`${ex.name}: ${f(cur)}. Previous best: ${f(prev)}.`;
  if(row.prText!==text){row.pr=true;row.prText=text;toast('Personal record',text)}}

/* ───── timers, audio, wake lock ───── */
let actx=null;function unlockAudio(){try{if(!actx)actx=new(window.AudioContext||window.webkitAudioContext)();if(actx.state==='suspended')actx.resume()}catch(e){}}
function chime(){try{if(!actx)return;[0,.14].forEach((d,i)=>{const o=actx.createOscillator(),g=actx.createGain();o.type='sine';o.frequency.value=i?880:660;g.gain.setValueAtTime(0,actx.currentTime+d);g.gain.linearRampToValueAtTime(.18,actx.currentTime+d+.02);g.gain.exponentialRampToValueAtTime(.001,actx.currentTime+d+.5);o.connect(g);g.connect(actx.destination);o.start(actx.currentTime+d);o.stop(actx.currentTime+d+.55)})}catch(e){}}
function tick(){try{if(!actx)return;const o=actx.createOscillator(),g=actx.createGain();o.frequency.value=740;g.gain.setValueAtTime(.12,actx.currentTime);g.gain.exponentialRampToValueAtTime(.001,actx.currentTime+.18);o.connect(g);g.connect(actx.destination);o.start();o.stop(actx.currentTime+.2)}catch(e){}}
let wl=null;async function wake(){try{if('wakeLock'in navigator&&!wl){wl=await navigator.wakeLock.request('screen');wl.addEventListener&&wl.addEventListener('release',()=>{wl=null})}}catch(e){}}
function releaseWake(){try{if(wl){wl.release();wl=null}}catch(e){}}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){if(autoClose())render();if(S.session)wake();paint()}});
setInterval(()=>{if(autoClose())render()},60000);
function startRest(sec){S.restTotal=sec;S.restEndsAt=now()+sec*1000;persist();renderRest()}
function stopRest(){S.restEndsAt=null;S.restTotal=0;renderRest()}
const restLeft=()=>S.restEndsAt==null?null:Math.max(0,Math.ceil((S.restEndsAt-now())/1000));
function logIntervals(){const s=S.session;if(!s||!s.iv||!s.iv.at)return;const o=(SESS[s.key].options||[]).find(x=>x.id===s.option);s.entries.push({mod:o?o.n.replace(/^[A-D]\. /,'').replace(/ \(.*\)$/,''):'Intervals',min:String(ivMinutes(s)),hr:''});s.iv=null;persist()}
function ivState(){const iv=S.session&&S.session.iv;if(!iv||!iv.at)return null;const cyc=iv.work+iv.easy,el=Math.floor((now()-iv.at)/1000),idx=Math.floor(el/cyc);
  if(idx>=iv.rounds)return{done:true,round:iv.rounds,phase:'done',left:0};const into=el%cyc,ph=into<iv.work?'work':'easy';return{done:false,round:idx+1,phase:ph,left:ph==='work'?iv.work-into:cyc-into}}
let lastLeft=null,lastPh=null;
function paint(){
  const left=restLeft(),rn=document.getElementById('restNum');
  if(rn&&left!==null){rn.textContent=left>0?mmss(left):'Rest complete';const pg=document.getElementById('restProg');if(pg)pg.style.width=`${S.restTotal?100*(1-left/S.restTotal):100}%`;}
  if(left===0&&lastLeft!==0&&lastLeft!==null){chime();const b=document.querySelector('.restbar');if(b)b.classList.add('done')}
  lastLeft=left;
  const el=document.getElementById('elapsed');if(el&&S.session)el.textContent=mmss(Math.round((now()-S.session.startedAt)/1000));
  const w=document.getElementById('warmNum');
  if(w&&S.session&&S.session.warmAt){const sec=Math.floor((now()-S.session.warmAt)/1000);
    if(sec>=WARMUP.length*60){chime();S.session.warmDone=true;S.session.warmAt=null;persist();go(()=>{});return}
    const idx=Math.min(WARMUP.length-1,Math.floor(sec/60));if(idx!==S.session.warmIdx){S.session.warmIdx=idx;tick();persist();render();return}
    const r=60-sec%60;w.textContent=mmss(r);const ring=document.getElementById('warmRing');if(ring)ring.style.strokeDashoffset=String(565.5*(1-r/60))}
  const iv=document.getElementById('ivNum');
  if(iv){const st=ivState();if(st){iv.textContent=mmss(st.left);const p=document.getElementById('ivPh');if(p)p.textContent=st.done?'Complete':st.phase==='work'?'Work':'Easy';
    const r=document.getElementById('ivRd');if(r)r.textContent=`Round ${st.round} of ${S.session.iv.rounds}`;if(st.done){logIntervals();chime();render();return}const key=st.done?'done':st.phase+st.round;if(lastPh!==null&&key!==lastPh)(st.done?chime:tick)();lastPh=key}}else lastPh=null}
setInterval(paint,250);

/* ───── toast ───── */
let toastT=null;function toast(title,msg){const slot=document.getElementById('toastSlot');slot.innerHTML=`<div class="toast" role="status"><b>${esc(title)}</b>${esc(msg)}</div>`;clearTimeout(toastT);toastT=setTimeout(()=>{slot.innerHTML=''},4500)}

/* ───── render ───── */
const ICON={
  today:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
  train:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M7 12h10M4 9.5v5M7 8v8M17 8v8M20 9.5v5"/></svg>',
  progress:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M5 19V13M10 19V9M15 19V11M20 19V5"/></svg>',
  music:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/></svg>',
  plan:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="5" width="16" height="15" rx="2.5"/><path d="M4 10h16M9 3v4M15 3v4"/></svg>'};
const TABS=[['today','Today'],['train','Train'],['progress','Progress'],['music','Music'],['plan','Plan']];
const BACK='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>';
function render(){resolveWeekOff();const app=document.getElementById('app');let body;
  if(S.detail)body=vDetail();else if(S.tab==='today')body=vToday();else if(S.tab==='train')body=vTrain();else if(S.tab==='progress')body=vProgress();else if(S.tab==='music')body=vMusic();else body=vPlan();
  app.innerHTML=`<main class="${S.anim?'view':''}"><div class="wrap">${body}</div></main>`;S.anim=false;
  document.getElementById('tabbar').innerHTML=`<div>${TABS.map(([id,n])=>`<button data-tab="${id}" class="${S.tab===id?'on':''}" aria-current="${S.tab===id?'page':'false'}">${ICON[id]}<span>${n}</span></button>`).join('')}</div>`;
  if(S.popId){const p=document.querySelector(`[data-done="${S.popId}"]`);if(p)p.classList.add('pop');S.popId=null}
  renderRest();paint()}
/* navigation with a transition; in-place updates use render() and do not animate */
const scroller=()=>document.getElementById('app');
function go(fn){const run=()=>{fn();render();scroller().scrollTo(0,0)};
  if(document.startViewTransition&&!reduced())document.startViewTransition(run);else{S.anim=!reduced();run()}}
function renderRest(){const slot=document.getElementById('restSlot'),left=restLeft();
  if(left===null||!S.session){if(slot.firstChild)slot.innerHTML='';return}
  if(slot.querySelector('.restbar')&&slot.dataset.total===String(S.restTotal)+S.restEndsAt){return}
  slot.dataset.total=String(S.restTotal)+S.restEndsAt;
  slot.innerHTML=`<div class="restbar${left===0?' done':''}"><div><div><div class="tiny">Rest · ${S.restTotal} s</div><div class="t" id="restNum">${left>0?mmss(left):'Rest complete'}</div></div><span style="flex:1"></span>
  <button class="btn sm" data-rest-add="1">+30 s</button><button class="btn sm" data-rest-stop="1">${left===0?'Close':'Skip'}</button><i class="prog" id="restProg"></i></div></div>`}
const top=(t,back,right)=>`<div class="top">${back?`<button class="back" data-back="1" aria-label="Back">${BACK}${esc(back)}</button>`:''}</div><h1 class="title">${esc(t)}</h1>${right?`<p class="kicker">${esc(right)}</p>`:'<div style="height:16px"></div>'}`;
const seg=(name,val,opts)=>`<div class="seg" role="group">${opts.map(([v,l])=>`<button data-${name}="${v}" class="${val===v?'on':''}" aria-pressed="${val===v}">${l}</button>`).join('')}</div>`;
const weekBar=(n,anim,tot)=>{tot=tot||tgtNow();return`<div class="week" aria-label="${n} of ${tot} sessions">${Array.from({length:tot},(_,i)=>`<i class="${i<n?'on':''}"><b style="${anim&&i<n?`transition-delay:${i*70}ms`:''}"></b></i>`).join('')}</div>`};
function musicFor(key,warm){const m=MOODS[SET().music[warm?'warm':key]]||MOODS.rock;return m}
const musicCard=(key,warm)=>{const m=musicFor(key,warm);return`<a class="music" href="${esc(m.url)}" target="_blank" rel="noopener"><span class="t"><b>Music</b>${esc(m.n)}</span><span class="go">Open in Spotify</span></a>`};
function weekLine(){const t=logicalToday(),w=trainingWeek(t);if(!w)return`Program starts ${fmtLong(progStart())}`;return isCalibration()?'Training week 1 · Calibration week':`Training week ${w}`}

function vToday(){const t=logicalToday(),rec=recommend(t),wo=weekOffStatus(),done=weekKeys(mondayOf(t)),doneN=countWeek(mondayOf(t)),T=tgtNow(),ramp=T<KEYS.length;let card='';
  if(S.session)card=`<div class="card accent"><p class="label acc">In progress</p><div class="name">${esc(SESS[S.session.key].name)}</div><p class="p small">Saved automatically as you log.</p><div class="pair"><button class="btn pri" data-go-session="1">Return to session</button><button class="btn" data-finish="1">Done</button></div></div>`;
  else if(rec.type==='off')card=`<div class="card"><p class="label">Week off</p><div class="name">Day ${wo.day} of 7</div><p class="p small">No structured training. Walking is allowed. Nothing counts as missed this week.</p></div>`;
  else if(rec.type==='met')card=`<div class="card"><p class="label">This week</p><div class="name">Target met</div><p class="p small">${T} of ${T} sessions completed. Rest, or choose an extra session below.</p></div>`;
  else if(rec.type==='done')card=`<div class="card"><p class="label">Today</p><div class="name">Session logged</div><p class="p small">${plural(rec.remaining.length,'session')} remain this week, with ${plural(rec.dLeft-1,'day')} left after today. Rest is recommended. A second session today also counts.</p></div>`;
  else{const sd=SESS[rec.key];let inner='';
    if(sd.kind==='res'){const loc=SET().location,first=listFor(rec.key,loc,'full')[0].ex,pl=planned(first),est=estimate(rec.key,loc,'full');
      inner=`${seg('loc',loc,LOCS)}<div class="row"><span>First</span><span class="v">${esc(first.name)}</span></div><div class="row"><span>Load</span><span class="v">${esc(loadText(first,pl.weight)||'—')}</span></div><div class="row"><span>Estimated</span><span class="v num">${est} min · Short ${estimate(rec.key,loc,'short')} min</span></div>`}
    else inner=`<div class="row"><span>Target</span><span class="v">${sd.min}–${sd.max} min</span></div><div class="row"><span>Intensity</span><span class="v">${esc(sd.zone.replace('Apple Watch ','').replace(' for the full duration.',''))}</span></div>`;
    card=`<div class="card accent"><p class="label acc">Recommended ${rec.second?'second session ':''}today</p><div class="name">${esc(sd.name)}</div>
    <ul class="reasons">${rec.why.map(w=>`<li>${esc(w)}</li>`).join('')}${rec.behind?`<li>${plural(rec.remaining.length,'session')} remain and ${plural(rec.dLeft,'day')} are left. Two sessions in one day count: one cardio and one resistance.</li>`:''}</ul>
    ${inner}<div class="pair"><button class="btn pri" data-start="${rec.key}|full">Start</button><button class="btn" data-start="${rec.key}|short">Short</button></div>${musicCard(rec.key,isCalibration()&&sd.kind==='res')}</div>`}
  const reco=rec.type==='session'&&!S.session?rec.key:null;
  const plate=k=>{const d=done[k];return`<button class="plate${d?' done':''}${reco===k?' reco':''}" data-pick="${k}"><span class="n">${esc(SESS[k].name)}</span><span class="s">${d?'Done '+DOW[dowOf(d)].slice(0,3):reco===k?'Today':ramp&&k==='hiit'?'From week '+(RAMP_WEEKS+1):SESS[k].kind==='res'?'Resistance':'Cardio'}</span></button>`};
  const four=last4(),ba=backupAge(),gap=reentryGap(),days=daysBetween(t,SET().targetDate);
  return`${top(DOW[dowOf(t)],null,`${fmtMD(t)} · ${weekLine()}`)}
  ${gap&&!S.session?`<div class="card"><p class="label">Returning</p><p class="p small">${plural(gap,'day')} since the last session. Loads for the next resistance session are set to 90%.</p></div>`:''}
  ${card}
  <div class="card"><div class="count"><span class="big num">${doneN} of ${T}</span><span class="small">sessions this week</span></div>${weekBar(doneN,true)}${ramp?`<p class="tiny" style="margin-top:8px">Weeks 1–${RAMP_WEEKS}: 5 sessions. Intervals are added from week ${RAMP_WEEKS+1}.</p>`:''}
  <div class="plates">${RES_KEYS.map(plate).join('')}${['long','moderate','hiit'].map(plate).join('')}</div><p class="tiny" style="margin:10px 2px 0">Tap any session to choose it instead.</p></div>
  ${proteinCard(t)}
  ${bodyDue()?`<div class="card"><p class="label">Body check</p><p class="p small">${photosDue()?'Waist measurement and three photos. About 3 minutes.':'Waist measurement. About 1 minute.'}</p><button class="btn" data-body="1">Start body check</button></div>`:''}
  <div class="card tight"><div class="row"><span>Last 4 full weeks</span><span class="v num">${four.target?`${four.done} of ${four.target} sessions`:'—'}</span></div>
  <div class="row"><span>${esc(fmtYear(SET().targetDate))}</span><span class="v num">${days<0?'Date passed':plural(days,'day')}</span></div>
  ${wo.available&&!wo.active?`<div class="row"><span>Week off</span><span class="v">Available</span></div>`:''}
  ${D.sessions&&Object.keys(D.sessions).length&&(ba==null||ba>=21)?`<button class="row link" data-tab="plan"><span>Last backup</span><span class="v">${ba==null?'None yet':plural(ba,'day')+' ago'} <span class="chev">›</span></span></button>`:''}</div>`}

function vTrain(){if(S.view==='summary'&&S.summary)return vSummary();
  if(S.session)return S.session.kind==='cardio'?vCardio():vRes();
  if(S.view==='pre'&&S.pick)return vPre(S.pick);if(S.view==='exercises')return vExercises();if(S.view==='body')return vBody();
  const rec=recommend(),done=weekKeys(mondayOf(logicalToday()));
  return`${top('Train',null,'Choose a session, or start the recommended one.')}
  <div class="card tight">${KEYS.map(k=>`<button class="row link" data-pick="${k}"><span><span style="font-weight:600">${esc(SESS[k].name)}</span><br><span class="tiny">${esc(SESS[k].focus)}</span></span><span class="v">${done[k]?'Done':rec.key===k?'<span style="color:var(--acc)">Recommended</span>':''} <span class="chev">›</span></span></button>`).join('')}</div>
  <p class="section">Reference</p><div class="card tight"><button class="row link" data-view="exercises"><span>Exercises and form</span><span class="chev">›</span></button><button class="row link" data-view="body"><span>Body check</span><span class="v">${bodyDue()?'Due':''} <span class="chev">›</span></span></button></div>`}
function vPre(key){const sd=SESS[key],done=weekKeys(mondayOf(logicalToday()))[key],extra=done?`<p class="tiny" style="margin:0 4px 12px">Already done this week on ${esc(fmtShort(done))}. An extra session is logged and does not change the weekly count.</p>`:'';
  if(sd.kind==='cardio')return`${top(sd.name,'Train',sd.focus)}${extra}<div class="card"><div class="big-figure num">${sd.min}–${sd.max}<span class="small"> min</span></div><p class="p">${esc(sd.zone)}</p>${key==='hiit'?`<p class="p"><b>${esc(hrText())}</b></p>`:''}${sd.check?`<p class="p small">${esc(sd.check)}</p>`:''}${SET().location==='travel'&&sd.away?`<p class="p small">Away from the gym: ${esc(sd.away)}</p>`:''}</div>
    <div class="card tight"><div class="row"><span>Plan</span><span class="v">${esc(sd.primary)}</span></div><div class="row"><span>Backup</span><span class="v">${esc(sd.backup)}</span></div>${sd.runClub?`<div class="row"><span>Run club</span><span class="v">${esc(sd.runClub)}</span></div>`:''}</div>
    ${musicCard(key)}<div class="pair"><button class="btn pri" data-start="${key}|full">Start</button><button class="btn" data-start="${key}|short">Short · ${sd.short} min</button></div>`;
  const loc=SET().location,list=listFor(key,loc,'full');
  return`${top(sd.name,'Train',`${sd.focus} · ${estimate(key,loc,'full')} min · Short ${estimate(key,loc,'short')} min`)}${seg('loc',loc,LOCS)}${extra}
  ${isCalibration()?`<div class="card"><p class="p small">Calibration week. Each exercise finds its starting weight.</p></div>`:''}
  ${loc==='travel'?`<p class="section">Plates for this session · today's loads and the next step up</p><div class="card tight">${packHtml([key])}</div>`:''}
  <div class="card tight">${list.map(it=>{const pl=planned(it.ex);return`<button class="row link" data-detail="${it.ex.id}"><span>${esc(it.ex.name)}<br><span class="tiny">${esc(loadText(it.ex,pl.weight)||pl.reason.split('.')[0])}${it.pair?' · paired':''}</span></span><span class="v num">${it.ex.sets} × ${RANGES[it.ex.type].join('–')} <span class="chev">›</span></span></button>`}).join('')}</div>
  ${musicCard(key,isCalibration())}<div class="pair"><button class="btn pri" data-start="${key}|full">Start</button><button class="btn" data-start="${key}|short">Short</button></div>`}

function vRes(){const s=S.session,sd=SESS[s.key];
  const head=`${top(sd.name,null,`${LOCNAME[s.loc]} · ${s.size==='short'?'Short':'Full'} · Estimated ${s.estimate} min`)}<div class="card tight"><div class="row"><span>Elapsed</span><span class="v num" id="elapsed">0:00</span></div>${autoNote()}</div>`;
  if(!s.warmDone){const i=s.warmIdx||0,b=WARMUP[i];
    return`${head}<div class="card" style="text-align:center"><p class="label">Warm-up · ${i+1} of ${WARMUP.length}</p>
    <div style="position:relative"><svg class="ring" viewBox="0 0 200 200" aria-hidden="true"><circle class="bg" cx="100" cy="100" r="90"/><circle class="fg" id="warmRing" cx="100" cy="100" r="90" stroke-dasharray="565.5" stroke-dashoffset="0" transform="rotate(-90 100 100)"/></svg>
    <div class="timer" id="warmNum" style="position:absolute;inset:0;margin:0;display:flex;align-items:center;justify-content:center;font-size:52px">1:00</div></div>
    <div class="name" style="font-size:24px;margin-top:14px">${esc(b.n)}</div><p class="p small">${esc(b.d)}</p>
    ${s.warmAt?'':`<button class="btn pri" data-warm-start="1">Start warm-up</button>`}<button class="btn quiet" data-warm-skip="1">Skip warm-up</button></div>
    <div class="card tight">${WARMUP.map((x,n)=>`<div class="row"><span style="${n===i?'font-weight:600':n<i?'color:var(--mute)':''}">${n+1}. ${esc(x.n)}</span><span class="v">1 min</span></div>`).join('')}</div>${musicCard(s.key,true)}`}
  const vol={};s.lifts.forEach(l=>{const ex=EX[l.exId],n=l.sets.filter(x=>x.k==='w'&&(x.done||String(x.reps)!=='')).length;ex.mus.forEach(m=>vol[m]=(vol[m]||0)+n)});
  const plan=volumePlan(s.key,s.loc,s.size);
  return`${head}${s.reentry?`<div class="card"><p class="p small">Re-entry: loads set to 90%. ${plural(s.reentry,'day')} since the last session.</p></div>`:''}
  ${s.lifts.map((row,ei)=>{const ex=EX[row.exId],[lo,hi]=RANGES[ex.type],note=SET().notes[ex.id],w0=(row.sets.find(x=>x.k==='w')||{}).wt,pair=row.pair?EX[row.pair]:null;let n=0;
    return`<div class="card ex" id="ex${ei}"><div class="exname">${esc(ex.name)}${row.pr?'<span class="pr">Personal record</span>':''}</div>
    <div class="tiny" style="margin-top:2px">${row.nsets||ex.sets} work sets · ${lo}–${hi} reps${ex.perSide?' per side':''}${pair?` · alternate with ${esc(pair.name)}`:''}</div>
    ${ex.subLabel&&ex.loc==='home'&&!SET().pullupBar?`<div class="tiny">${esc(ex.subLabel)}</div>`:''}
    ${note?`<div class="note">${esc(note)}</div>`:''}
    <div class="rule">${ex.type==='neck'?'Stop 2–3 reps short.':'Set 1: to failure. Count perfect-form reps only.'}</div>
    ${row.cal?`<div class="rule cal">Calibration: find a weight that brings failure at about ${ex.type==='compound'?8:12} reps. After the warm-up sets, do one set to failure and log it. Above the range, add weight; below it, remove weight. Rest 2:00 and repeat. Maximum 3 attempts. Use Add set for attempts.</div>`:''}
    <div class="fail"><b>Failure position.</b> ${esc(ex.fail)}</div>
    ${loadText(ex,w0)?`<div class="load">${esc(loadText(ex,w0))}</div>`:''}${platesText(ex,w0)?`<div class="tiny">${esc(platesText(ex,w0))}</div>`:''}<div class="reason">${esc(row.reason)}</div>
    ${row.swappedFrom?`<div class="tiny" style="margin-top:6px">Alternate for ${esc(EX[row.swappedFrom].name)}.</div>`:''}
    <div class="sets">${row.sets.map((x,si)=>{if(x.k==='w')n++;return setRow(ei,si,ex,x,n)}).join('')}</div>
    <div class="actions"><button class="btn sm" data-addset="${ei}">Add set</button>${s.loc==='gym'&&ALT[ex.id]?`<button class="btn sm" data-swap="${ei}">Machine taken</button>`:''}${s.loc==='gym'&&ex.machine&&ALT[ex.id]?`<button class="btn sm" data-nogym="${ei}">Not at this gym</button>`:''}<button class="btn sm" data-later="${ei}">Do later</button><button class="btn sm" data-detail="${ex.id}">Form</button>
    <a class="btn sm" href="${esc(ex.vid?ex.vid.url:VIDEO_SEARCH(ex))}" target="_blank" rel="noopener">${ex.vid?'Video':'Find a video'}</a></div></div>`}).join('')}
  <p class="section">Work sets logged</p><div class="card tight">${Object.keys(plan).map(m=>`<div class="row"><span>${esc(m)}</span><span class="v num">${vol[m]||0} of ${plan[m]}</span></div>`).join('')}</div>
  ${s.size==='short'?'<p class="tiny" style="margin:0 4px">A Short session counts as completed.</p>':''}
  <button class="btn pri" data-finish="1">Done</button><button class="btn danger" data-discard="1">${S.discardArm?'Tap again to delete this session':'Delete session'}</button>`}
function autoNote(){return`<div class="row"><span class="small">Saved automatically as you log. Unchecked sets are fine. It closes on its own after 3 hours without activity or at the end of the day.</span><button class="btn sm" data-finish="1" style="flex:none">Done</button></div>`}
function setRow(ei,si,ex,x,n){const a=`data-e="${ei}" data-s="${si}"`;
  const first=ex.prog==='bwBand'&&x.k==='w'?`<select class="inp" ${a} data-f="band" aria-label="Band">${BANDS.map(b=>`<option ${x.band===b?'selected':''}>${b}</option>`).join('')}</select>`
   :ex.eq==='band'?`<input class="inp" type="text" placeholder="Band, distance" value="${esc(x.band)}" ${a} data-f="band" aria-label="Band">`
   :ex.prog==='bw'&&x.k==='w'&&!Number(x.wt)?`<input class="inp" type="number" inputmode="decimal" placeholder="Added lb" value="" ${a} data-f="wt" aria-label="Added weight">`
   :`<input class="inp" type="number" inputmode="decimal" placeholder="lb" value="${esc(x.wt)}" ${a} data-f="wt" aria-label="Weight">`;
  return`<div class="set${x.k==='u'?' w':''}"><div class="n">${x.k==='u'?'Warm':n}</div>${first}<input class="inp" type="number" inputmode="numeric" placeholder="${x.k==='u'?x.t+' reps':'Reps'}" value="${esc(x.reps)}" ${a} data-f="reps" aria-label="Reps"><button class="chk${x.done?' on':''}" data-done="${ei}|${si}" aria-label="Log set" aria-pressed="${x.done}"></button></div>`}
function vCardio(){const s=S.session,sd=SESS[s.key],st=ivState(),tot=sessionMinutes(s),o=(sd.options||[]).find(x=>x.id===s.option);
  return`${top(sd.name,null,`${s.size==='short'?'Short':'Full'} · Target ${s.size==='short'?sd.short:sd.min+'–'+sd.max} min`)}
  <div class="card tight"><div class="row"><span>Elapsed</span><span class="v num" id="elapsed">0:00</span></div><div class="row"><span>Logged</span><span class="v num">${tot} min</span></div></div>
  <div class="card"><p class="p">${esc(sd.zone)}</p>${o&&o.hr?`<p class="p"><b>${esc(hrText())}</b></p>`:''}${sd.check?`<p class="p small">${esc(sd.check)}</p>`:''}${SET().location==='travel'&&sd.away?`<div class="row"><span>Away</span><span class="v">${esc(sd.away)}</span></div>`:''}<div class="row"><span>Plan</span><span class="v">${esc(sd.primary)}</span></div><div class="row"><span>Backup</span><span class="v">${esc(sd.backup)}</span></div>${sd.runClub?`<div class="row"><span>Run club</span><span class="v">${esc(sd.runClub)}</span></div>`:''}</div>
  ${musicCard(s.key)}
  ${sd.options?`<p class="section">Option</p><div class="card tight">${sd.options.map(x=>`<button class="row link" data-opt="${x.id}"><span><span style="font-weight:600">${esc(x.n)}</span><br><span class="tiny">${esc(x.d)}</span></span><span class="v">${s.option===x.id?'<span style="color:var(--acc)">Selected</span>':''}</span></button>`).join('')}</div>
    ${o&&!o.minutesOnly?(()=>{const rounds=ivRounds(o,s.size);return`<div class="card" style="text-align:center"><div class="timer" id="ivNum">${st?mmss(st.left):mmss(o.work)}</div><div class="name" style="font-size:22px" id="ivPh">${st?(st.done?'Complete':st.phase==='work'?'Work':'Easy'):'Ready'}</div><p class="small" id="ivRd">Round ${st?st.round:0} of ${rounds}</p>
    ${s.iv&&s.iv.at?`<button class="btn" data-iv-stop="1">Stop and log the minutes done</button>`:`<button class="btn pri" data-iv-start="${o.id}">Start intervals</button>`}</div>`})():''}`:''}
  <p class="section">Entries</p><div class="card">${(s.entries||[]).length?s.entries.map((e,i)=>`<div class="row"><span>${esc(e.mod)}</span><span class="v num">${esc(e.min)} min${e.hr?' · '+esc(e.hr)+' bpm':''} <button class="btn sm quiet" style="display:inline-flex" data-del-entry="${i}">Remove</button></span></div>`).join(''):'<p class="p small" style="margin:0">No entries yet.</p>'}
  ${tot>0&&tot<sd.short?`<p class="p small">Remaining for Short: ${sd.short-tot} min.</p>`:''}
  <div class="field"><label>Modality</label><div class="seg" style="grid-auto-flow:row;grid-template-columns:repeat(3,minmax(0,1fr))">${MODALITIES.map(m=>`<button data-mod="${esc(m)}" class="${s.draft.mod===m?'on':''}">${esc(m)}</button>`).join('')}</div></div>
  <div class="pair" style="grid-template-columns:1fr 1fr"><div class="field"><label for="eMin">Minutes</label><input class="inp" id="eMin" type="number" inputmode="numeric" value="${esc(s.draft.min)}"></div><div class="field"><label for="eHr">Average heart rate</label><input class="inp" id="eHr" type="number" inputmode="numeric" placeholder="Optional" value="${esc(s.draft.hr)}"></div></div>
  <button class="btn" data-add-entry="1">Add entry</button></div>
  <button class="btn pri" data-finish="1">Done</button><button class="btn danger" data-discard="1">${S.discardArm?'Tap again to delete this session':'Delete session'}</button>`}
function vSummary(){const m=S.summary,r=m.rec,sd=SESS[r.key],dur=Math.max(1,Math.round((r.endedAt-r.startedAt)/60000));
  const rows=[['Duration',`${dur} min`]];if(sd.kind==='res'){rows.push(['Work sets',String(workSets(r))]);rows.push(['Location',LOCNAME[r.loc]||'Gym'])}else rows.push(['Minutes logged',`${sessionMinutes(r)} min`]);rows.push(['Size',r.size==='short'?'Short (counts as completed)':'Full']);
  return`${top('Session saved',null,`${sd.name} · ${fmtLong(r.date)}`)}
  <div class="card"><div class="count"><span class="big num">${m.afterN} of ${m.tgt||6}</span><span class="small">sessions this week</span></div>${weekBar(m.afterN,true,m.tgt||6)}
  <p class="p small">${m.afterN>=(m.tgt||6)?'Weekly target met.':m.afterN>m.beforeN?`${plural((m.tgt||6)-m.afterN,'session')} remaining this week.`:'Extra session. The weekly count is unchanged.'}</p></div>
  <div class="card tight">${rows.map(([a,b])=>`<div class="row"><span>${a}</span><span class="v num">${esc(b)}</span></div>`).join('')}${m.gap!=null&&m.gap>=7?`<div class="row"><span>Return</span><span class="v">First session in ${m.gap} days</span></div>`:''}</div>
  ${(r.prs||[]).length?`<p class="section">Personal records</p><div class="card tight">${r.prs.map(p=>`<div class="row"><span>${esc(p.text)}</span></div>`).join('')}</div>`:''}
  <button class="btn pri" data-summary-done="1">Done</button>`}
function vBody(){const b=S.bodyDraft;return`${top('Body check','Train','Waist every 2 weeks, photos every 4. Same conditions each time: morning, before eating.')}
  <div class="card"><div class="field" style="margin-top:0"><label for="bWaist">Waist at the navel, relaxed, tape level (inches)</label><input class="inp" id="bWaist" type="number" inputmode="decimal" value="${esc(b.waist||'')}"></div>
  <div class="field"><label for="bVo2">Cardio fitness (VO2 max), mL/kg/min</label><input class="inp" id="bVo2" type="number" inputmode="decimal" value="${esc(b.vo2||'')}"><p class="tiny">Health app → Heart → Cardio Fitness. The Apple Watch records it during outdoor walks, outdoor runs and hikes.</p></div></div>
  <p class="section">Photos every 4 weeks · kept in your Photos app</p><p class="tiny" style="margin:-4px 4px 10px">Camera at chest height, 6–8 ft away, same spot and light. Stand relaxed.</p><div class="card tight">${['Front','Side','Back'].map(p=>`<button class="row link" data-photo="${p}"><span>${p}</span><span class="v">${b[p]?'<span style="color:var(--done)">Taken</span>':'Tap when taken'}</span></button>`).join('')}</div>
  <button class="btn pri" data-body-save="1">Save body check</button>${bodyList()}`}
function bodyList(){const a=Object.values(D.body).sort((x,y)=>x.date<y.date?-1:1);if(!a.length)return'';
  const w=a.filter(x=>x.waist).map(x=>Number(x.waist)),v=a.filter(x=>x.vo2).map(x=>Number(x.vo2));
  const vo2=v.length?`<p class="section">Cardio fitness (VO2 max)</p><div class="card"><div class="count"><span class="big num">${lb(v[v.length-1])}</span><span class="small">mL/kg/min${v.length>=2?` · ${v[v.length-1]-v[0]<0?'':'+'}${lb(r2(v[v.length-1]-v[0]))} since the first check`:''}</span></div>${spark(v)}</div>`:'';
  return`<p class="section">Waist</p><div class="card">${w.length>=2?`<div class="count"><span class="big num">${lb(w[w.length-1])}</span><span class="small">in · ${w[w.length-1]-w[0]<=0?'':'+'}${lb(r2(w[w.length-1]-w[0]))} in since the first check</span></div>${spark(w)}`:''}
  ${a.slice().reverse().map(x=>`<div class="row"><span>${esc(fmtShort(x.date))}</span><span class="v num">${x.waist?esc(x.waist)+' in':'—'} · ${plural(x.photos||0,'photo')}</span></div>`).join('')}</div>${vo2}`}
function vExercises(){const loc=S.exLoc||SET().location;return`${top('Exercises','Train')}${seg('exloc',loc,LOCS)}
  ${RES_KEYS.map(k=>`<p class="section">${esc(SESS[k].name)}</p><div class="card tight">${listFor(k,loc,'full').map(it=>`<button class="row link" data-detail="${it.ex.id}"><span>${esc(it.ex.name)}</span><span class="v num">${it.ex.sets} × ${RANGES[it.ex.type].join('–')} <span class="chev">›</span></span></button>`).join('')}</div>`).join('')}`}
function vDetail(){const ex=EX[S.detail];if(!ex){S.detail=null;return''}const[lo,hi]=RANGES[ex.type],pl=planned(ex),hist=historyRows(ex),best=bestOf(ex,hist);
  const series=hist.map(h=>Math.max(...h.sets.map(s=>Number(s.wt)||0))).filter(v=>v>0);
  return`${top(ex.name,'Back',LOCNAME[ex.loc]||'Any location')}
  <div class="card"><p class="label">Failure position</p><p class="p">${esc(ex.fail)}</p></div>
  <div class="card tight"><div class="row"><span>Work sets</span><span class="v num">${ex.sets}</span></div><div class="row"><span>Reps</span><span class="v num">${lo}–${hi}${ex.perSide?' per side':''}</span></div><div class="row"><span>Muscles</span><span class="v">${esc(ex.mus.join(', '))}</span></div><div class="row"><span>Next load</span><span class="v">${esc(loadText(ex,pl.weight)||'—')}</span></div>${best?`<div class="row"><span>Best set</span><span class="v num">${ex.prog==='load'?lb(best.w)+' lb × '+best.n:best.n+' reps'}</span></div>`:''}</div>
  <p class="tiny" style="margin:-4px 4px 12px">${esc(pl.reason)}</p>
  <div class="card"><p class="label">Setup</p><p class="p">${esc(ex.setup)}</p><p class="label" style="margin-top:14px">Execute</p><p class="p">${esc(ex.exec)}</p>
  ${ex.errs.length?`<p class="label" style="margin-top:14px">Common errors</p><ul class="bul">${ex.errs.map(e=>`<li>${esc(e)}</li>`).join('')}</ul>`:''}
  <a class="btn" href="${esc(ex.vid?ex.vid.url:VIDEO_SEARCH(ex))}" target="_blank" rel="noopener">${ex.vid?'Watch form video · '+esc(ex.vid.ch):'Find a form video'}</a></div>
  ${ex.machine?`<div class="card"><div class="field" style="margin-top:0"><label for="noteBox">Setup note</label><input class="inp" id="noteBox" type="text" maxlength="80" placeholder="Seat 4, back pad 2" value="${esc(SET().notes[ex.id]||'')}"></div><div class="field"><label for="incBox">Weight step on this machine (lb)</label><input class="inp" id="incBox" type="number" inputmode="decimal" value="${esc(incFor(ex))}"></div><button class="btn" data-note-save="${ex.id}">Save</button></div>`:''}
  ${series.length>=2?`<div class="card"><p class="label">Load history</p>${spark(series)}<p class="tiny num">${lb(series[0])} to ${lb(series[series.length-1])} lb</p></div>`:''}`}
function spark(v){if(v.length<2)return'';const mn=Math.min(...v),mx=Math.max(...v),rg=(mx-mn)||1,W=300,H=48,pts=v.map((x,i)=>[i/(v.length-1)*(W-8)+4,H-6-((x-mn)/rg)*(H-12)]);
  return`<svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><polyline fill="none" stroke="var(--acc)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke" points="${pts.map(p=>p.map(n=>n.toFixed(1)).join(',')).join(' ')}"/></svg>`}

function vProgress(){const st=stats(),t=logicalToday(),startM=mondayOf(progStart()),endM=mondayOf(SET().targetDate),nW=Math.max(1,Math.floor(daysBetween(startM,endM)/7)+1);
  const cells=[];for(let i=0;i<nW;i++){const m=addDays(startM,i*7),T=tgt(m),n=Math.min(T,countWeek(m)),off=weekOffActive(m),last=i===nW-1;
    cells.push(`<i class="${off?'off':''}${m===mondayOf(t)?' now':''}${last?' end':''}" title="${esc(fmtShort(m))}: ${n} of ${T}">${!off&&n?`<b style="height:${Math.round(n/T*100)}%;animation-delay:${Math.min(i,30)*20}ms"></b>`:''}</i>`)}
  const wk=Math.max(0,Math.min(nW,Math.floor(daysBetween(startM,mondayOf(t))/7)+1));
  const prs=sessionsArr().filter(s=>(s.prs||[]).length).slice(-8).reverse();
  const loc=S.exLoc||SET().location,loads=RES_KEYS.flatMap(k=>listFor(k,loc,'full').map(i=>i.ex)).map(ex=>({ex,v:historyRows(ex).map(h=>Math.max(...h.sets.map(s=>Number(s.wt)||0))).filter(x=>x>0)})).filter(x=>x.v.length>=2);
  const mon=mondayOf(t),thisN=countWeek(mon);
  return`${top('Progress',null,`Week ${wk||1} of ${nW} toward ${fmtYear(SET().targetDate)}`)}
  <div class="card"><p class="label">This week</p><div class="count"><span class="big num">${thisN} of ${tgt(mon)}</span></div>${weekBar(thisN,true)}</div>
  <div class="card"><p class="label">Every week to ${esc(fmtMD(SET().targetDate))}</p><div class="road" role="img" aria-label="One column per week. Fill shows sessions out of the weekly target.">${cells.join('')}</div>
  <div class="legend"><span>${esc(fmtShort(startM))}</span><span>${esc(fmtShort(SET().targetDate))}</span></div><p class="tiny" style="margin-top:8px">One column per week. The fill shows sessions out of that week’s target (5 in weeks 1–4, then 6). Hatched: week off. Outlined: this week.</p></div>
  <div class="card tight"><div class="row"><span>Protein target reached, last 28 days</span><span class="v num">${(()=>{let n=0;for(let i=0;i<28;i++)if(D.protein[addDays(t,-i)])n++;return n})()} of 28</span></div></div>
  <p class="section">Totals</p><div class="card tight">${[['Sessions logged',st.sessions],['Resistance sessions',st.res],['Cardio sessions',st.cardio],['Weeks with the target met',st.weeksFull],['Work sets',st.sets],['Cardio minutes',st.minutes],['Personal records',st.prs]].map(([a,b])=>`<div class="row"><span>${a}</span><span class="v num">${b}</span></div>`).join('')}</div>
  <p class="section">Personal records</p><div class="card tight">${prs.length?prs.map(s=>s.prs.map(p=>`<div class="row"><span>${esc(p.text)}</span><span class="v num">${esc(fmtShort(s.date))}</span></div>`).join('')).join(''):'<div class="row"><span class="small">Records start after the calibration week, from the second time an exercise is logged.</span></div>'}</div>
  <p class="section">Loads</p>${seg('exloc',loc,LOCS)}<div class="card">${loads.length?loads.map(x=>`<div style="margin:6px 0 14px"><div class="row" style="border:0;padding:0;min-height:0"><span style="font-size:15px">${esc(x.ex.name)}</span><span class="v num" style="font-size:15px">${lb(x.v[0])} → ${lb(x.v[x.v.length-1])} lb</span></div>${spark(x.v)}</div>`).join(''):'<p class="p small" style="margin:0">A line appears after two sessions of an exercise.</p>'}</div>
  ${bodyList()||`<p class="section">Waist</p><div class="card"><p class="p small" style="margin-top:0">No body checks yet.</p><button class="btn" data-body="1">Start body check</button></div>`}
  <p class="section">Last 28 days</p><div class="card tight">${Array.from({length:28},(_,i)=>addDays(t,-i)).map(d=>{const a=sessOn(d);return`<div class="row"><span>${esc(fmtShort(d))} <span class="tiny">${DOW[dowOf(d)].slice(0,3)}</span></span><span class="v">${a.length?esc(a.map(s=>SESS[s.key].name+(s.size==='short'?' (Short)':'')).join(', ')):weekOffActive(d)?'Week off':'—'}</span></div>`}).join('')}</div>`}

function vMusic(){const t=logicalToday(),rec=recommend(t),key=S.session?S.session.key:rec.type==='session'?rec.key:null;
  const today=key?musicFor(key,isCalibration()&&SESS[key].kind==='res'):null;
  return`${top('Music',null,'A playlist for each session. Links open Spotify.')}
  ${today?`<div class="card accent"><p class="label acc">For ${esc(SESS[key].name)}</p><a class="mood" style="padding:0;background:none" href="${esc(today.url)}" target="_blank" rel="noopener"><span class="sw" style="background:linear-gradient(135deg,${today.c[0]},${today.c[1]})"></span><span class="t"><b>${esc(today.n)}</b><span>${esc(today.d)}</span></span><span class="go">Open</span></a></div>`:''}
  <p class="section">By mood</p><div class="list-mood">${Object.entries(MOODS).map(([id,m])=>`<a class="mood" href="${esc(m.url)}" target="_blank" rel="noopener"><span class="sw" style="background:linear-gradient(135deg,${m.c[0]},${m.c[1]})"></span><span class="t"><b>${esc(m.n)}</b><span>${esc(m.d)}</span></span><span class="go">Open</span></a>`).join('')}</div>
  <p class="section">Pairing</p><div class="card tight">${MUSIC_SLOTS.map(([k,n])=>`<div class="row"><label for="mu-${k}">${esc(n)}</label><select class="inp" id="mu-${k}" data-music="${k}" style="width:auto;min-height:40px;font-size:15px;background:var(--fill)">${Object.entries(MOODS).map(([id,m])=>`<option value="${id}" ${SET().music[k]===id?'selected':''}>${esc(m.n)}</option>`).join('')}</select></div>`).join('')}</div>`}

function vPlan(){const wo=weekOffStatus(),st=SET(),ba=backupAge();
  return`${top('Plan',null,weekLine())}
  <div class="card"><p class="label">Weekly target · Monday to Sunday</p><div class="big-figure">3 + 3</div><p class="p">Three resistance sessions and three cardio sessions, in any order, on any day. Today recommends one; any session can be chosen instead.</p>
  <ul class="bul small"><li>Two sessions in one day count: one cardio and one resistance.</li><li>A Short session counts as completed.</li><li>Missed sessions are not made up. Each week starts fresh.</li><li>Thursday run club counts toward Long cardio.</li></ul></div>
  <p class="section">Week off</p><div class="card">${wo.active?`<p class="p">Day ${wo.day} of 7. No structured training. Walking is allowed.</p>`:wo.planned?`<p class="p">Planned for the week of ${esc(fmtMD(wo.planned))}.</p>`:wo.available?`<p class="p">Available. Training weeks since the last week off: ${wo.week}. Required by the end of week 16; week 17 becomes a week off automatically.</p><button class="btn" data-weekoff="1">Start week off next Monday</button>`:`<p class="p">Training week ${wo.week||0} since the last week off. It becomes available at week 12 and is required by the end of week 16.</p>`}
  <p class="tiny">A week off in the one to two weeks before ${esc(fmtMD(st.targetDate))} is an option; loads are unchanged afterward.</p></div>
  <p class="section">Setup</p><div class="card"><div class="field" style="margin-top:0"><label for="setStart">Program start (a Monday)</label><input class="inp" id="setStart" type="date" value="${esc(st.programStart)}"></div>
  <div class="field"><label for="setTarget">Target date</label><input class="inp" id="setTarget" type="date" value="${esc(st.targetDate)}"></div><button class="btn" data-save-dates="1">Save</button>
  <div class="field"><label for="setAge">Age (sets heart-rate targets)</label><input class="inp" id="setAge" type="number" inputmode="numeric" value="${esc(st.age)}"></div>
  <div class="field"><label for="setProtein">Daily protein target (g)</label><input class="inp" id="setProtein" type="number" inputmode="numeric" value="${esc(st.protein)}"><p class="tiny">170–190 g is the starting range from your assessment. About 0.9 g per pound of body weight.</p></div>
  <div class="field"><label>Default location for resistance</label>${seg('loc',st.location,LOCS)}</div>
  <div class="field"><label>Smith machine with safeties</label>${seg('smith',st.smith?'1':'0',[['0','Off'],['1','On']])}<p class="tiny">While off, Smith machine variants never appear.</p></div>
  <div class="field"><label>Pull-up bar installed at home</label>${seg('pullup',st.pullupBar?'1':'0',[['0','No'],['1','Yes']])}<p class="tiny">While off, Home uses the chest-supported row, hammer curl and incline reverse crunch.</p></div></div>
  <p class="section">Gym equipment · mark anything the gym does not have</p><div class="card tight">${MACHINES.filter(m=>!m.smith||st.smith).map(m=>{const un=!!st.unavailable[m.id];return`<div class="row"><span style="font-size:15px">${esc(m.name)}</span><div class="seg" style="margin:0;flex:none;width:132px"><button data-mach="${m.id}|0" class="${un?'':'on'}">Have</button><button data-mach="${m.id}|1" class="${un?'on':''}">No</button></div></div>`}).join('')}</div>
  <p class="section">Travel · adjustable dumbbells</p><div class="card"><p class="p small" style="margin-top:0">For extended stays away from the gym, such as at your parents' house. Choose Travel as the location. Sessions use the dumbbells, the floor, a sturdy chair, and a bed or couch edge.</p>
  <div class="field"><label for="dbHandle">Handle weight (lb, each)</label><input class="inp" id="dbHandle" type="number" inputmode="decimal" value="${esc(st.dumbbell.handle)}"></div>
  <div class="field"><label>Plates owned (count, all dumbbells together)</label><div class="pair" style="grid-template-columns:repeat(5,minmax(0,1fr));gap:6px">${['25','10','5','2.5','1.25'].map(z=>`<div><input class="inp" style="text-align:center;padding:0 4px" id="dbp-${z.replace('.','_')}" type="number" inputmode="numeric" aria-label="${z} lb plates" value="${esc(st.dumbbell.plates[z]||0)}"><div class="tiny" style="text-align:center">${z} lb</div></div>`).join('')}</div></div>
  <button class="btn" data-save-db="1">Save dumbbells</button>
  <p class="label" style="margin-top:16px">Packing list for all three resistance sessions</p><p class="tiny">Covers the current loads and the next step up.</p>${packHtml()}</div>
  <p class="section">Data</p><div class="card"><p class="p small" style="margin-top:0">Logs are stored on this iPhone only. A backup is a file you can save to Files or iCloud Drive.</p>
  <div class="row"><span>Last backup</span><span class="v">${ba==null?'None yet':ba===0?'Today':plural(ba,'day')+' ago'}</span></div>${storageOk?'':'<div class="row"><span style="color:var(--warn)">Storage is full or unavailable. Export a backup now.</span></div>'}
  <button class="btn pri" data-export="1">Export backup</button><button class="btn" data-import="1">Import backup</button>
  <p class="tiny" style="margin-top:12px">The rest timer chime may not play when the iPhone is on silent. The rest bar turns green when rest ends.</p></div>`}

/* ───── events ───── */
document.addEventListener('click',e=>{const h=s=>e.target.closest(s);let el;unlockAudio();
  if((el=h('[data-tab]'))){const t=el.dataset.tab;go(()=>{S.tab=t;S.detail=null;if(t==='train'&&!S.session&&S.view!=='summary')S.view=null;S.discardArm=false});return}
  if(h('[data-back]')){go(()=>{if(S.detail)S.detail=null;else{S.view=null;S.pick=null}});return}
  if((el=h('[data-pick]'))){const k=el.dataset.pick;go(()=>{S.pick=k;S.tab='train';S.view='pre';S.detail=null});return}
  if(h('[data-go-session]')){go(()=>{S.tab='train';S.view='session'});return}
  if((el=h('[data-view]'))){const v=el.dataset.view;go(()=>{S.view=v});return}
  if((el=h('[data-detail]'))){const d=el.dataset.detail;go(()=>{S.detail=d});return}
  if((el=h('[data-loc]'))){SET().location=el.dataset.loc;save();render();return}
  if((el=h('[data-exloc]'))){S.exLoc=el.dataset.exloc;render();return}
  if((el=h('[data-start]'))){const[k,size]=el.dataset.start.split('|');start(k,size);return}
  if(h('[data-warm-start]')){S.session.warmAt=now();S.session.warmIdx=0;tick();persist();render();return}
  if(h('[data-warm-skip]')){S.session.warmDone=true;S.session.warmAt=null;persist();go(()=>{});return}
  if((el=h('[data-done]'))){const[ei,si]=el.dataset.done.split('|').map(Number),row=S.session.lifts[ei],x=row.sets[si],ex=EX[row.exId];x.done=!x.done;
    if(x.done){if(x.k==='u'&&String(x.reps)==='')x.reps=String(x.t);const nx=row.sets[si+1],lo=RANGES[ex.type][0];
      if(x.k==='w'&&nx&&nx.k==='w'&&!nx.done&&Number(x.reps)&&Number(x.reps)<lo&&Number(x.wt))nx.wt=lb(roundDown(Number(x.wt)*.9,ex));
      if(x.k==='w'&&String(x.reps)!=='')checkPR(ei);startRest(restAfter({ex,pair:row.pair},x.k));S.popId=`${ei}|${si}`}
    persist();render();const c=document.getElementById('ex'+ei);if(c){const r=c.getBoundingClientRect();if(r.top<0||r.top>window.innerHeight*.55)c.scrollIntoView({behavior:reduced()?'auto':'smooth',block:'start'})}return}
  if((el=h('[data-addset]'))){const row=S.session.lifts[+el.dataset.addset],lw=[...row.sets].reverse().find(x=>x.k==='w')||{};row.sets.push({k:'w',wt:lw.wt||'',reps:'',band:lw.band||'',done:false});persist();render();return}
  if((el=h('[data-swap]'))){swap(+el.dataset.swap);return}
  if((el=h('[data-nogym]'))){notAtGym(+el.dataset.nogym);return}
  if((el=h('[data-later]'))){later(+el.dataset.later);return}
  if(h('[data-rest-add]')){if(S.restEndsAt){const left=restLeft();if(left===0){S.restEndsAt=now()+30000;S.restTotal=30}else{S.restEndsAt+=30000;S.restTotal+=30}persist();renderRest();paint()}return}
  if(h('[data-rest-stop]')){stopRest();persist();return}
  if(h('[data-finish]')){finish();return}
  if(h('[data-discard]')){if(S.discardArm)discard();else{S.discardArm=true;render()}return}
  if(h('[data-summary-done]')){go(()=>{S.summary=null;S.view=null;S.tab='today'});return}
  if((el=h('[data-opt]'))){S.session.option=el.dataset.opt;S.session.iv=null;persist();render();return}
  if((el=h('[data-mod]'))){S.session.draft.mod=el.dataset.mod;persist();render();return}
  if(h('[data-add-entry]')){const s=S.session,m=(document.getElementById('eMin')||{}).value,hr=(document.getElementById('eHr')||{}).value;if(!s.draft.mod||!m){toast('Entry not added','Choose a modality and enter minutes.');return}
    s.entries.push({mod:s.draft.mod,min:String(m),hr:String(hr||'')});s.draft={mod:'',min:'',hr:''};persist();render();return}
  if((el=h('[data-del-entry]'))){S.session.entries.splice(+el.dataset.delEntry,1);persist();render();return}
  if((el=h('[data-iv-start]'))){const o=SESS[S.session.key].options.find(x=>x.id===el.dataset.ivStart);S.session.iv={work:o.work,easy:o.easy,rounds:ivRounds(o,S.session.size),at:now()};tick();wake();persist();render();return}
  if(h('[data-iv-stop]')){logIntervals();render();return}
  if(h('[data-body]')){go(()=>{S.tab='train';S.view='body';S.detail=null});return}
  if((el=h('[data-photo]'))){const p=el.dataset.photo;S.bodyDraft.waist=(document.getElementById('bWaist')||{}).value||S.bodyDraft.waist;S.bodyDraft.vo2=(document.getElementById('bVo2')||{}).value||S.bodyDraft.vo2;S.bodyDraft[p]=!S.bodyDraft[p];render();return}
  if(h('[data-body-save]')){const w=(document.getElementById('bWaist')||{}).value,v=(document.getElementById('bVo2')||{}).value,b=S.bodyDraft,photos=['Front','Side','Back'].filter(p=>b[p]).length;if(!w&&!photos&&!v){toast('Not saved','Enter a measurement or mark the photos.');return}
    const id=logicalToday();D.body[id]={date:id,waist:w?String(w):'',vo2:v?String(v):'',photos};save();S.bodyDraft={};toast('Body check saved',w?`Waist: ${w} in.`:`${plural(photos,'photo')} marked.`);go(()=>{S.view=null;S.tab='progress'});return}
  if((el=h('[data-note-save]'))){const id=el.dataset.noteSave,n=((document.getElementById('noteBox')||{}).value||'').trim(),inc=Number((document.getElementById('incBox')||{}).value);
    if(n)SET().notes[id]=n;else delete SET().notes[id];if(inc>0)SET().machineInc[id]=inc;save();toast('Saved','Setup note and weight step updated.');render();return}
  if(h('[data-save-dates]')){const a=document.getElementById('setStart').value,b=document.getElementById('setTarget').value,ag=Number((document.getElementById('setAge')||{}).value);if(ag>=14&&ag<=90)SET().age=ag;const pr=Number((document.getElementById('setProtein')||{}).value);if(pr>=40&&pr<=400)SET().protein=pr;if(a)SET().programStart=mondayOf(a);if(b)SET().targetDate=b;save();toast('Saved',`Program start: ${fmtLong(SET().programStart)}.`);render();return}
  if((el=h('[data-smith]'))){SET().smith=el.dataset.smith==='1';save();render();return}
  if((el=h('[data-pullup]'))){SET().pullupBar=el.dataset.pullup==='1';save();render();return}
  if((el=h('[data-mach]'))){const[id,v]=el.dataset.mach.split('|');if(v==='1')SET().unavailable[id]=true;else delete SET().unavailable[id];save();render();return}
  if(h('[data-weekoff]')){const m=addDays(mondayOf(logicalToday()),7);if(!SET().weekOffs.includes(m))SET().weekOffs.push(m);save();render();return}
  if(h('[data-save-db]')){const d=SET().dumbbell;const hv=Number(document.getElementById('dbHandle').value);if(hv>=0)d.handle=hv;['25','10','5','2.5','1.25'].forEach(z=>{const v=Number(document.getElementById('dbp-'+z.replace('.','_')).value);d.plates[z]=v>=0?Math.floor(v):0});save();toast('Saved','Dumbbell handle and plates updated.');render();return}
  if((el=h('[data-protein]'))){const d=el.dataset.protein;if(D.protein[d])delete D.protein[d];else D.protein[d]=true;save();S.popId=null;render();return}
  if(h('[data-export]')){exportAll();return}
  if(h('[data-import]')){document.getElementById('importFile').click();return}
});
document.addEventListener('change',e=>{const f=e.target.closest('.inp[data-f]');
  if(f&&S.session&&S.session.lifts){const ei=+f.dataset.e,x=S.session.lifts[ei].sets[+f.dataset.s];x[f.dataset.f]=f.value;if(f.dataset.f==='reps'&&x.k==='w'&&f.value!=='')checkPR(ei);persist();return}
  if(e.target.id==='eMin'&&S.session){S.session.draft.min=e.target.value;persist();return}
  if(e.target.id==='eHr'&&S.session){S.session.draft.hr=e.target.value;persist();return}
  if(e.target.id==='bWaist'){S.bodyDraft.waist=e.target.value;return}
  if(e.target.dataset&&e.target.dataset.music){SET().music[e.target.dataset.music]=e.target.value;save();render();return}
  if(e.target.id==='importFile'&&e.target.files&&e.target.files[0]){importFile(e.target.files[0]);e.target.value=''}});

document.addEventListener('focusout',()=>setTimeout(()=>{const a=document.activeElement;if(!a||a===document.body)window.scrollTo(0,0)},60));

/* ───── backup ───── */
async function exportAll(){const name=`upkeep-backup-${logicalToday()}.json`,data=JSON.stringify({format:'upkeep3',exported:new Date().toISOString(),settings:D.settings,sessions:D.sessions,body:D.body,protein:D.protein},null,1);
  const mark=()=>{SET().lastBackup=logicalToday();save();render()};
  try{const file=new File([data],name,{type:'application/json'});
    if(navigator.canShare&&navigator.canShare({files:[file]})){await navigator.share({files:[file],title:'Upkeep backup'});mark();toast('Backup exported','Saved with the share sheet.');return}}catch(err){if(err&&err.name==='AbortError')return}
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type:'application/json'}));a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1000);mark();toast('Backup exported',name)}
const OLD_DAY={2:'legs',4:'torso',7:'sa'},OLD_CARDIO={long:'long',moderate:'moderate',hiit:'hiit',brief:'hiit'};
function importFile(file){const r=new FileReader();r.onload=()=>{try{const p=JSON.parse(r.result);let n=0;
  const addRec=s=>{if(s&&s.id&&SESS[s.key]&&!D.sessions[s.id]){D.sessions[s.id]=s;n++}};
  if(p.format==='upkeep3'||p.format==='upkeep2'){Object.values(p.sessions||{}).forEach(addRec);Object.values(p.body||{}).forEach(b=>{if(b&&b.date&&!D.body[b.date])D.body[b.date]=b});Object.keys(p.protein||{}).forEach(k=>{D.protein[k]=true});
    if(p.settings){const keep=SET().lastBackup;D.settings=Object.assign(DEF(),p.settings);D.settings.music=Object.assign({},DEF_MUSIC,p.settings.music);D.settings.lastBackup=keep}}
  else{const d=p&&p.data?p.data:p,arr=d['upkeep.sessions']||[];(Array.isArray(arr)?arr:[]).forEach((s,i)=>{const key=s.kind==='cardio'?OLD_CARDIO[s.cardioId]:OLD_DAY[s.day];if(!key||!s.date)return;
      addRec({id:`${s.date}-${key}-import${i}`,date:s.date,key,kind:SESS[key].kind,size:s.size==='short'?'short':'full',startedAt:0,loc:s.location||'gym',
        lifts:(s.lifts||[]).filter(l=>EX[l.exId]).map(l=>({exId:l.exId,sets:(l.sets||[]).map(x=>({k:x.kind==='warmup'?'u':'w',wt:x.weight,reps:x.reps,band:x.band}))})),entries:(s.entries||[]).map(x=>({mod:x.modality,min:x.minutes,hr:x.avgHr||''})),prs:[]})});
    const notes=d['upkeep.machineNotes'];if(notes&&typeof notes==='object')Object.keys(notes).forEach(k=>{if(EX[k])SET().notes[k]=String(notes[k])})}
  save();toast('Import complete',`${plural(n,'session')} added.`);render()}catch(err){toast('Import failed','The file could not be read as an Upkeep backup.')}};r.readAsText(file)}

/* ───── service worker ───── */
if('serviceWorker'in navigator&&(location.protocol==='https:'||location.hostname==='localhost')){navigator.serviceWorker.register('sw.js').catch(()=>{})}

/* ───── test surface, boot ───── */
window.UPK={D,S,EX,activeKeys,tgt,countWeek,ivRounds,photosDue,proteinWeek,adjSet,packList,autoClose,hrMax,listFor,recommend,decide,planned,estimate,stats,weekKeys,trainingWeek,weekOffStatus,reentryGap,bodyDue,render,start,finish,
  setClock:f=>{CLOCK=f},addSession:r=>{D.sessions[r.id]=r;save()},reset:()=>{const b=blank();Object.keys(D).forEach(k=>delete D[k]);Object.assign(D,b);S.session=null;S.view=null;S.tab='today';save();render()}};
restoreActive();
render();
}
