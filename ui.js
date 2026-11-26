/* FlightDeck EFB v3 — shell, live map, charts viewer, world database, chart uploads (local + Firebase) */

/* ======================= SMALL HELPERS ======================= */
function loadScript(src){return new Promise((res,rej)=>{const s=document.createElement('script');s.src=src;s.onload=res;s.onerror=()=>rej(new Error('Could not load '+src));document.head.appendChild(s)})}
let toastT;function uiStatus(t){const el=$('#toast');el.textContent=t;el.classList.add('on');clearTimeout(toastT);toastT=setTimeout(()=>el.classList.remove('on'),3200)}
const uid=()=>'c'+Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const fmtBytes=b=>b>1e6?(b/1e6).toFixed(1)+' MB':Math.round(b/1e3)+' KB';
function planAp(k){const P=PLAN();if(!P)return null;for(const x of [P.dep,P.arr,P.altn])if(x&&x.icao===k)return x;return null}

/* ======================= INDEXEDDB ======================= */
const IDB={db:null,ok:true,
 open(){if(IDB.db)return Promise.resolve(IDB.db);return new Promise((res,rej)=>{let r;try{r=indexedDB.open('flightdeck',1)}catch(e){IDB.ok=false;return rej(e)}r.onupgradeneeded=()=>{const d=r.result;['charts','files','kv'].forEach(s=>{if(!d.objectStoreNames.contains(s))d.createObjectStore(s)})};r.onsuccess=()=>res(IDB.db=r.result);r.onerror=()=>{IDB.ok=false;rej(r.error)}})},
 async tx(store,mode,fn){const d=await IDB.open();return new Promise((res,rej)=>{const t=d.transaction(store,mode),r=fn(t.objectStore(store));t.oncomplete=()=>res(r?r.result:undefined);t.onerror=()=>rej(t.error);t.onabort=()=>rej(t.error||new Error('Storage aborted'))})},
 get:(s,k)=>IDB.tx(s,'readonly',o=>o.get(k)),put:(s,k,v)=>IDB.tx(s,'readwrite',o=>o.put(v,k)),del:(s,k)=>IDB.tx(s,'readwrite',o=>o.delete(k)),all:s=>IDB.tx(s,'readonly',o=>o.getAll()),keys:s=>IDB.tx(s,'readonly',o=>o.getAllKeys())};

/* ======================= WORLD DATABASE (OurAirports open data) ======================= */
const WORLD={ap:[],nav:[],rw:{},fq:{},ts:0,idx:null};const VARC=new Map();
function indexWorld(){WORLD.idx=new Map();for(const a of WORLD.ap){WORLD.idx.set(a[0],a);if(a[6])WORLD.idx.set('#'+a[6],a)}}
function worldAp(k){return WORLD.idx?WORLD.idx.get(k):null}
function worldVar(lat,lon){if(!WORLD.nav.length)return null;const key=Math.round(lat*2)+','+Math.round(lon*2);if(VARC.has(key))return VARC.get(key);let best=null,bd=1e9;
 for(const n of WORLD.nav){if(n[6]==null||isNaN(n[6]))continue;const d=(n[4]-lat)**2+((n[5]-lon)*Math.cos(lat*D2R))**2;if(d<bd){bd=d;best=n}}const v=best&&bd<16?Math.round(best[6]*10)/10:null;VARC.set(key,v);return v}
function parseCSV(txt){const rows=[];let row=[],f='',q=false;for(let i=0;i<txt.length;i++){const ch=txt[i];if(q){if(ch==='"'){if(txt[i+1]==='"'){f+='"';i++}else q=false}else f+=ch}else if(ch==='"')q=true;else if(ch===','){row.push(f);f=''}else if(ch==='\n'){row.push(f);rows.push(row);row=[];f=''}else if(ch!=='\r')f+=ch}if(f||row.length){row.push(f);rows.push(row)}return rows}
const hix=h=>Object.fromEntries(h.map((k,i)=>[k.trim(),i]));
async function downloadWorld(onp){const base=S.worldUrl.replace(/\/?$/,'/');const get=async n=>{onp('Downloading '+n+'…');let r;try{r=await fetch(base+n)}catch(e){throw new Error('Could not reach '+base+' (offline or blocked from this page).')}if(!r.ok)throw new Error(n+': HTTP '+r.status);const t=await r.text();onp('Reading '+n+'…');await new Promise(z=>setTimeout(z,20));return t};
 let A=parseCSV(await get('airports.csv')),h=hix(A[0]);const ap=[],keep=new Set();
 for(let i=1;i<A.length;i++){const r=A[i],t=r[h.type];if(!(t==='large_airport'||t==='medium_airport'||(t==='small_airport'&&r[h.iso_country]==='AU')))continue;const lat=+r[h.latitude_deg],lon=+r[h.longitude_deg];if(isNaN(lat)||isNaN(lon))continue;ap.push([r[h.ident],r[h.name],lat,lon,+r[h.elevation_ft]||0,t[0].toUpperCase(),r[h.iata_code]||'',r[h.municipality]||'',r[h.iso_country]||'']);keep.add(r[h.ident])}A=null;
 let R=parseCSV(await get('runways.csv'));h=hix(R[0]);const rw={};
 for(let i=1;i<R.length;i++){const r=R[i],id=r[h.airport_ident];if(!keep.has(id))continue;const la1=parseFloat(r[h.le_latitude_deg]),lo1=parseFloat(r[h.le_longitude_deg]),la2=parseFloat(r[h.he_latitude_deg]),lo2=parseFloat(r[h.he_longitude_deg]);if([la1,lo1,la2,lo2].some(isNaN))continue;
  (rw[id]=rw[id]||[]).push([r[h.le_ident],la1,lo1,+r[h.le_elevation_ft]||null,r[h.he_ident],la2,lo2,+r[h.he_elevation_ft]||null,+r[h.length_ft]||0,+r[h.width_ft]||0,r[h.surface]||'',r[h.closed]==='1'?1:0])}R=null;
 let N=parseCSV(await get('navaids.csv'));h=hix(N[0]);const nav=[];const NT=new Set(['VOR','VOR-DME','VORTAC','NDB','NDB-DME','DME','TACAN']);
 for(let i=1;i<N.length;i++){const r=N[i];if(!NT.has(r[h.type]))continue;const lat=+r[h.latitude_deg],lon=+r[h.longitude_deg];if(isNaN(lat)||isNaN(lon))continue;const khz=+r[h.frequency_khz]||0,isN=/NDB/.test(r[h.type]);nav.push([r[h.ident],r[h.name],r[h.type],isN?String(khz):(khz/1000).toFixed(2),lat,lon,r[h.magnetic_variation_deg]===''?null:+r[h.magnetic_variation_deg],r[h.iso_country]||''])}N=null;
 let F;try{F=parseCSV(await get('airport-frequencies.csv'))}catch(e){F=null}const fq={};if(F){h=hix(F[0]);for(let i=1;i<F.length;i++){const r=F[i],id=r[h.airport_ident];if(!keep.has(id))continue;const l=fq[id]=fq[id]||[];if(l.length<10)l.push([String(r[h.type]||'').toUpperCase(),(+r[h.frequency_mhz]||0).toFixed(2),r[h.description]||''])}}
 Object.assign(WORLD,{ap,nav,rw,fq,ts:Date.now()});indexWorld();VARC.clear();onp('Saving to this device…');try{await IDB.put('kv','world',{ap,nav,rw,fq,ts:WORLD.ts})}catch(e){onp('Loaded for this session (device storage unavailable).')}
 return {ap:ap.length,nav:nav.length,rw:Object.keys(rw).length}}
async function loadWorld(){try{const w=await IDB.get('kv','world');if(w&&w.ap){Object.assign(WORLD,w);indexWorld()}}catch(e){}}
function ensureAP(k){if(!k)return null;if(AP[k])return AP[k];const w=worldAp(k);if(!w)return null;
 const rws=(WORLD.rw[k]||[]).filter(r=>!r[11]&&gcDist(r[1],r[2],r[5],r[6])*NM>150);if(!rws.length)return null;
 const def={icao:k,iata:w[6]||'',name:String(w[1]||k).toUpperCase().slice(0,48),st:w[8],elev:Math.round(w[4]),vari:Math.round(worldVar(w[2],w[3])??0),arp:[w[2],w[3]],
  f:(WORLD.fq[k]||[]).filter(f=>+f[1]>100).slice(0,4).map(f=>[f[0].slice(0,6)||'COM',f[1]]),notes:['Runway data from OurAirports open data — verify against the official AIP.','Taxiways, aprons and procedures are auto-generated for training.'],
  rw:rws.map(r=>{const L=Math.round(gcDist(r[1],r[2],r[5],r[6])*NM);return {a:r[0]||'?',b:r[4]||'?',pa:[r[1],r[2]],pb:[r[5],r[6]],w:Math.max(18,Math.round((r[9]||148)*0.3048)),ea:Math.round(r[3]??w[4]),eb:Math.round(r[7]??w[4]),tora:[L,L],lda:[L,L],minor:L<1200?1:0}})};
 let best=0;def.rw.forEach((r,i)=>{if(r.tora[0]>def.rw[best].tora[0])best=i});def.rw[best].minor=0;def.auto={ri:best,side:1,p:'A'};if(!def.f.length)def.f=[['CTAF','—']];def.world=1;
 try{return buildAP(def)}catch(e){console.warn('ensureAP',k,e);return null}}
function allAirports(){if(WORLD.ap.length)return WORLD.ap;return MAPAP.map(m=>{const a=AP[m[0]];return [m[0],a?a.name:m[0],m[1],m[2],a?a.elev:0,a?'L':'M',a?a.iata:'','','']})}
function searchAirports(q){q=q.toUpperCase().trim();if(!q)return [];const out=[],seen=new Set(),push=(k,name,lat,lon,tag)=>{if(seen.has(k)||out.length>=40)return;seen.add(k);out.push({k,name,lat,lon,tag})};
 const P=PLAN();if(P)[['DEP',P.dep],['ARR',P.arr],['ALTN',P.altn]].forEach(([t,x])=>{if(x&&(x.icao.startsWith(q)||String(x.name).toUpperCase().includes(q)))push(x.icao,x.name,x.lat,x.lon,t)});
 for(const k in AP){const a=AP[k];if(k.startsWith(q)||a.iata===q||(q.length>2&&a.name.includes(q)))push(k,a.name,a.arp[0],a.arp[1],a.world?'':'CHARTS')}
 for(const a of allAirports()){if(a[0].startsWith(q)||a[6]===q)push(a[0],a[1],a[2],a[3],a[6]||'')}
 if(q.length>2)for(const a of allAirports()){if(String(a[1]).toUpperCase().includes(q)||String(a[7]).toUpperCase().includes(q))push(a[0],a[1],a[2],a[3],a[6]||'')}
 return out}

