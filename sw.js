/* FlightDeck EFB service worker: app shell offline, plus runtime cache for map engine, fonts, PDF/Firebase libraries and map tiles you view */
const APP='fd-app-v3',RT='fd-rt-v3',TILES='fd-tiles-v3',MAXT=6000;
const SHELL=['./','./index.html','./core.js','./chartgen.js','./panels.js','./dialogs.js','./ui.js','./manifest.webmanifest','./icon-192.png','./icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(APP).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>![APP,RT,TILES].includes(x)).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
let trimming=false;async function trim(){if(trimming)return;trimming=true;try{const c=await caches.open(TILES),k=await c.keys();for(let i=0;i<k.length-MAXT;i++)await c.delete(k[i])}finally{trimming=false}}
self.addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET')return;const u=new URL(r.url);
 if(u.origin===location.origin){e.respondWith(fetch(r).then(res=>{if(res.ok){const cp=res.clone();caches.open(APP).then(c=>c.put(r,cp))}return res}).catch(()=>caches.match(r,{ignoreSearch:true}).then(m=>m||caches.match('./index.html'))));return}
 const tile=/tiles\.openfreemap\.org|arcgisonline\.com/.test(u.hostname),lib=/cdn\.jsdelivr\.net|unpkg\.com|gstatic\.com\/firebasejs/.test(u.href),data=/ourairports-data/.test(u.href);
 if(tile||lib){e.respondWith(caches.open(tile?TILES:RT).then(async c=>{const m=await c.match(r);if(m&&(lib||!/\/styles\//.test(u.pathname)))return m;try{const res=await fetch(r);if(res.ok||res.type==='opaque'){c.put(r,res.clone());if(tile&&Math.random()<.02)trim()}return res}catch(err){if(m)return m;throw err}}));return}
 if(data)return; /* large CSVs are stored by the app itself */
});