/* ======================= SHELL ======================= */
const PANELS={charts:['Charts',0,'<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 12h7M9 16h5"/>'],flight:['Flight',1,'<path d="M3 13l8-2 4-8 2 1-2 8 6 2-1 2-6-1-3 6-2-1 1-6-7 1z"/>'],navlog:['Nav log',1,'<path d="M4 5h16M4 10h16M4 15h16M4 20h10"/>'],airport:['Airport',1,'<path d="M3 21h18M6 21V9l6-4 6 4v12M10 21v-5h4v5"/>'],wx:['Weather',1,'<path d="M7 18h10a4 4 0 0 0 0-8 6 6 0 0 0-11.5 1.5A3.3 3.3 0 0 0 7 18z"/>'],perf:['Performance',1,'<path d="M4 18a8 8 0 1 1 16 0"/><path d="M12 18l4-6"/>'],wb:['Weight & balance',1,'<path d="M12 4v16M5 8h14M5 8l-3 7h6zM19 8l-3 7h6z"/>'],chk:['Checklists',1,'<path d="M4 6l2 2 3-3M4 13l2 2 3-3M12 7h8M12 14h8"/>'],notes:['Scratchpad',1,'<path d="M4 20l4-1 11-11-3-3L5 16z"/>'],uploads:['Chart manager',1,'<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>'],set:['Settings',1,'<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>']};
const RAIL1=['charts','flight','navlog','airport','wx'],RAIL2=['perf','wb','chk','notes'],RAIL3=['uploads','set'];
const railBtn=k=>`<button data-p="${k}" title="${PANELS[k][0]}"><svg viewBox="0 0 24 24">${PANELS[k][2]}</svg><span>${PANELS[k][0].split(' ')[0]}</span></button>`;
$('#rail').innerHTML=`<div class="logo" title="FlightDeck EFB"><i></i></div>`+RAIL1.map(railBtn).join('')+'<hr>'+RAIL2.map(railBtn).join('')+'<span class="sp"></span>'+RAIL3.map(railBtn).join('');
$('#rail').onclick=e=>{const b=e.target.closest('[data-p]');if(!b)return;if(S.tab===b.dataset.p&&$('#panel').classList.contains('on'))return closePanel();go(b.dataset.p)};
function go(t){if(t==='map')return closePanel();if(!PANELS[t])return;if(t==='airport'||t==='charts')ensureAP(S.apt);S.tab=t;save();const p=$('#panel');p.classList.add('on');p.classList.toggle('wide',!!PANELS[t][1]);$('#ptitle').textContent=PANELS[t][0];
 $$('.pv').forEach(v=>v.classList.toggle('on',v.id==='v-'+t));$$('#rail [data-p]').forEach(b=>b.classList.toggle('on',b.dataset.p===t));$('#pbody').scrollTop=0;RENDER[t]&&RENDER[t]();layout()}
function closePanel(){$('#panel').classList.remove('on');S.tab='';save();$$('#rail [data-p]').forEach(b=>b.classList.remove('on'));layout()}
$('#pclose').onclick=closePanel;
function dlg(title,body,buttons){$('#dlgt').textContent=title;$('#dlgb').innerHTML=body;$('#dlgf').innerHTML=buttons.map((b,i)=>`<button data-i="${i}" class="${i===0?'pri':''}">${b[0]}</button>`).join('');$('#dlgback').classList.add('on');
 $('#dlgf').onclick=e=>{const b=e.target.closest('[data-i]');if(b){const f=buttons[+b.dataset.i][1];Promise.resolve(f?f():undefined).then(r=>{if(r!==false)closeDlg()})}}}
function closeDlg(){$('#dlgback').classList.remove('on');$('#dlgb').innerHTML=''}
$('#dlgx').onclick=closeDlg;
function cmd(c){({resetnav:()=>{S.act=1;S.ata={};S.fact={};S.dto=null;save();refreshAll();status('Nav log reset')}})[c]?.()}
function applyNight(){document.documentElement.classList.toggle('night',!!S.night)}
function toggleSim(){if(SIM.fly){SIM.fly=false;status('Simulator stopped')}else{const P=PLAN();if(!P)return status('Load a flight plan first');if(S.src==='gps')S.src='sim';
 const d=P.fixes[0];if(gcDist(OWN.sim.lat,OWN.sim.lon,d.lat,d.lon)>5||S.act>=P.fixes.length-1){Object.assign(OWN.sim,{lat:d.lat,lon:d.lon,alt:P.dep.elev||0,trk:brg(d.lat,d.lon,P.fixes[1].lat,P.fixes[1].lon)});S.act=1;S.ata={}}
 OWN.sim.gs=Math.max(OWN.sim.gs,140);SIM.fly=true;SIM.last=performance.now();if(!S.map.follow)S.map.follow=1;status(`Simulator flying ${P.dep.icao} → ${P.arr.icao} ×${S.map.mult}`)}fbarUI();ctlUI();syncOwn()}
function refreshAll(){const P=PLAN();if(P)[P.dep,P.arr,P.altn].forEach(x=>x&&ensureAP(x.icao));updateRoute();fbarUI();if(S.tab&&RENDER[S.tab])RENDER[S.tab]();if(S.viewer)vtabsUI();schedOvl()}

/* ======================= FLIGHT BAR ======================= */
function uiGps(){const g=$('#gps');g.className='chip '+(OWN.src==='gps'?'g':OWN.src==='sim'?'a':'r');$('#gpst').textContent=OWN.src==='gps'?'GPS ±'+Math.round(OWN.acc||0)+'m':OWN.src==='sim'?(SIM.fly?'SIM ▶':'SIM'):'NO GPS'}
function fbarUI(){const P=PLAN(),n=navInfo(),cell=(id,v)=>{const e=$('#f-'+id);if(e)e.textContent=v};
 $('#fplan').innerHTML=P?`<b>${esc(P.callsign||P.fno||'FLT')}</b><span>${esc(P.dep.icao)} → ${esc(P.arr.icao)}</span>`:'<b>No flight</b><span>Import SimBrief</span>';
 cell('gs',Math.round(OWN.gs));cell('alt',Math.round(OWN.alt/10)*10);cell('trk',OWN.lat!=null?hdg3(toMag(OWN.trk,OWN.lat,OWN.lon))+'°':'---');cell('dtk',n?hdg3(n.dtk)+'°':'---');cell('nxt',n?n.t.id:'-----');cell('dist',n?n.dist.toFixed(1):'--.-');cell('ete',n&&n.ete!=null?hhmm(n.ete):'--:--');cell('eta',n&&n.etaDest!=null?utcHM(n.etaDest)+'Z':'--:--');
 $('#bsim').classList.toggle('on',SIM.fly);$('#bsim').textContent=SIM.fly?'■ SIM':'▶ SIM';$('#bmult').textContent='×'+S.map.mult}
$('#fplan').onclick=()=>go('flight');$('#bsim').onclick=toggleSim;$('#bmult').onclick=()=>{S.map.mult={1:10,10:50,50:1}[S.map.mult]||1;save();fbarUI()};
setInterval(()=>{const d=new Date();$('#utc').textContent=`${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}Z`},1000);

/* ======================= SEARCH ======================= */
$('#q').oninput=()=>{const r=searchAirports($('#q').value);$('#qres').innerHTML=r.map(x=>`<button data-k="${esc(x.k)}"><b>${esc(x.k)}</b><span>${esc(x.name)}</span>${x.tag?`<i>${esc(x.tag)}</i>`:''}</button>`).join('')||($('#q').value?`<div class="dim" style="padding:10px">No airport found${WORLD.ap.length?'':' — download the world database in Settings for every airport'}.</div>`:'');$('#qres').classList.toggle('on',!!$('#q').value)};
$('#qres').onclick=e=>{const b=e.target.closest('[data-k]');if(!b)return;selectAirport(b.dataset.k,true);$('#q').value='';$('#qres').classList.remove('on');$('#q').blur()};
$('#q').onkeydown=e=>{if(e.key==='Enter'){const f=$('#qres button');if(f)f.click()}if(e.key==='Escape'){$('#q').value='';$('#qres').classList.remove('on')}};
function selectAirport(k,fly){S.apt=k;const a=ensureAP(k);S.recent=[k,...(S.recent||[]).filter(x=>x!==k)].slice(0,8);save();
 if(fly&&MAP){const ll=AP_LL(k);if(ll){S.map.follow=0;ctlUI();MAP.flyTo({center:[ll[1],ll[0]],zoom:Math.max(MAP.getZoom(),11.5),duration:1200})}}go('charts')}

/* ======================= MAP ======================= */
let MAP=null,MAPOK=false,ovPend=false,ovHits=[];const OVL=$('#ovl');
const BASES={dark:{n:'Night',u:'https://tiles.openfreemap.org/styles/positron',dark:1},light:{n:'Day',u:'https://tiles.openfreemap.org/styles/positron'},terrain:{n:'Terrain',u:'https://tiles.openfreemap.org/styles/liberty'},sat:{n:'Satellite',r:'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'},offline:{n:'Outline (offline)'}};
const landGeo=()=>({type:'FeatureCollection',features:[COAST,TAS,NZN,NZS].map(p=>({type:'Feature',properties:{},geometry:{type:'Polygon',coordinates:[p]}}))});
const offlineStyle=()=>({version:8,sources:{land:{type:'geojson',data:landGeo()}},layers:[{id:'bg',type:'background',paint:{'background-color':'#0a1420'}},{id:'land',type:'fill',source:'land',paint:{'fill-color':'#151c27'}},{id:'coast',type:'line',source:'land',paint:{'line-color':'#2c3f57','line-width':1.2}}]});
function darken(st){for(const l of st.layers){const id=l.id,p=l.paint=l.paint||{};
 if(l.type==='background')p['background-color']='#0f1520';
 else if(l.type==='fill'){delete p['fill-pattern'];delete p['fill-outline-color'];if(/water|ocean|lake|river/.test(id))p['fill-color']='#0a1826';else if(/building/.test(id)){p['fill-color']='#1a212d';p['fill-opacity']=.7}else if(/aeroway|airport/.test(id))p['fill-color']='#1d2533';else if(/park|wood|forest|grass|landcover|landuse|green/.test(id)){p['fill-color']='#131b24';p['fill-opacity']=.7}else p['fill-color']='#141b26'}
 else if(l.type==='line'){delete p['line-pattern'];if(/water|river|stream|canal/.test(id))p['line-color']='#0d2134';else if(/boundary|admin/.test(id))p['line-color']='#3a4a62';else if(/aeroway/.test(id))p['line-color']='#4a5468';else{p['line-color']='#232c3a';p['line-opacity']=.85}}
 else if(l.type==='symbol'){p['text-color']=/country|state|continent/.test(id)?'#8592a8':/city|town|place/.test(id)?'#77839a':'#5b667a';p['text-halo-color']='#0d121a';p['text-halo-width']=1.2;p['icon-opacity']=.45}
 else if(l.type==='fill-extrusion')l.layout=Object.assign(l.layout||{},{visibility:'none'})}}
function addAeroway(st,dark){const src=Object.keys(st.sources).find(k=>st.sources[k].type==='vector');if(!src)return;const font=(st.layers.find(l=>l.layout&&l.layout['text-font'])||{layout:{'text-font':['Noto Sans Regular']}}).layout['text-font'];
 const fi=st.layers.findIndex(l=>l.type==='symbol');const ins=fi<0?st.layers.length:fi;const W=(a,b,c)=>['interpolate',['exponential',2],['zoom'],12,a,16,b,19,c];
 st.layers.splice(ins,0,
  {id:'fd-apron',type:'fill',source:src,'source-layer':'aeroway',minzoom:11,filter:['==',['get','class'],'apron'],paint:{'fill-color':dark?'#1e2634':'#e4e6ea'}},
  {id:'fd-twy-edge',type:'line',source:src,'source-layer':'aeroway',minzoom:11,filter:['==',['get','class'],'taxiway'],layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':dark?'#0b0f16':'#9aa0a8','line-width':W(1.6,16,90)}},
  {id:'fd-twy',type:'line',source:src,'source-layer':'aeroway',minzoom:11,filter:['==',['get','class'],'taxiway'],layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':dark?'#4b5568':'#d4d7dc','line-width':W(1,13,80)}},
  {id:'fd-twy-cl',type:'line',source:src,'source-layer':'aeroway',minzoom:14,filter:['==',['get','class'],'taxiway'],paint:{'line-color':'#e3b500','line-width':W(.2,1,4)}},
  {id:'fd-rwy',type:'line',source:src,'source-layer':'aeroway',minzoom:9,filter:['==',['get','class'],'runway'],paint:{'line-color':dark?'#a3acba':'#3b4048','line-width':W(2.5,34,240)}},
  {id:'fd-rwy-cl',type:'line',source:src,'source-layer':'aeroway',minzoom:13,filter:['==',['get','class'],'runway'],paint:{'line-color':'#ffffff','line-width':W(.2,1.2,5),'line-dasharray':[6,5]}});
 st.layers.push({id:'fd-twy-lbl',type:'symbol',source:src,'source-layer':'aeroway',minzoom:14.2,filter:['all',['==',['get','class'],'taxiway'],['has','ref']],layout:{'symbol-placement':'line','text-field':['get','ref'],'text-font':font,'text-size':13,'symbol-spacing':260,'text-letter-spacing':.05},paint:{'text-color':'#ffd400','text-halo-color':'#000','text-halo-width':3}},
  {id:'fd-rwy-lbl',type:'symbol',source:src,'source-layer':'aeroway',minzoom:13,filter:['all',['==',['get','class'],'runway'],['has','ref']],layout:{'symbol-placement':'line','text-field':['get','ref'],'text-font':font,'text-size':14},paint:{'text-color':'#fff','text-halo-color':'#c0392b','text-halo-width':3}})}
async function getStyle(k){const b=BASES[k]||BASES.dark;if(k==='offline')return offlineStyle();
 if(b.r)return {version:8,sources:{sat:{type:'raster',tiles:[b.r],tileSize:256,maxzoom:19}},layers:[{id:'sat',type:'raster',source:'sat'}]};
 const r=await fetch(b.u);if(!r.ok)throw new Error('style '+r.status);const st=await r.json();if(b.dark)darken(st);addAeroway(st,!!b.dark);return st}
let mapOffline=false;
async function initMap(){if(!window.maplibregl){$('#mapmsg').innerHTML='<b>Map engine unavailable.</b><br>Connect to the internet once so FlightDeck can download and cache it.';$('#mapmsg').classList.add('on');return}
 let st;try{st=await getStyle(S.base)}catch(e){st=offlineStyle();mapOffline=true;mapNote()}
 MAP=new maplibregl.Map({container:'map',style:st,center:S.map.c||[153.5047,-28.1644],zoom:S.map.z??8,bearing:S.map.b||0,attributionControl:false,maxPitch:0,pitchWithRotate:false,fadeDuration:0,dragRotate:true,renderWorldCopies:false});
 MAP.touchPitch&&MAP.touchPitch.disable();
 MAP.on('load',()=>{MAPOK=true;addOverlays();schedOvl();if(S.map.follow)followOwn(true)});MAP.on('style.load',()=>{addOverlays();schedOvl()});
 MAP.on('render',schedOvl);MAP.on('rotate',ctlUI);
 MAP.on('moveend',()=>{const c=MAP.getCenter();S.map.c=[c.lng,c.lat];S.map.z=MAP.getZoom();S.map.b=MAP.getBearing();save()});
 MAP.on('dragstart',e=>{if(e.originalEvent&&S.map.follow){S.map.follow=0;ctlUI()}});MAP.on('click',mapClick);
 attribUI()}
function mapNote(){$('#mapmsg').innerHTML=`<b>Offline map</b> — vector map tiles could not be loaded here, so a simple outline is shown. Online, FlightDeck uses a full-detail world map (and caches what you view).`;$('#mapmsg').classList.add('on');setTimeout(()=>$('#mapmsg').classList.remove('on'),9000)}
function attribUI(){$('#attrib').textContent=S.base==='sat'?'Imagery © Esri, Maxar, Earthstar Geographics':mapOffline||S.base==='offline'?'Outline map':'© OpenFreeMap © OpenMapTiles © OpenStreetMap contributors'}
async function setBase(k){S.base=k;save();if(!MAP)return;try{const st=await getStyle(k);mapOffline=false;MAP.setStyle(st,{diff:false})}catch(e){mapOffline=true;MAP.setStyle(offlineStyle(),{diff:false});mapNote()}attribUI();layersUI()}
const FC=f=>({type:'FeatureCollection',features:f});
function addOverlays(){if(!MAP||!MAP.isStyleLoaded())return;const add=(id,src)=>{if(!MAP.getSource(id))MAP.addSource(id,{type:'geojson',data:src})};
 add('fd-route',FC([]));add('fd-act',FC([]));add('fd-trail',FC([]));add('fd-dto',FC([]));
 const L=(o)=>{if(!MAP.getLayer(o.id))MAP.addLayer(o)};
 L({id:'fd-trail-l',type:'line',source:'fd-trail',paint:{'line-color':'#3aa0ff','line-width':2.5,'line-dasharray':[1,1.6],'line-opacity':.9}});
 L({id:'fd-route-case',type:'line',source:'fd-route',layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#14000f','line-width':['interpolate',['linear'],['zoom'],3,4,10,8]}});
 L({id:'fd-route-l',type:'line',source:'fd-route',layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#e43cf0','line-width':['interpolate',['linear'],['zoom'],3,2.2,10,4.5]}});
 L({id:'fd-act-l',type:'line',source:'fd-act',paint:{'line-color':'#ffffff','line-width':2,'line-dasharray':[2,2]}});
 L({id:'fd-dto-l',type:'line',source:'fd-dto',paint:{'line-color':'#3aa0ff','line-width':3.5}});
 updateRoute();updateTrail();
 ['fd-trail-l','fd-route-case','fd-route-l','fd-act-l'].forEach(id=>MAP.getLayer(id)&&MAP.setLayoutProperty(id,'visibility',(id==='fd-trail-l'?S.ov.trail:S.ov.route)?'visible':'none'))}
function gcLine(a,b){const d=gcDist(a.lat,a.lon,b.lat,b.lon),n=Math.max(1,Math.min(64,Math.ceil(d/40))),c0=brg(a.lat,a.lon,b.lat,b.lon),out=[];for(let i=0;i<=n;i++){const p=i===n?[b.lat,b.lon]:dest(a.lat,a.lon,c0,d*i/n);out.push([p[1],p[0]])}return out}
function updateRoute(){if(!MAPOK||!MAP.getSource('fd-route'))return;const P=PLAN();if(!P){MAP.getSource('fd-route').setData(FC([]));MAP.getSource('fd-act').setData(FC([]));return}
 const fx=P.fixes,co=[];for(let i=1;i<fx.length;i++){const seg=gcLine(fx[i-1],fx[i]);if(i>1)seg.shift();co.push(...seg)}
 MAP.getSource('fd-route').setData(FC([{type:'Feature',properties:{},geometry:{type:'LineString',coordinates:co}}]));
 const a=Math.min(S.act,fx.length-1);MAP.getSource('fd-act').setData(FC(a>0&&!S.dto?[{type:'Feature',properties:{},geometry:{type:'LineString',coordinates:gcLine(fx[a-1],fx[a])}}]:[]));
 MAP.getSource('fd-dto').setData(FC(S.dto&&OWN.lat!=null?[{type:'Feature',properties:{},geometry:{type:'LineString',coordinates:gcLine({lat:OWN.lat,lon:OWN.lon},S.dto)}}]:[]))}
let trailT=0;function updateTrail(){if(!MAPOK||!MAP.getSource('fd-trail'))return;MAP.getSource('fd-trail').setData(FC(TRAIL.length>1?[{type:'Feature',properties:{},geometry:{type:'LineString',coordinates:TRAIL.map(t=>[t[1],t[0]])}}]:[]))}
function followOwn(instant){if(!MAP||OWN.lat==null||!S.map.follow)return;const o={center:[OWN.lon,OWN.lat],bearing:S.map.follow===2?OWN.trk:MAP.getBearing(),duration:instant?0:(OWN.src==='gps'?950:420),easing:t=>t,essential:true};
 if(S.map.follow===2)o.padding={top:Math.round(OVL.clientHeight*0.35),bottom:0,left:0,right:0};else o.padding={top:0,bottom:0,left:0,right:0};MAP.easeTo(o)}
hooks.push(()=>{followOwn();fbarUI();schedOvl();const t=Date.now();if(t-trailT>3000){trailT=t;updateTrail()}if(S.dto)updateRoute()});
let lastAct=-1;hooks.push(()=>{if(S.act!==lastAct){lastAct=S.act;updateRoute()}});
function schedOvl(){if(ovPend)return;ovPend=true;requestAnimationFrame(drawOvl)}
const navSym={VOR:'vor','VOR-DME':'vordme',VORTAC:'vortac',TACAN:'vortac',NDB:'ndb','NDB-DME':'ndb',DME:'dme'};
function drawOvl(){ovPend=false;const w=OVL.parentNode.clientWidth,h=OVL.parentNode.clientHeight,dpr=devicePixelRatio||1;if(OVL.width!==Math.round(w*dpr)||OVL.height!==Math.round(h*dpr)){OVL.width=w*dpr;OVL.height=h*dpr}
 const x=OVL.getContext('2d');x.setTransform(dpr,0,0,dpr,0,0);x.clearRect(0,0,w,h);ovHits=[];if(!MAP)return;
 const z=MAP.getZoom(),b=MAP.getBounds(),pad=1,inB=(la,lo)=>la>b.getSouth()-pad&&la<b.getNorth()+pad&&lo>b.getWest()-pad&&lo<b.getEast()+pad,P=(la,lo)=>{const p=MAP.project([lo,la]);return [p.x,p.y]},brng=MAP.getBearing();
 const boxes=[],free=(bx,by,bw,bh)=>{for(const q of boxes)if(bx<q[0]+q[2]&&bx+bw>q[0]&&by<q[1]+q[3]&&by+bh>q[1])return false;boxes.push([bx,by,bw,bh]);return true};
 const label=(t,px,py,col,font,force)=>{x.font=font;const tw=x.measureText(t).width;if(!force&&!free(px,py-11,tw+4,14))return;x.lineWidth=3.5;x.strokeStyle='rgba(6,9,14,.92)';x.strokeText(t,px,py);x.fillStyle=col;x.fillText(t,px,py)};
 const P0=PLAN(),plan=new Set(P0?[P0.dep.icao,P0.arr.icao,P0.altn&&P0.altn.icao]:[]);
 // ownship first (priority for labels area)
 let own=null;if(OWN.lat!=null)own=P(OWN.lat,OWN.lon);if(own)boxes.push([own[0]-18,own[1]-18,36,36]);
 // route waypoints
 if(P0&&S.ov.route){P0.fixes.forEach((f,i)=>{if(!inB(f.lat,f.lon)||f.type==='apt')return;const q=P(f.lat,f.lon),act=i===S.act&&!S.dto;x.fillStyle=act?'#3aa0ff':'#e43cf0';x.strokeStyle='#08040a';x.lineWidth=1.5;
  if(f.type==='toc'||f.type==='tod'){x.beginPath();x.arc(q[0],q[1],4.5,0,7);x.fill();x.stroke()}else{x.beginPath();x.moveTo(q[0],q[1]-6.5);x.lineTo(q[0]+6,q[1]+4.5);x.lineTo(q[0]-6,q[1]+4.5);x.closePath();x.fill();x.stroke()}
  ovHits.push({k:f.id,lat:f.lat,lon:f.lon,x:q[0],y:q[1],kind:'fix',i,f});
  if(S.ov.lbl){const alt=f.alt!=null&&f.type!=='toc'&&f.type!=='tod'?(f.alt>=10000?' FL'+Math.round(f.alt/100):' '+f.alt):'';label(f.id+alt,q[0]+9,q[1]-7,act?'#9fd0ff':'#f6c8fb','600 12px -apple-system,Segoe UI,Arial',act)}})}
 // airports
 if(S.ov.apt&&z>=3&&z<15.5){const minT=z>=8.5?'S':z>=5.5?'M':'L';for(const a of allAirports()){const t=a[5];if(t==='S'&&minT!=='S')continue;if(t==='M'&&minT==='L')continue;if(!inB(a[2],a[3]))continue;const k=a[0],q=P(a[2],a[3]),pl=plan.has(k),db=!!(AP[k]&&!AP[k].world),r=t==='L'?6.5:t==='M'?5:3.8;
  const col=pl?'#e43cf0':db?'#38bdf8':t==='S'?'#8fa6bd':'#5fb7e6';x.strokeStyle=col;x.lineWidth=2;x.beginPath();x.arc(q[0],q[1],r,0,7);x.stroke();if(t!=='S'){x.beginPath();for(let i=0;i<4;i++){const an=i*Math.PI/2-brng*D2R;x.moveTo(q[0]+Math.sin(an)*r,q[1]-Math.cos(an)*r);x.lineTo(q[0]+Math.sin(an)*(r+3.5),q[1]-Math.cos(an)*(r+3.5))}x.stroke()}if(db||pl){x.fillStyle=col;x.beginPath();x.arc(q[0],q[1],2.2,0,7);x.fill()}
  ovHits.push({k,lat:a[2],lon:a[3],x:q[0],y:q[1],kind:'apt'});
  if(S.ov.lbl&&(pl||t==='L'&&z>=4.2||t==='M'&&z>=6.5||t==='S'&&z>=9.5))label(k,q[0]+r+4,q[1]+4,pl?'#f6c8fb':'#d6ecff','700 12px -apple-system,Segoe UI,Arial',pl)}}
 // navaids
 if(S.ov.nav&&z>=6.2&&WORLD.nav.length){for(const n of WORLD.nav){if(!inB(n[4],n[5]))continue;const q=P(n[4],n[5]),s=navSym[n[2]]||'vor';x.lineWidth=1.6;
  if(s==='ndb'){x.strokeStyle='#c38cff';x.setLineDash([1.5,2.2]);x.beginPath();x.arc(q[0],q[1],7,0,7);x.stroke();x.setLineDash([]);x.fillStyle='#c38cff';x.beginPath();x.arc(q[0],q[1],2,0,7);x.fill()}
  else{x.strokeStyle='#62c6ff';if(s!=='dme'){x.beginPath();for(let i=0;i<6;i++){const an=i*Math.PI/3;x.lineTo(q[0]+7*Math.cos(an),q[1]+7*Math.sin(an))}x.closePath();x.stroke()}if(s==='vordme'||s==='dme'){x.strokeRect(q[0]-8,q[1]-7,16,14)}x.fillStyle='#62c6ff';x.beginPath();x.arc(q[0],q[1],1.8,0,7);x.fill()}
  ovHits.push({k:n[0],lat:n[4],lon:n[5],x:q[0],y:q[1],kind:'nav',n});
  if(S.ov.lbl&&z>=7.2)label(`${n[0]} ${n[3]}`,q[0]+10,q[1]-8,s==='ndb'?'#dcc3ff':'#bfe6ff','600 11px -apple-system,Segoe UI,Arial')}}
 // range rings + ownship
 if(own){const mpp=40075016.686*Math.cos(OWN.lat*D2R)/(512*Math.pow(2,z)),pxnm=NM/mpp;
  if(S.ov.rings){const want=Math.min(w,h)*0.2/pxnm,rn=[0.25,0.5,1,2,5,10,20,40,80,160,320].find(v=>v>=want)||320;x.strokeStyle='rgba(220,232,245,.45)';x.lineWidth=1;x.setLineDash([5,6]);[1,2].forEach(f=>{x.beginPath();x.arc(own[0],own[1],rn*f*pxnm,0,7);x.stroke();label(rn*f+' NM',own[0]+4,own[1]-rn*f*pxnm-5,'#c9d6e6','11px -apple-system,Arial',true)});x.setLineDash([])}
  if(OWN.acc&&OWN.src==='gps'){x.fillStyle='rgba(58,160,255,.14)';x.beginPath();x.arc(own[0],own[1],Math.max(6,OWN.acc/mpp),0,7);x.fill()}
  const an=(OWN.trk-brng)*D2R;if(OWN.gs>25){const len=OWN.gs/60*2*pxnm;x.strokeStyle='rgba(255,255,255,.85)';x.lineWidth=2;x.beginPath();x.moveTo(own[0],own[1]);x.lineTo(own[0]+Math.sin(an)*len,own[1]-Math.cos(an)*len);x.stroke();[1,2].forEach(m=>{const l=len*m/2;x.beginPath();x.arc(own[0]+Math.sin(an)*l,own[1]-Math.cos(an)*l,2.5,0,7);x.fillStyle='#fff';x.fill()})}
  x.save();x.translate(own[0],own[1]);x.rotate(an);x.fillStyle='#ffd400';x.strokeStyle='#000';x.lineWidth=2;x.beginPath();[[0,-19],[3.2,-7],[17,1.5],[17,5],[3,2.5],[2.2,11],[7,15],[7,17.5],[0,15.5],[-7,17.5],[-7,15],[-2.2,11],[-3,2.5],[-17,5],[-17,1.5],[-3.2,-7]].forEach((p,i)=>i?x.lineTo(...p):x.moveTo(...p));x.closePath();x.fill();x.stroke();x.restore()}
 // scale
 const mppC=40075016.686*Math.cos(MAP.getCenter().lat*D2R)/(512*Math.pow(2,z)),pn=NM/mppC,sv=[0.1,0.25,0.5,1,2,5,10,20,50,100,200,500].find(v=>v*pn>70)||500;$('#scale').innerHTML=`<i style="width:${sv*pn}px"></i>${sv} NM`}
function mapClick(e){const px=e.point.x,py=e.point.y;let best=null,bd=22;for(const h of ovHits){const d=Math.hypot(h.x-px,h.y-py);if(d<bd||(h.kind==='fix'&&d<bd+4)){bd=d;best=h}}
 const pop=$('#mpop');if(!best){pop.classList.remove('on');return}
 const d=OWN.lat!=null?gcDist(OWN.lat,OWN.lon,best.lat,best.lon):null,bm=OWN.lat!=null?toMag(brg(OWN.lat,OWN.lon,best.lat,best.lon),OWN.lat,OWN.lon):null,wa=best.kind==='apt'?worldAp(best.k):null,a=best.kind==='apt'?AP[best.k]:null;
 let rows=`<span>Position</span><b>${fmtLat(best.lat)} ${fmtLon(best.lon)}</b>`+(d!=null?`<span>From ownship</span><b>${hdg3(bm)}° · ${d.toFixed(1)} NM</b>`:'');
 if(best.kind==='nav')rows+=`<span>Type</span><b>${esc(best.n[2])}</b><span>Frequency</span><b>${esc(best.n[3])}</b><span>Name</span><b>${esc(best.n[1])}</b>`;
 if(best.kind==='fix')rows+=`<span>Airway</span><b>${esc(best.f.awy||'—')}</b><span>Planned alt</span><b>${best.f.alt??'—'}</b><span>Fuel plan</span><b>${fmtK(best.f.fuelRem)}</b>`;
 if(best.kind==='apt')rows+=`<span>Elevation</span><b>${a?a.elev:wa?Math.round(wa[4]):'—'} ft</b>`+((wa&&WORLD.rw[best.k])?`<span>Runways</span><b>${WORLD.rw[best.k].filter(r=>!r[11]).map(r=>r[0]+'/'+r[4]).join(' ')}</b>`:a?`<span>Runways</span><b>${a.R.map(r=>r.a+'/'+r.b).join(' ')}</b>`:'');
 const name=best.kind==='apt'?(a?a.name:wa?wa[1]:''):best.kind==='nav'?best.n[1]:'';
 pop.innerHTML=`<header><b>${esc(best.k)}</b><span>${esc(name)}</span><button id="mpx" aria-label="Close">✕</button></header><div class="kv">${rows}</div><div class="row">${best.kind==='apt'?'<button id="mpc" class="pri">Charts</button><button id="mpi">Info</button>':''}<button id="mpd">Direct to</button></div>`;
 pop.classList.add('on');const mw=OVL.clientWidth,mh=OVL.clientHeight;pop.style.left=Math.min(px+12,mw-pop.offsetWidth-8)+'px';pop.style.top=Math.min(py+12,mh-pop.offsetHeight-8)+'px';
 pop.onclick=ev=>{const id=ev.target.id;if(id==='mpx')pop.classList.remove('on');if(id==='mpd'){if(best.kind==='fix'){S.dto=null;S.act=Math.max(1,best.i)}else S.dto={id:best.k,lat:best.lat,lon:best.lon};save();pop.classList.remove('on');updateRoute();fbarUI();status('Direct to '+best.k)}
  if(id==='mpc'){pop.classList.remove('on');selectAirport(best.k,false)}if(id==='mpi'){pop.classList.remove('on');S.apt=best.k;ensureAP(best.k);save();go('airport')}}}
/* map controls */
function ctlUI(){const f=S.map.follow;$('#cfol').classList.toggle('on',!!f);$('#cfol').innerHTML=f===2?'<svg viewBox="0 0 24 24"><path d="M12 3l6 17-6-4-6 4z"/></svg>':'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/></svg>';$('#cfol').title=f===2?'Track up (tap: off)':f?'Following (tap: track up)':'Follow ownship';
 const b=MAP?MAP.getBearing():0;$('#ccmp svg').style.transform=`rotate(${-b}deg)`}
$('#czi').onclick=()=>MAP&&MAP.zoomIn();$('#czo').onclick=()=>MAP&&MAP.zoomOut();
$('#ccmp').onclick=()=>{if(!MAP)return;if(S.map.follow===2)S.map.follow=1;MAP.easeTo({bearing:0,duration:400});save();ctlUI()};
$('#cfol').onclick=()=>{S.map.follow=S.map.follow===0?1:S.map.follow===1?2:0;if(S.map.follow===0&&MAP)MAP.easeTo({bearing:0,padding:{top:0,bottom:0,left:0,right:0},duration:300});save();ctlUI();if(OWN.lat==null)status('No position yet');followOwn()};
$('#clay').onclick=()=>{const l=$('#layers');l.classList.toggle('on');if(l.classList.contains('on'))layersUI()};
const OVN=[['apt','Airports'],['nav','Navaids (VOR/NDB)'],['lbl','Labels'],['route','Flight plan'],['rings','Range rings'],['trail','Track log']];
function layersUI(){$('#layers').innerHTML=`<h4>Base map</h4><div class="segv">${Object.entries(BASES).map(([k,b])=>`<button data-b="${k}" class="${S.base===k?'on':''}">${b.n}</button>`).join('')}</div><h4>Overlays</h4>${OVN.map(([k,n])=>`<label class="sw"><span>${n}</span><input type="checkbox" data-o="${k}" ${S.ov[k]?'checked':''}><i></i></label>`).join('')}
 <h4>Data</h4><p class="dim sm">${WORLD.ap.length?`${WORLD.ap.length.toLocaleString()} airports · ${WORLD.nav.length.toLocaleString()} navaids`:'Australian set only.'} <a href="#" id="lworld">${WORLD.ap.length?'Update':'Download world database'}</a></p><button id="ltrail" class="sm">Clear track log</button>`}
$('#layers').onclick=e=>{const b=e.target.closest('[data-b]');if(b)setBase(b.dataset.b);if(e.target.id==='lworld'){e.preventDefault();$('#layers').classList.remove('on');go('set')}if(e.target.id==='ltrail'){TRAIL.length=0;updateTrail()}};
$('#layers').onchange=e=>{const k=e.target.dataset.o;if(!k)return;S.ov[k]=e.target.checked?1:0;save();addOverlays();schedOvl()};

/* ======================= LAYOUT (panel / viewer split) ======================= */
function layout(){const v=$('#viewer'),on=!!S.viewer,full=!!S.vfull||innerWidth<760;v.classList.toggle('on',on);v.classList.toggle('full',on&&full);const W=$('#stage').clientWidth;
 const vw=on?(full?W:Math.round(W*S.vw)):0;v.style.width=on?vw+'px':'';$('#mapwrap').style.right=(on&&!full?vw:0)+'px';$('#vsplit').style.display=on&&!full?'block':'none';$('#vsplit').style.right=(vw-5)+'px';
 if(MAP)requestAnimationFrame(()=>{MAP.resize();schedOvl()});if(on&&PZ)requestAnimationFrame(()=>drawOwnChart())}
window.addEventListener('resize',()=>{layout()});
{let drag=false;const sp=$('#vsplit');sp.onpointerdown=e=>{sp.setPointerCapture(e.pointerId);drag=true};sp.onpointermove=e=>{if(!drag)return;const r=$('#stage').getBoundingClientRect();S.vw=Math.max(.3,Math.min(.75,(r.right-e.clientX)/r.width));layout()};sp.onpointerup=sp.onpointercancel=()=>{if(drag){drag=false;save();if(PZ)PZ.fit()}}}

/* ======================= CHART LIST (Navigraph-style) ======================= */
const CATS=['STAR','APP','TAXI','SID','REF'];let UPL=[];
function chartsFor(k){const a=ensureAP(k),P=PLAN(),L=[];
 UPL.filter(u=>u.icao===k).sort((p,q)=>String(p.code||p.name).localeCompare(String(q.code||q.name))).forEach(u=>L.push({cat:u.cat,id:'u:'+u.id,code:u.code||u.cat,t:u.name,up:u,geo:!!u.geo}));
 if(a){L.push({cat:'REF',id:'info',code:'10-1P',t:'Aerodrome data & frequencies',gen:1});L.push({cat:'TAXI',id:'apt',code:'10-9',t:'Airport diagram'+(a.world||a.autoNote?' (generated)':''),geo:1,gen:1});L.push({cat:'TAXI',id:'park',code:'10-9A',t:'Parking / stand coordinates',geo:1,gen:1})}
 else if(planAp(k))L.push({cat:'REF',id:'oref',code:'OFP',t:'Airport data from OFP',gen:1});
 if(P&&P.dep.icao===k)L.push({cat:'SID',id:'sid',code:'OFP SID',t:(P.sid||'Departure route')+(P.dep.rwy?' · RWY '+P.dep.rwy:''),geo:1,ofp:1});
 if(P&&P.arr.icao===k)L.push({cat:'STAR',id:'star',code:'OFP STAR',t:(P.star||'Arrival route')+(P.arr.rwy?' · RWY '+P.arr.rwy:''),geo:1,ofp:1});
 if(a)a.R.filter(r=>!r.minor).forEach(r=>r.ends.forEach(e=>L.push({cat:'APP',id:'app-'+e.id,code:'RNAV '+e.id,t:'RNAV (GNSS) RWY '+e.id+' — simulated',rw:e.id,geo:1,gen:1})));
 return L}
RENDER.charts=()=>{const v=$('#v-charts'),k=S.apt,a=ensureAP(k),wa=worldAp(k),pa=planAp(k),P=PLAN();
 const name=a?a.name:wa?wa[1]:pa?pa.name:'';const all=chartsFor(k);if(!all.find(c=>c.cat===S.ccat)&&all.length)S.ccat=(all.find(c=>c.up)||all[0]).cat;
 const quick=[];if(P)[['DEP',P.dep],['ARR',P.arr],['ALTN',P.altn]].forEach(([t,x])=>{if(x)quick.push([x.icao,t])});(S.recent||[]).forEach(r=>{if(!quick.find(q=>q[0]===r))quick.push([r,''])});
 const L=all.filter(c=>c.cat===S.ccat);
 v.innerHTML=`<div class="chips">${quick.map(([q,t])=>`<button data-ap="${esc(q)}" class="${q===k?'on':''}">${esc(q)}${t?`<small>${t}</small>`:''}</button>`).join('')}</div>
 <div class="aphead"><div><b>${esc(k)}</b><span>${esc(name)}</span></div><button id="caInfo">Info</button><button id="caMap">Map</button></div>
 ${a&&a.world?'<p class="note">Runway data from OurAirports. Diagram and approaches are generated — upload your own charts in Chart manager.</p>':''}
 <div class="seg cats">${CATS.map(c=>{const n=all.filter(x=>x.cat===c).length;return `<button data-cat="${c}" class="${c===S.ccat?'on':''}" ${n?'':'disabled'}>${c}<small>${n}</small></button>`}).join('')}</div>
 <div class="clist">${L.map(c=>{const pin=S.clips.some(x=>x.apt===k&&x.id===c.id),sel=S.viewer&&S.chart===c.id&&S.apt===k;return `<div class="crow ${sel?'on':''}" data-ch="${esc(c.id)}"><div class="cc">${esc(c.code)}</div><div class="ct">${esc(c.t)}<div class="badges">${c.up?'<i class="b-up">UPLOADED</i>':''}${c.ofp?'<i class="b-ofp">OFP</i>':''}${c.geo?'<i class="b-geo">⌖ GEO</i>':''}</div></div><button class="pin ${pin?'on':''}" data-pin="${esc(c.id)}" aria-label="Pin chart">${pin?'★':'☆'}</button></div>`}).join('')||`<p class="dim" style="padding:14px">${all.length?'No charts in this category.':(wa?'No runway data for this airport yet.':'Airport not in the database. Download the world database in Settings, or upload charts for it in Chart manager.')}</p>`}</div>
 <button class="wide-btn" id="caUp">＋ Upload charts for ${esc(k)}</button>`;
 v.onclick=e=>{const ap=e.target.closest('[data-ap]');if(ap){selectAirport(ap.dataset.ap,true);return}const ct=e.target.closest('[data-cat]');if(ct){S.ccat=ct.dataset.cat;save();RENDER.charts();return}
  const pn=e.target.closest('[data-pin]');if(pn){const i=S.clips.findIndex(x=>x.apt===k&&x.id===pn.dataset.pin);if(i>=0)S.clips.splice(i,1);else{S.clips.push({apt:k,id:pn.dataset.pin});if(S.clips.length>12)S.clips.shift()}save();RENDER.charts();vtabsUI();return}
  const r=e.target.closest('[data-ch]');if(r){openChart(k,r.dataset.ch);return}
  if(e.target.id==='caInfo')go('airport');if(e.target.id==='caMap'){const ll=AP_LL(k);if(ll&&MAP){S.map.follow=0;ctlUI();MAP.flyTo({center:[ll[1],ll[0]],zoom:13.5})}}if(e.target.id==='caUp'){S.upIcao=k;go('uploads')}}};

/* ======================= CHART VIEWER ======================= */
function openChart(apt,id){S.apt=apt;S.chart=id;S.viewer=true;S.rot=0;save();layout();renderChart();if(S.tab==='charts')RENDER.charts();if(innerWidth<760||(S.tab&&PANELS[S.tab]&&PANELS[S.tab][1]))closePanel()}
function closeViewer(){S.viewer=false;save();CUR=null;PZ=null;layout();if(S.tab==='charts')RENDER.charts()}
function vtabsUI(){$('#vtabs').innerHTML=S.clips.map((c,i)=>{const cl=chartsFor(c.apt).find(x=>x.id===c.id);return `<button data-ci="${i}" class="${c.apt===S.apt&&c.id===S.chart?'on':''}"><b>${esc(c.apt)}</b> ${esc(cl?cl.code:c.id)}<i data-cx="${i}" aria-label="Unpin">✕</i></button>`}).join('')||'<span class="dim sm" style="padding:0 10px">Pin charts with ☆ to keep them here</span>'}
$('#vtabs').onclick=e=>{const x=e.target.closest('[data-cx]');if(x){S.clips.splice(+x.dataset.cx,1);save();vtabsUI();if(S.tab==='charts')RENDER.charts();return}const b=e.target.closest('[data-ci]');if(b){const c=S.clips[+b.dataset.ci];openChart(c.apt,c.id)}};
$('#bvx').onclick=closeViewer;$('#bexp').onclick=()=>{S.vfull=!S.vfull;save();layout();setTimeout(()=>PZ&&PZ.fit(),60)};
$('#bpin').onclick=()=>{const i=S.clips.findIndex(x=>x.apt===S.apt&&x.id===S.chart);if(i>=0)S.clips.splice(i,1);else S.clips.push({apt:S.apt,id:S.chart});save();vtabsUI();pinUI();if(S.tab==='charts')RENDER.charts()};
function pinUI(){const on=S.clips.some(x=>x.apt===S.apt&&x.id===S.chart);$('#bpin').textContent=on?'★':'☆';$('#bpin').classList.toggle('on',on)}
$('#bnight').onclick=()=>{S.night=!S.night;save();applyNight();$('#bnight').classList.toggle('on',S.night);if(S.tab)RENDER[S.tab]&&RENDER[S.tab]()};
$('#bpage').onchange=e=>{const m=CUR&&CUR.meta;if(m){m._page=+e.target.value;renderChart()}};
let renderSeq=0;
async function renderChart(){const seq=++renderSeq,svg=$('#csvg'),apt=S.apt,id=S.chart,a=ensureAP(apt);let out=null,meta=null;
 vtabsUI();pinUI();$('#bnight').classList.toggle('on',!!S.night);geoMode=0;geoUI();const L=chartsFor(apt),cl=L.find(c=>c.id===id);
 $('#cttl').innerHTML=cl?`<b>${esc(apt)}</b> <span>${esc(cl.code)}</span> ${esc(cl.t)}`:esc(apt);$('#bgeo').style.display=id.startsWith('u:')?'':'none';$('#bpage').style.display='none';
 $('#cempty').classList.remove('on');
 try{if(id.startsWith('u:')){meta=cl&&cl.up;if(!meta)throw new Error('Uploaded chart not found');$('#cempty').textContent='Loading chart…';$('#cempty').classList.add('on');out=await uploadedOut(meta);if(seq!==renderSeq)return;$('#cempty').classList.remove('on');
   if(meta._pages>1){$('#bpage').innerHTML=Array.from({length:meta._pages},(_,i)=>`<option value="${i+1}" ${(meta._page||1)===i+1?'selected':''}>Page ${i+1}/${meta._pages}</option>`).join('');$('#bpage').style.display=''}}
  else if(id==='apt'&&a)out=aptSVG(a);else if(id==='park'&&a)out=parkSVG(a);else if(id==='info'&&a)out=infoSVG(a);else if(id==='oref'){const x=planAp(apt);if(x)out=orefSVG(x)}else if(id==='sid'||id==='star')out=procSVG(id);else if(id.startsWith('app-')&&a){const e=a.ends.find(x=>x.id===id.slice(4));if(e)out=plateSVG(a,e)}}
 catch(er){console.error(er);if(seq===renderSeq){$('#cempty').textContent='Could not open chart: '+er.message;$('#cempty').classList.add('on')}}
 if(seq!==renderSeq)return;
 if(!out){svg.innerHTML='';CUR=null;PZ=null;$('#taxi').classList.remove('on');if(!$('#cempty').classList.contains('on')){$('#cempty').textContent='Select a chart from the Charts panel.';$('#cempty').classList.add('on')}return}
 CUR={a,id,out,meta};RC=[out.vb[0]+out.vb[2]/2,out.vb[1]+out.vb[3]/2];svg.innerHTML=`<g transform="rotate(${S.rot} ${RC[0]} ${RC[1]})">${out.svg}</g>`;
 (S.annots[ckey()]||[]).forEach(p=>{const el=document.createElementNS('http://www.w3.org/2000/svg','path');Object.entries({d:p.d,stroke:p.c,'stroke-width':p.w,fill:'none','stroke-linecap':'round','stroke-linejoin':'round'}).forEach(([k2,v2])=>el.setAttribute(k2,v2));$('#an',svg).appendChild(el)});
 let vb=out.vb.slice();if(S.rot%180){vb=[RC[0]-vb[3]/2,RC[1]-vb[2]/2,vb[3],vb[2]]}PZ=attachPZ(svg,vb,{onchange:drawOwnChart,onPlace:placeAt});
 $('#taxi').classList.toggle('on',id==='apt'&&!!a);$('#bplace').style.display=(id==='apt'||id==='park')?'':'none';$('#btrk').disabled=!out.geo;
 if(id==='apt'&&a){$('#taxhold').innerHTML='<option value="">Hold short…</option>'+a.tw.filter(t=>t.hold).map(t=>`<option value="${t.n}">${t.n} · ${t.hold.rw.a}/${t.hold.rw.b}</option>`).join('');const tx=S.taxi[a.icao]||{r:'',h:''};$('#taxin').value=tx.r;$('#taxhold').value=tx.h;drawTaxi()}
 drawOwnChart();layout()}

/* ======================= UPLOADED CHARTS: storage, PDF, georef ======================= */
const IMGC=new Map(),PDFC=new Map();
async function ensurePdf(){if(window.pdfjsLib)return;const V='3.11.174';try{await loadScript(`https://cdn.jsdelivr.net/npm/pdfjs-dist@${V}/build/pdf.min.js`)}catch(e){await loadScript(`https://unpkg.com/pdfjs-dist@${V}/build/pdf.min.js`)}pdfjsLib.GlobalWorkerOptions.workerSrc=`https://cdn.jsdelivr.net/npm/pdfjs-dist@${V}/build/pdf.worker.min.js`}
async function chartBlob(m){let b=null;try{b=await IDB.get('files',m.id)}catch(e){}if(b)return b;if(m.url){let r;try{r=await fetch(m.url)}catch(e){throw new Error('Chart is in the cloud and this device is offline (or the bucket blocks CORS — see backend guide).')}if(!r.ok)throw new Error('Cloud download failed: HTTP '+r.status);b=await r.blob();try{await IDB.put('files',m.id,b);m.cached=1}catch(e){}return b}throw new Error('Chart file is missing on this device.')}
async function uploadedOut(m){const page=m._page||1,key=m.id+':'+page;let im=IMGC.get(key);
 if(!im){const blob=await chartBlob(m);
  if(m.type==='pdf'){await ensurePdf();let pdf=PDFC.get(m.id);if(!pdf){pdf=await pdfjsLib.getDocument({data:new Uint8Array(await blob.arrayBuffer())}).promise;PDFC.set(m.id,pdf)}m._pages=pdf.numPages;
   const pg=await pdf.getPage(Math.min(page,pdf.numPages)),v1=pg.getViewport({scale:1}),sc=Math.min(5,3400/Math.max(v1.width,v1.height)),vp=pg.getViewport({scale:sc}),cv=document.createElement('canvas');cv.width=Math.round(vp.width);cv.height=Math.round(vp.height);
   const ctx=cv.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,cv.width,cv.height);await pg.render({canvasContext:ctx,viewport:vp}).promise;const out=await new Promise(r=>cv.toBlob(r,'image/png'));cv.width=cv.height=0;im={url:URL.createObjectURL(out),W:Math.round(vp.width),H:Math.round(vp.height)}}
  else{const url=URL.createObjectURL(blob),dim=await new Promise((res,rej)=>{const i=new Image();i.onload=()=>res([i.naturalWidth,i.naturalHeight]);i.onerror=()=>rej(new Error('Image could not be read'));i.src=url});im={url,W:dim[0],H:dim[1]}}
  IMGC.set(key,im)}
 const {url,W,H}=im;return {svg:`<rect class="c-paper" x="${-W*3}" y="${-H*3}" width="${W*7}" height="${H*7}"/><image class="chartimg" href="${url}" x="0" y="0" width="${W}" height="${H}" preserveAspectRatio="none"/><g id="an"></g><g id="own"></g>`,vb:[0,0,W,H],fs:W/60,geo:geoFn(m,W,H,page),box:[0,0,W,H]}}
function geoFn(m,W,H,page){const g=m&&m.geo;if(!g||(g.page||1)!==page)return null;const p1=g.p1,p2=g.p2,x1=p1.fx*W,y1=p1.fy*H,x2=p2.fx*W,y2=p2.fy*H,cl=Math.cos(p1.lat*D2R),w=(la,lo)=>[(lo-p1.lon)*cl*60,-(la-p1.lat)*60],[E2,N2]=w(p2.lat,p2.lon),vx=x2-x1,vy=y2-y1,den=E2*E2+N2*N2;if(!den)return null;
 const sr=(vx*E2+vy*N2)/den,si=(vy*E2-vx*N2)/den;return (la,lo)=>{const [E,N]=w(la,lo);return [x1+E*sr-N*si,y1+E*si+N*sr]}}
function parseLL(s){s=String(s).toUpperCase().replace(/[°º'"′″]/g,' ').replace(/,/g,' ').trim();let m=s.match(/^(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)$/);if(m){const la=+m[1],lo=+m[2];return Math.abs(la)<=90&&Math.abs(lo)<=180?[la,lo]:null}
 const re=/([NSEW])?\s*(\d+(?:\.\d+)?)(?:\s+(\d+(?:\.\d+)?))?(?:\s+(\d+(?:\.\d+)?))?\s*([NSEW])?/g;const vals=[];let r;while((r=re.exec(s))&&vals.length<2){if(!r[2]){re.lastIndex++;continue}const h=r[1]||r[5];let d=+r[2],mm=r[3]?+r[3]:0,ss=r[4]?+r[4]:0;
  if(!r[3]&&/^\d{6,7}(\.\d+)?$/.test(r[2])){const t=r[2].split('.')[0],deg=t.length===7?3:2;d=+t.slice(0,deg);mm=+t.slice(deg,deg+2);ss=+(t.slice(deg+2)+(r[2].includes('.')?'.'+r[2].split('.')[1]:''))}
  let v=d+mm/60+ss/3600;if(h==='S'||h==='W')v=-v;vals.push({v,h})}
 if(vals.length<2)return null;let la=vals[0],lo=vals[1];if(/[EW]/.test(la.h||'')&&/[NS]/.test(lo.h||''))[la,lo]=[lo,la];return [la.v,lo.v]}
let geoTmp=null;
function geoUI(){const b=$('#geobar');if(!geoMode){b.classList.remove('on');$('#bgeo').classList.remove('on');return}b.classList.add('on');$('#bgeo').classList.add('on');b.innerHTML=`<b>Georeference · point ${geoMode} of 2</b><span>Tap a precisely known spot on the chart (runway threshold, navaid, ARP).</span><button id="geox">Cancel</button>`;$('#geox').onclick=()=>{geoMode=0;geoUI()}}
$('#bgeo').onclick=()=>{if(!CUR||!CUR.meta)return;geoMode=geoMode?0:1;geoTmp=null;penOn=false;placeOn=0;penUI();geoUI()};
function geoTap(p){const m=CUR&&CUR.meta;if(!m)return;const W=CUR.out.vb[2],H=CUR.out.vb[3],fx=p[0]/W,fy=p[1]/H;if(fx<0||fy<0||fx>1||fy>1)return;const a=ensureAP(m.icao);const sug=[];
 if(a){a.ends.forEach(e=>{const ll=a.up(...e.thr);sug.push(['RWY '+e.id+' threshold',ll])});sug.push(['ARP '+a.icao,a.arp])}
 const al=AP_LL(m.icao);if(al&&WORLD.nav.length)WORLD.nav.filter(n=>gcDist(al[0],al[1],n[4],n[5])<40).slice(0,12).forEach(n=>sug.push([n[2]+' '+n[0]+' ('+n[1]+')',[n[4],n[5]]]));
 dlg(`Point ${geoMode}: coordinates`,`<p class="sm dim" style="margin-top:0">Enter the real-world position of the point you tapped, or pick a known point.</p><label>Latitude, longitude</label><input id="gll" placeholder="-28.1565 153.5010  or  28 09 23S 153 30 04E" autocomplete="off">
 ${sug.length?`<label style="margin-top:10px;display:block">Known points near ${esc(m.icao)}</label><select id="gsug"><option value="">— choose —</option>${sug.map((s,i)=>`<option value="${i}">${esc(s[0])}</option>`).join('')}</select>`:''}<div id="gerr" class="msg err" style="display:none"></div>`,
 [['Use point',()=>{let ll=parseLL($('#gll').value);const sv=$('#gsug')&&$('#gsug').value;if(!ll&&sv!=='')ll=sug[+sv][1];if(!ll){$('#gerr').textContent='Enter coordinates like -28.1565 153.5010 or 28 09 23S 153 30 04E.';$('#gerr').style.display='block';return false}
  const pt={fx,fy,lat:ll[0],lon:ll[1]};if(geoMode===1){geoTmp=pt;geoMode=2;geoUI();status('Now tap a second known point, as far from the first as possible')}else{const d=gcDist(geoTmp.lat,geoTmp.lon,pt.lat,pt.lon);if(d<0.05){status('Points are too close together — pick two points further apart');return}m.geo={p1:geoTmp,p2:pt,page:m._page||1};geoMode=0;geoUI();saveMeta(m).then(()=>{IMGC.delete(m.id+':'+(m._page||1));status('Chart georeferenced — ownship will now show on it');renderChart();if(S.tab==='charts')RENDER.charts()})}}],['Cancel']]);
 setTimeout(()=>{const s=$('#gsug');if(s)s.onchange=()=>{if(s.value!=='')$('#gll').value=sug[+s.value][1].map(v=>v.toFixed(6)).join(' ')}},0)}

/* ======================= CHART STORE: local device + Firebase cloud ======================= */
const CLOUD={ready:false,user:null,err:''};
function parseFbConfig(t){if(!t)return null;const m=String(t).match(/\{[\s\S]*\}/);if(!m)return null;let s=m[0].replace(/\/\/.*$/gm,'').replace(/([{,]\s*)([A-Za-z_]\w*)\s*:/g,'$1"$2":').replace(/'/g,'"').replace(/,\s*}/g,'}');try{const o=JSON.parse(s);return o.apiKey&&o.projectId?o:null}catch(e){return null}}
async function cloudInit(){const cfg=parseFbConfig(S.fb);if(!cfg){CLOUD.ready=false;return false}
 try{if(!window.firebase){const V='10.12.2';for(const f of ['app','auth','firestore','storage']){try{await loadScript(`https://cdn.jsdelivr.net/npm/firebase@${V}/firebase-${f}-compat.js`)}catch(e){await loadScript(`https://www.gstatic.com/firebasejs/${V}/firebase-${f}-compat.js`)}}}
  if(!firebase.apps.length)firebase.initializeApp(cfg);CLOUD.ready=true;CLOUD.err='';
  await new Promise(res=>{const off=firebase.auth().onAuthStateChanged(u=>{CLOUD.user=u;off();res()})});firebase.auth().onAuthStateChanged(u=>{CLOUD.user=u;if(S.tab==='uploads')RENDER.uploads()});return true}
 catch(e){CLOUD.ready=false;CLOUD.err=e.message;return false}}
async function cloudList(){const q=await firebase.firestore().collection('charts').get();return q.docs.map(d=>Object.assign({},d.data(),{id:d.id,src:'cloud'}))}
const cleanMeta=m=>{const o={};for(const k in m)if(!k.startsWith('_')&&m[k]!==undefined)o[k]=m[k];return o};
async function saveMeta(m){try{await IDB.put('charts',m.id,cleanMeta(m))}catch(e){}if(m.src==='cloud'&&CLOUD.user){try{const o=cleanMeta(m);delete o.cached;await firebase.firestore().collection('charts').doc(m.id).set(o,{merge:true})}catch(e){status('Cloud update failed: '+e.message)}}}
async function loadUploads(){let local=[];try{local=await IDB.all('charts')}catch(e){}const ids=new Set(local.map(m=>m.id));let cloud=[];
 if(CLOUD.user){try{cloud=await cloudList()}catch(e){CLOUD.err='Could not list cloud charts: '+e.message}}
 cloud.forEach(c=>{if(!ids.has(c.id))local.push(c);else{const l=local.find(x=>x.id===c.id);Object.assign(l,c,{cached:l.cached||1})}});
 let fk=new Set();try{fk=new Set(await IDB.keys('files'))}catch(e){}local.forEach(m=>{m.cached=fk.has(m.id)?1:0});UPL=local;return UPL}
function guessFromName(n){const b=n.replace(/\.[^.]+$/,'').toUpperCase(),o={name:n.replace(/\.[^.]+$/,'').replace(/[_-]+/g,' ').trim()};const m=b.match(/^([A-Z]{3})([A-Z]{2})(\d{2})/);
 if(m){o.icao='Y'+m[1];o.code=m[2]+m[3];o.cat={AD:'TAXI',GN:'APP',IL:'APP',VO:'APP',ND:'APP',LO:'APP',RN:'APP',DG:'SID',SI:'SID',ST:'STAR',NA:'REF',DA:'REF'}[m[2]]||'REF'}
 else if(/STAR/.test(b))o.cat='STAR';else if(/SID|DEP/.test(b))o.cat='SID';else if(/ILS|RNAV|RNP|VOR|NDB|APP|GNSS/.test(b))o.cat='APP';else if(/TAXI|APT|AERODROME|AIRPORT|PARK|GROUND/.test(b))o.cat='TAXI';
 const ic=b.match(/\b([A-Z]{4})\b/);if(!o.icao&&ic&&(AP[ic[1]]||worldAp(ic[1])))o.icao=ic[1];return o}
async function uploadFiles(files,form,onp){const out=[];for(const f of files){const g=guessFromName(f.name),isPdf=/pdf$/i.test(f.type)||/\.pdf$/i.test(f.name);if(!isPdf&&!/^image\//.test(f.type))throw new Error(f.name+': only PDF, PNG, JPG or WebP');
  const m={id:uid(),icao:(form.icao||g.icao||'').toUpperCase().trim(),cat:form.cat==='AUTO'?(g.cat||'REF'):form.cat,name:files.length>1||!form.name?g.name:form.name,code:files.length>1||!form.code?(g.code||''):form.code,eff:form.eff||'',type:isPdf?'pdf':'image',mime:f.type,size:f.size,file:f.name,created:Date.now(),geo:null,src:form.dest};
  if(!/^[A-Z0-9]{3,4}$/.test(m.icao))throw new Error(f.name+': enter a valid ICAO code (e.g. YBCG)');onp(`Saving ${f.name}…`);
  try{await IDB.put('files',m.id,f);m.cached=1}catch(e){if(form.dest==='local')throw new Error('This device does not allow chart storage in this view. Use the installed app.')}
  if(form.dest==='cloud'){if(!CLOUD.user)throw new Error('Sign in to the cloud backend first.');onp(`Uploading ${f.name} to cloud…`);const path=`charts/${m.icao}/${m.id}-${f.name.replace(/[^\w.-]+/g,'_')}`,ref=firebase.storage().ref(path);await ref.put(f,{contentType:f.type||'application/octet-stream'});m.path=path;m.url=await ref.getDownloadURL();const o=cleanMeta(m);delete o.cached;await firebase.firestore().collection('charts').doc(m.id).set(o)}
  try{await IDB.put('charts',m.id,cleanMeta(m))}catch(e){}out.push(m)}await loadUploads();return out}
async function deleteChart(m,everywhere){try{await IDB.del('files',m.id);await IDB.del('charts',m.id)}catch(e){}IMGC.forEach((v,k)=>{if(k.startsWith(m.id+':')){URL.revokeObjectURL(v.url);IMGC.delete(k)}});PDFC.delete(m.id);
 if(everywhere&&m.src==='cloud'&&CLOUD.user){try{if(m.path)await firebase.storage().ref(m.path).delete()}catch(e){}await firebase.firestore().collection('charts').doc(m.id).delete()}await loadUploads()}
let upFilter='';
RENDER.uploads=async()=>{const v=$('#v-uploads');let est='';try{if(navigator.storage&&navigator.storage.estimate){const e=await navigator.storage.estimate();est=`${fmtBytes(e.usage||0)} used of ${fmtBytes(e.quota||0)} available`}}catch(e){}
 const cfgOK=!!parseFbConfig(S.fb),cl=CLOUD.user,list=UPL.filter(m=>!upFilter||m.icao.includes(upFilter.toUpperCase())).sort((p,q)=>(p.icao+p.cat+(p.code||p.name)).localeCompare(q.icao+q.cat+(q.code||q.name)));
 v.innerHTML=`<div class="cols"><fieldset><legend>Upload charts</legend>
  <div class="form"><div><label>Airport (ICAO)</label><input id="uicao" value="${esc(S.upIcao||S.apt||'')}" autocapitalize="characters" maxlength="4"></div><div><label>Category</label><select id="ucat">${['AUTO',...CATS].map(c=>`<option ${c==='AUTO'?'selected':''} value="${c}">${c==='AUTO'?'Auto-detect':c}</option>`).join('')}</select></div>
  <div><label>Chart name</label><input id="uname" placeholder="From file name"></div><div><label>Chart code</label><input id="ucode" placeholder="e.g. AD01, 10-9"></div><div><label>Effective date</label><input id="ueff" type="date"></div>
  <div><label>Store on</label><select id="udest"><option value="local">This device (offline)</option><option value="cloud" ${cl?'':'disabled'} ${S.dest==='cloud'&&cl?'selected':''}>Cloud + this device</option></select></div></div>
  <label class="drop" id="udrop"><input type="file" id="ufile" multiple accept="application/pdf,.pdf,image/png,image/jpeg,image/webp"><b>Choose PDF or image files</b><span>Several at once is fine — Airservices DAP file names (e.g. BCGAD01…) are recognised automatically.</span></label>
  <div id="umsg"></div><p class="sm dim">Official Australian charts can be downloaded free from Airservices Australia (AIP → DAP) and uploaded here for your own use. After uploading, open a chart and tap ⌖ Georef so your position shows on it.</p></fieldset>
 <fieldset><legend>Cloud backend (Firebase)</legend>
  ${!cfgOK?`<p class="sm">Share your chart library between devices. Paste your Firebase web config (Project settings → Your apps → Config) below, then sign in. Setup steps are in BACKEND.md in the install package.</p>`:''}
  <label>Firebase config</label><textarea id="fbcfg" rows="${cfgOK?3:5}" placeholder="const firebaseConfig = { apiKey: …, projectId: … }">${esc(S.fb)}</textarea>
  <div class="row" style="margin-top:6px"><button id="fbsave">Save config</button><span class="sm ${CLOUD.ready?'ok':'dim'}">${CLOUD.ready?'Connected to '+esc(parseFbConfig(S.fb).projectId):CLOUD.err?esc(CLOUD.err):cfgOK?'Not connected':'Not configured'}</span></div>
  ${CLOUD.ready?(cl?`<div class="row" style="margin-top:8px"><span class="sm">Signed in as <b>${esc(cl.email||'user')}</b></span><button id="fbout">Sign out</button><button id="fbsync">Download all for offline</button></div>`:`<div class="form" style="margin-top:8px"><div><label>Email</label><input id="fbemail" type="email" value="${esc(S.fbEmail||'')}" autocapitalize="none"></div><div><label>Password</label><input id="fbpw" type="password"></div></div><div class="row" style="margin-top:6px"><button id="fbin" class="pri">Sign in</button><button id="fbreg">Create account</button></div>`):''}
  <div id="fbmsg"></div><p class="sm dim">${esc(est)}</p></fieldset></div>
 <fieldset><legend>Chart library · ${UPL.length} chart${UPL.length===1?'':'s'}</legend><div class="row" style="margin-bottom:8px"><input id="ufilter" placeholder="Filter by ICAO" value="${esc(upFilter)}" style="max-width:200px" autocapitalize="characters"><button id="urefresh">Refresh</button></div>
  <div class="jt"><table><thead><tr><th>ICAO</th><th>CAT</th><th>CODE</th><th>NAME</th><th>STORED</th><th class="n">SIZE</th><th></th></tr></thead><tbody>${list.map(m=>`<tr><td><b class="mono">${esc(m.icao)}</b></td><td>${esc(m.cat)}</td><td class="mono">${esc(m.code||'')}</td><td style="white-space:normal">${esc(m.name)}${m.geo?' <i class="b-geo">⌖ GEO</i>':''}${m.eff?`<div class="sm dim">Eff ${esc(m.eff)}</div>`:''}</td><td>${m.src==='cloud'?'<i class="b-ofp">CLOUD</i> ':''}${m.cached?'<i class="b-up">DEVICE</i>':''}</td><td class="n">${fmtBytes(m.size||0)}</td>
  <td class="acts"><button data-a="open" data-id="${m.id}">Open</button><button data-a="edit" data-id="${m.id}">Edit</button><button data-a="del" data-id="${m.id}">Delete</button></td></tr>`).join('')||'<tr><td colspan="7" class="dim" style="padding:14px">No uploaded charts yet.</td></tr>'}</tbody></table></div></fieldset>`;
 const msg=(id,t,ok)=>{$(id).innerHTML=t?`<div class="msg ${ok?'ok':'err'}">${esc(t)}</div>`:''};
 $('#ufile').onchange=async e=>{const files=[...e.target.files];if(!files.length)return;const form={icao:$('#uicao').value,cat:$('#ucat').value,name:$('#uname').value,code:$('#ucode').value,eff:$('#ueff').value,dest:$('#udest').value};S.dest=form.dest;save();
  try{const r=await uploadFiles(files,form,t=>msg('#umsg',t,true));msg('#umsg',`Uploaded ${r.length} chart${r.length>1?'s':''}: ${r.map(m=>m.icao+' '+m.cat+' '+(m.code||m.name)).join(', ')}`,true);setTimeout(()=>RENDER.uploads(),1400);if(r[0]){S.apt=r[0].icao;S.ccat=r[0].cat;save()}}catch(er){msg('#umsg',er.message)}e.target.value=''};
 v.onclick=async e=>{const b=e.target.closest('button');if(!b)return;const id=b.dataset.id,m=id&&UPL.find(x=>x.id===id);
  if(b.dataset.a==='open'&&m){S.ccat=m.cat;openChart(m.icao,'u:'+m.id)}
  if(b.dataset.a==='edit'&&m)dlg('Edit chart',`<div class="form"><div><label>ICAO</label><input id="eicao" value="${esc(m.icao)}" maxlength="4" autocapitalize="characters"></div><div><label>Category</label><select id="ecat">${CATS.map(c=>`<option ${c===m.cat?'selected':''}>${c}</option>`).join('')}</select></div><div><label>Code</label><input id="ecode" value="${esc(m.code||'')}"></div><div><label>Effective</label><input id="eeff" type="date" value="${esc(m.eff||'')}"></div><div style="grid-column:1/-1"><label>Name</label><input id="ename" value="${esc(m.name)}"></div></div>${m.geo?'<label class="sw" style="margin-top:10px"><span>Remove georeference</span><input type="checkbox" id="egeo"><i></i></label>':''}`,
   [['Save',async()=>{Object.assign(m,{icao:$('#eicao').value.toUpperCase(),cat:$('#ecat').value,code:$('#ecode').value,eff:$('#eeff').value,name:$('#ename').value});if($('#egeo')&&$('#egeo').checked)m.geo=null;await saveMeta(m);IMGC.forEach((v2,k)=>{if(k.startsWith(m.id))IMGC.delete(k)});await loadUploads();RENDER.uploads()}],['Cancel']]);
  if(b.dataset.a==='del'&&m)dlg('Delete chart',`<p>Delete <b>${esc(m.icao)} ${esc(m.code||'')} ${esc(m.name)}</b>${m.src==='cloud'?' from this device and the cloud library':''}?</p>`,[['Delete',async()=>{await deleteChart(m,true);if(S.viewer&&S.chart==='u:'+m.id)closeViewer();RENDER.uploads()}],['Cancel']]);
  if(b.id==='urefresh'){await loadUploads();RENDER.uploads()}
  if(b.id==='fbsave'){S.fb=$('#fbcfg').value.trim();save();if(!parseFbConfig(S.fb)){msg('#fbmsg','That does not look like a Firebase web config (needs apiKey and projectId).');return}msg('#fbmsg','Connecting…',true);const ok=await cloudInit();if(!ok&&!CLOUD.err)CLOUD.err='Could not load Firebase (offline, or blocked in this preview — use the installed app).';await loadUploads();RENDER.uploads()}
  if(b.id==='fbin'||b.id==='fbreg'){S.fbEmail=$('#fbemail').value.trim();save();try{const A=firebase.auth();b.id==='fbin'?await A.signInWithEmailAndPassword(S.fbEmail,$('#fbpw').value):await A.createUserWithEmailAndPassword(S.fbEmail,$('#fbpw').value);CLOUD.user=A.currentUser;await loadUploads();RENDER.uploads();status('Signed in to cloud chart library')}catch(er){msg('#fbmsg',er.message)}}
  if(b.id==='fbout'){await firebase.auth().signOut();CLOUD.user=null;await loadUploads();RENDER.uploads()}
  if(b.id==='fbsync'){const todo=UPL.filter(x=>x.src==='cloud'&&!x.cached);let n=0;for(const x of todo){msg('#fbmsg',`Downloading ${++n}/${todo.length}: ${x.icao} ${x.name}`,true);try{await chartBlob(x)}catch(er){msg('#fbmsg',er.message);return}}await loadUploads();RENDER.uploads();status(todo.length?`${todo.length} charts saved for offline use`:'All cloud charts are already on this device')}};
 $('#ufilter').oninput=e=>{upFilter=e.target.value;clearTimeout(RENDER._uf);RENDER._uf=setTimeout(()=>{RENDER.uploads().then(()=>{const f=$('#ufilter');f.focus();f.setSelectionRange(f.value.length,f.value.length)})},350)}};

/* ======================= SETTINGS ======================= */
RENDER.set=()=>{const v=$('#v-set'),sw=navigator.serviceWorker&&navigator.serviceWorker.controller;
 v.innerHTML=`<div class="cols"><fieldset><legend>Position</legend><div class="seg">${[['auto','Auto'],['gps','Device GPS'],['sim','Simulator']].map(([k,l])=>`<button data-s="${k}" class="${S.src===k?'on':''}">${l}</button>`).join('')}</div>
  <p class="sm">GPS: <b>${gpsState==='ok'?'receiving fixes':gpsState==='wait'?'waiting for permission / first fix':esc(gpsMsg||'unavailable')}</b>. Auto uses GPS when available and falls back to the simulator. A Wi-Fi-only iPad positions well on the ground; in flight use a cellular iPad or a Bluetooth GPS receiver.</p>
  <p class="sm dim">Simulator: open a 10-9 airport diagram and tap ✈ Place to park the aircraft, or press ▶ SIM in the flight bar to fly the loaded route.</p></fieldset>
 <fieldset><legend>World database</legend><p class="sm">${WORLD.ap.length?`<b>${WORLD.ap.length.toLocaleString()}</b> airports, <b>${WORLD.nav.length.toLocaleString()}</b> navaids, runways for <b>${Object.keys(WORLD.rw).length.toLocaleString()}</b> airports · updated ${new Date(WORLD.ts).toLocaleDateString()}`:'Only the built-in Australian airports are loaded.'}</p>
  <p class="sm dim">Downloads OurAirports open data (public domain, ~15 MB) and stores a compact copy on this device for offline use: every large and medium airport worldwide plus Australian GA airfields, VOR/NDB navaids and runway positions. Enables search, map symbols and generated airport diagrams anywhere.</p>
  <div class="row"><button id="wdl" class="pri">${WORLD.ap.length?'Update':'Download'} world database</button></div><details class="sm" style="margin-top:8px"><summary>Data source</summary><label>Base URL</label><input id="wurl" value="${esc(S.worldUrl)}"></details><div id="wmsg"></div></fieldset>
 <fieldset><legend>SimBrief</legend><label>Username or Pilot ID</label><input id="ssb" value="${esc(S.sbUser)}" autocapitalize="none" spellcheck="false"><div class="row" style="margin-top:8px"><button id="ssbgo">Fetch latest OFP…</button></div></fieldset>
 <fieldset><legend>Display &amp; offline</legend><label class="sw"><span>Night charts</span><input type="checkbox" id="snight" ${S.night?'checked':''}><i></i></label><p class="sm dim">${sw?'App cached for offline use; map areas you view are cached too.':'Install the hosted version to your Home Screen to use FlightDeck offline.'}</p>
  <div class="row"><button id="sann">Clear annotations</button><button id="sreset">Reset app</button></div></fieldset></div>
 <p class="sm dim">FlightDeck EFB v3 — training use only. Runway and navaid data from published sources and OurAirports; generated diagrams, procedures, performance and loading figures are simulated. Never use for real-world navigation.</p>`;
 v.onclick=async e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.s){S.src=b.dataset.s;save();syncOwn();RENDER.set()}if(b.id==='ssbgo')importDlg('sb');if(b.id==='sann'){S.annots={};save();status('Annotations cleared')}
  if(b.id==='wdl'){S.worldUrl=$('#wurl').value.trim()||S.worldUrl;save();b.disabled=true;const m=t=>{$('#wmsg').innerHTML=`<div class="msg ok">${esc(t)}</div>`};try{const r=await downloadWorld(m);m(`Done: ${r.ap.toLocaleString()} airports, ${r.nav.toLocaleString()} navaids, runways for ${r.rw.toLocaleString()} airports.`);schedOvl();setTimeout(()=>RENDER.set(),1500)}catch(er){$('#wmsg').innerHTML=`<div class="msg err">${esc(er.message)}</div>`}b.disabled=false}
  if(b.id==='sreset')dlg('Reset app',`<p>Remove the flight plan, annotations, checklists, notes and settings from this device? Uploaded charts and the world database are kept.</p>`,[['Reset',()=>{try{localStorage.removeItem('fdefb3')}catch(er){}location.reload()}],['Cancel']])};
 v.onchange=e=>{if(e.target.id==='ssb'){S.sbUser=e.target.value;save()}if(e.target.id==='snight'){S.night=e.target.checked;save();applyNight();if(S.viewer)renderChart()}}};

/* ======================= BOOT ======================= */
(async()=>{applyNight();if(!S.map.follow&&S.map.follow!==0)S.map.follow=1;if(S.map.follow===true)S.map.follow=1;
 try{await IDB.open()}catch(e){IDB.ok=false}await loadWorld();
 if(!S.plan){try{S.plan=quickPlan(S.q)}catch(e){}}else{const P=S.plan;[P.dep,P.arr,P.altn].forEach(x=>x&&ensureAP(x.icao))}
 ensureAP(S.apt);fbarUI();ctlUI();startGPS();syncOwn();initMap();
 if(parseFbConfig(S.fb))await cloudInit();await loadUploads();
 if(S.tab&&PANELS[S.tab])go(S.tab);else closePanel();if(S.viewer)renderChart();layout();
 if('serviceWorker' in navigator&&location.protocol==='https:'&&!/claude\.ai|claudeusercontent/.test(location.hostname)){try{navigator.serviceWorker.register('sw.js').catch(()=>{})}catch(e){}}
 window.__efb={importText,loadPlan,S:()=>S,WORLD,ensureAP,uploadFiles,loadUploads,openChart,downloadWorld,parseLL,geoFn,MAP:()=>MAP};})();
