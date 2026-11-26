/* ======================= UTIL ======================= */
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const R2D=180/Math.PI,D2R=Math.PI/180,NM=1852;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=(n,l=2)=>String(Math.max(0,Math.floor(+n||0))).padStart(l,'0');
const r10=v=>Math.ceil(v/10)*10,r100=v=>Math.ceil(v/100)*100;
const fmtK=v=>v==null||isNaN(v)?'—':Math.round(v).toLocaleString('en-AU');
const hhmm=h=>{if(h==null||isNaN(h)||h<0)return '--:--';const m=Math.round(h*60);return pad(Math.floor(m/60))+':'+pad(m%60)};
const hdg3=h=>{const v=Math.round(((h%360)+360)%360);return String(v===0?360:v).padStart(3,'0')};
const utcHM=ms=>{if(!ms)return '--:--';const d=new Date(ms);return pad(d.getUTCHours())+':'+pad(d.getUTCMinutes())};
const num=v=>v==null||v===''||isNaN(+v)?null:+v;
const arr=x=>x==null?[]:Array.isArray(x)?x:[x];
function gcDist(a,b,c,d){const p1=a*D2R,p2=c*D2R,dp=(c-a)*D2R,dl=(d-b)*D2R;const h=Math.sin(dp/2)**2+Math.cos(p1)*Math.cos(p2)*Math.sin(dl/2)**2;return 2*6371000*Math.asin(Math.min(1,Math.sqrt(h)))/NM}
function brg(a,b,c,d){const p1=a*D2R,p2=c*D2R,dl=(d-b)*D2R;const y=Math.sin(dl)*Math.cos(p2),x=Math.cos(p1)*Math.sin(p2)-Math.sin(p1)*Math.cos(p2)*Math.cos(dl);return (Math.atan2(y,x)*R2D+360)%360}
function dest(lat,lon,b,nm){const d=nm*NM/6371000,t=b*D2R,p1=lat*D2R,l1=lon*D2R;const p2=Math.asin(Math.sin(p1)*Math.cos(d)+Math.cos(p1)*Math.sin(d)*Math.cos(t));const l2=l1+Math.atan2(Math.sin(t)*Math.sin(d)*Math.cos(p1),Math.cos(d)-Math.sin(p1)*Math.sin(p2));return [p2*R2D,l2*R2D]}
const fmtLat=v=>{const a=Math.abs(v),d=Math.floor(a),m=(a-d)*60;return `${pad(d)}°${m.toFixed(1).padStart(4,'0')}'${v<0?'S':'N'}`};
const fmtLon=v=>{const a=Math.abs(v),d=Math.floor(a),m=(a-d)*60;return `${pad(d,3)}°${m.toFixed(1).padStart(4,'0')}'${v<0?'W':'E'}`};
function magVar(lat,lon){let best=null;for(const k in AP){const a=AP[k];if(gcDist(lat,lon,a.arp[0],a.arp[1])<120)return a.vari}if(typeof worldVar==='function'){const v=worldVar(lat,lon);if(v!=null)return v}if(lon<105||lon>165)return 0;return Math.round((-2+(lon-115)*0.33+(-lat-20)*0.12)*10)/10}
const toMag=(t,lat,lon)=>((t-magVar(lat,lon))%360+360)%360;
function parseDur(v){if(v==null||v==='')return null;if(typeof v==='string'&&v.includes(':')){const p=v.split(':').map(Number);return (p[0]||0)*3600+(p[1]||0)*60+(p[2]||0)}return num(v)}
function parseTime(v){if(v==null||v==='')return null;if(/^\d+$/.test(String(v)))return +v*1000;const t=Date.parse(v);return isNaN(t)?null:t}

/* ======================= AIRPORT DATABASE =======================
 Runway ends, lengths, declared distances, frequencies: published sources (verify against current AIP).
 Taxiways/aprons: representative. Point spec: [runway index, metres along from first end, metres right of centreline]. */
const c=(n,r,d,o,dd=0)=>({n,p:[[r,d,0],[r,d+dd,o]],h:1});
const APD={
 YBCG:{icao:'YBCG',iata:'OOL',name:'GOLD COAST',st:'QLD',elev:21,vari:11,arp:[-28.1644,153.5047],
  f:[['ATIS','134.50'],['APP','123.50'],['TWR','118.70'],['SMC','121.80']],
  notes:['Curfew 2300–0600 local — jet operations restricted.','RWY 32 TKOF from TWY F: RWY remaining 1575 m (reduce all distances by 917 m).','RWY 32 TKOF from TWY K: reduce all distances by 150 m.','Main parallel taxiway serves ~2000 m of RWY 14/32; northern parallel taxiway light ACFT only.','Bird hazard. QLD/NSW border crosses RWY 14/32.'],
  rw:[{a:'14',b:'32',pa:[-28.1565,153.5010],pb:[-28.1761,153.5132],w:45,ea:21,eb:13,tora:[2342,2492],lda:[2342,2042]},
      {a:'17',b:'35',pa:[-28.1644,153.5070],pb:[-28.1696,153.5060],w:18,ea:17,eb:13,tora:[582,582],lda:[582,582],minor:1}],
  tw:[{n:'A',p:[[0,470,190],[0,2342,190]]},{n:'G',p:[[0,40,120],[0,470,120],[0,470,190]]},c('G',0,40,120),
      c('B',0,470,190),c('C',0,900,190,-60),c('D',0,1250,190),c('F',0,1575,190),c('J',0,2000,190,-90),c('K',0,2342,190)],
  ap:[{n:'Main',p:[[0,660,230],[0,1500,230],[0,1500,430],[0,660,430]]},{n:'GA',p:[[0,150,150],[0,440,150],[0,440,300],[0,150,300]]}],
  bl:[{n:'TERMINAL',p:[[0,720,455],[0,1460,455],[0,1460,540],[0,720,540]]},{n:'',p:[[0,180,320],[0,420,320],[0,420,370],[0,180,370]]}],
  sd:Array.from({length:10},(_,i)=>({n:String(i+1),s:[0,740+i*80,405]})),tower:[0,1640,480],vor:[0,1900,-260],sock:[[0,300,-90],[0,2250,-90]]},
 YBBN:{icao:'YBBN',iata:'BNE',name:'BRISBANE',st:'QLD',elev:13,vari:11,arp:[-27.3842,153.1175],
  f:[['ATIS','113.20'],['APP','125.60'],['TWR','120.50'],['SMC','121.70']],
  notes:['Parallel runway operations — refer AIP.','RWY 01R displaced threshold 60 m.','RWY 01L/19R width 60 m.','RWY 19L HIAL CAT II; RTZL.'],
  rw:[{a:'01R',b:'19L',pa:[-27.40283,153.11817],pb:[-27.37467,153.13433],w:45,ea:12,eb:11,tora:[3500,3560],lda:[3500,3560]},
      {a:'01L',b:'19R',pa:[-27.383,153.10683],pb:[-27.3565,153.122],w:60,ea:13,eb:13,tora:[3300,3300],lda:[3300,3300]}],
  tw:[{n:'A',p:[[0,0,-190],[0,3560,-190]]},{n:'Z',p:[[1,0,190],[1,3300,190]]},c('A1',0,50,-190),c('A3',0,900,-190,-80),c('A5',0,1700,-190),c('A7',0,2500,-190,80),c('A9',0,3500,-190),
      c('Z1',1,50,190),c('Z3',1,1100,190),c('Z5',1,2200,190,-80),c('Z7',1,3250,190),{n:'Y',p:[[0,1720,-190],[0,1720,-1770]]},{n:'W',p:[[0,2860,-190],[0,2860,-1770]]}],
  ap:[{n:'International',p:[[0,1050,-330],[0,1600,-330],[0,1600,-800],[0,1050,-800]]},{n:'Domestic',p:[[0,2050,-330],[0,2800,-330],[0,2800,-800],[0,2050,-800]]}],
  bl:[{n:'INTL',p:[[0,1100,-830],[0,1550,-830],[0,1550,-960],[0,1100,-960]]},{n:'DOM',p:[[0,2120,-830],[0,2740,-830],[0,2740,-960],[0,2120,-960]]}],
  sd:[...Array.from({length:7},(_,i)=>({n:String(75+i),s:[0,1090+i*75,-780]})),...Array.from({length:9},(_,i)=>({n:String(20+i),s:[0,2090+i*80,-780]}))],tower:[0,1880,-1000],vor:[0,600,250],sock:[[0,300,110],[0,3300,110]]},
 YSSY:{icao:'YSSY',iata:'SYD',name:'SYDNEY',st:'NSW',elev:21,vari:13,arp:[-33.9461,151.1772],
  f:[['ATIS','112.10'],['APP','124.40'],['TWR','120.50'],['SMC','121.70']],
  notes:['Curfew 2300–0600 local.','RWY 16R DTHR 85 m; RWY 16L DTHR 231 m; RWY 25 DTHR 99 m.','LAHSO and noise-sharing modes — refer AIP.'],
  rw:[{a:'16R',b:'34L',pa:[-33.93017,151.17183],pb:[-33.96433,151.18067],w:45,ea:7,eb:14,tora:[3962,3962],lda:[3877,3962]},
      {a:'07',b:'25',pa:[-33.94367,151.16367],pb:[-33.93783,151.18883],w:45,ea:16,eb:20,tora:[2530,2530],lda:[2530,2431]},
      {a:'16L',b:'34R',pa:[-33.95167,151.18883],pb:[-33.97083,151.19383],w:45,ea:16,eb:13,tora:[2438,2438],lda:[2207,2400]}],
  tw:[{n:'A',p:[[0,0,185],[0,3880,185]]},{n:'B',p:[[0,0,-185],[0,3880,-185]]},{n:'C',p:[[1,1450,-180],[1,2560,-180]]},{n:'D',p:[[2,0,185],[2,2170,185]]},
      c('A1',0,60,185),c('A2',0,650,185),c('A4',0,1650,185,80),c('A6',0,2500,185),c('A8',0,3300,185,-80),c('A9',0,3820,185),c('B1',0,60,-185),c('B2',0,600,-185),c('B4',0,1650,-185),c('B6',0,2550,-185,-80),c('B9',0,3820,-185),
      c('C1',1,1500,-180),c('C2',1,2050,-180,-70),c('C3',1,2470,-180),c('D1',2,50,185),c('D2',2,1050,185),c('D3',2,2120,185),{n:'L',p:[[0,3020,-185],[0,3020,-845]]},{n:'M',p:[[0,3700,-185],[0,3700,-845]]}],
  ap:[{n:'T1 International',p:[[0,150,260],[0,980,260],[0,980,650],[0,150,650]]},{n:'Domestic',p:[[0,150,-260],[0,960,-260],[0,960,-650],[0,150,-650]]}],
  bl:[{n:'T1',p:[[0,280,680],[0,900,680],[0,900,770],[0,280,770]]},{n:'T2/T3',p:[[0,240,-680],[0,860,-680],[0,860,-770],[0,240,-770]]}],
  sd:[...Array.from({length:11},(_,i)=>({n:String(50+i),s:[0,200+i*72,620]})),...Array.from({length:11},(_,i)=>({n:String(30+i),s:[0,200+i*70,-620]}))],tower:[0,2300,-420],vor:[0,1950,330],sock:[[0,250,90],[0,3600,90]]},
 YMML:{icao:'YMML',iata:'MEL',name:'MELBOURNE',st:'VIC',elev:434,vari:12,arp:[-37.6707,144.8379],
  f:[['ATIS','118.00'],['ACD','127.20'],['TWR','120.50'],['SMC','121.70']],
  notes:['RUNWAY INCURSION HOTSPOT: RWY 16/34 and TWY E.','Stopbars and RGL at all RWY/TWY intersections.','LAHSO: LDA RWY 34 = 2613 m.','RWY 16 HIAL CAT II/III; RTZL extends 900 m from threshold.'],
  rw:[{a:'16',b:'34',pa:[-37.65317,144.83483],pb:[-37.68583,144.841],w:60,ea:432,eb:330,tora:[3657,3657],lda:[3657,3657]},
      {a:'09',b:'27',pa:[-37.66083,144.82233],pb:[-37.66233,144.84817],w:45,ea:395,eb:407,tora:[2286,2286],lda:[2286,2286]}],
  tw:[{n:'A',p:[[0,0,-200],[0,3657,-200]]},{n:'J',p:[[1,1380,180],[1,2286,180]]},c('D',0,300,-200),c('E',0,1500,-200),c('F',0,2150,-200,90),c('G',0,2850,-200),c('H',0,3600,-200),c('J1',1,1450,180),c('J2',1,2230,180)],
  ap:[{n:'Terminal',p:[[0,1320,-260],[0,2300,-260],[0,2300,-760],[0,1320,-760]]}],bl:[{n:'T1–T4',p:[[0,1360,-790],[0,2260,-790],[0,2260,-900],[0,1360,-900]]}],
  sd:Array.from({length:13},(_,i)=>({n:String(i+1),s:[0,1360+i*72,-730]})),tower:[0,1250,-1000],vor:[0,2500,320],sock:[[0,300,110],[0,3350,110]]},
 YBCS:{icao:'YBCS',iata:'CNS',name:'CAIRNS',st:'QLD',elev:10,vari:7,arp:[-16.8789,145.7495],f:[['ATIS','113.00'],['TWR','124.90'],['SMC','121.70']],
  notes:['RWY 33 TKOF from TWY B5: RWY remaining 2584 m (reduce all distances by 612 m).','RWY 12/30 (925 m) closed.','Preferred RWY 15 for landing, 33 for takeoff (noise).','Low-level turbulence and windshear on short final with SE–W winds.'],
  rw:[{a:'15',b:'33',pa:[-16.8658,145.7440],pb:[-16.8923,145.7560],w:45,ea:9,eb:7,tora:[3156,3156],lda:[3156,3156]}],auto:{ri:0,side:1,p:'B'}},
 YPPH:{icao:'YPPH',iata:'PER',name:'PERTH',st:'WA',elev:67,vari:-2,arp:[-31.9403,115.9669],f:[['ACD','118.55'],['TWR','127.40']],
  notes:['Stop bars and RGL at all RWY/TWY intersections.','All RWY ends ungrooved first 160 m.','New parallel runway (east) under construction.'],
  rw:[{a:'03',b:'21',pa:[-31.9587,115.96],pb:[-31.9286,115.968],w:45,ea:67,eb:43,tora:[3444,3444],lda:[3444,3444]},{a:'06',b:'24',pa:[-31.941,115.9592],pb:[-31.9308,115.9788],w:45,ea:58,eb:58,tora:[2163,2163],lda:[2163,2163]}],auto:{ri:0,side:1,p:'J'}},
 YPAD:{icao:'YPAD',iata:'ADL',name:'ADELAIDE',st:'SA',elev:20,vari:8,arp:[-34.9475,138.5334],f:[['ATIS','116.40'],['TWR','120.50'],['SMC','121.70']],
  notes:['Curfew (Adelaide Airport Curfew Act 2000) — refer AIP.','RWY 05 DTHR 150 m.','Preferred: arrive 05/23, depart 23 (over water).'],
  rw:[{a:'05',b:'23',pa:[-34.9585,138.517],pb:[-34.9406,138.543],w:45,ea:14,eb:20,tora:[3100,3100],lda:[2950,3100]},{a:'12',b:'30',pa:[-34.9412,138.522],pb:[-34.9494,138.537],w:45,ea:14,eb:14,tora:[1652,1652],lda:[1652,1652]}],auto:{ri:0,side:-1,p:'L'}},
 YSCB:{icao:'YSCB',iata:'CBR',name:'CANBERRA',st:'ACT',elev:1886,vari:12,arp:[-35.3069,149.1950],f:[['ATIS','127.45'],['SMC/ACD','121.70']],
  notes:['RWY 35 TKOF from TWY N: reduce all distances by 600 m.','RWY 12 DTHR 363 m.','Security controlled airport.'],
  rw:[{a:'17',b:'35',pa:[-35.2907,149.1945],pb:[-35.3202,149.1944],w:45,ea:1874,eb:1869,tora:[3283,3283],lda:[3283,2683]},{a:'12',b:'30',pa:[-35.3007,149.185],pb:[-35.3104,149.199],w:30,ea:1849,eb:1886,tora:[1679,1679],lda:[1316,1679]}],auto:{ri:0,side:1,p:'C'}}
};
const MAPAP=[['YBCG',-28.1644,153.5047],['YBBN',-27.3842,153.1175],['YSSY',-33.9461,151.1772],['YMML',-37.6707,144.8379],['YSCB',-35.3069,149.195],['YBSU',-26.6033,153.0911],['YBNA',-28.8339,153.5622],['YCFS',-30.3206,153.1164],['YBCS',-16.8789,145.7495],['YBTL',-19.2525,146.765],['YBHM',-20.3581,148.952],['YBRK',-23.3819,150.4753],['YBMK',-21.1717,149.1797],['YPAD',-34.9475,138.5334],['YPPH',-31.9403,115.9669],['YMHB',-42.8361,147.5103],['YMLT',-41.5453,147.2142],['YBAS',-23.8067,133.9022],['YPDN',-12.4147,130.8769],['YSNW',-34.9489,150.5369],['YWLM',-32.795,151.834],['YBTR',-24.4939,150.5714],['YBWW',-27.5583,151.7933],['YSDU',-32.2167,148.5747],['YSWG',-35.1653,147.4664],['YMAY',-36.0678,146.958],['YSPT',-37.4033,140.1428],['YAYE',-25.1861,130.9758],['YPKA',-20.7122,116.7733],['YBRM',-17.9447,122.2317],['YPLM',-22.2356,114.0889],['YMAV',-38.0394,144.4694],['NZAA',-37.0081,174.7917],['NZCH',-43.4894,172.5322],['NZWN',-41.3272,174.8053],['NZQN',-45.0211,168.7392],['NFFN',-17.7554,177.4431],['YSNF',-29.0417,167.9386],['AYPY',-9.4434,147.22],['WADD',-8.7482,115.1672]];
const COAST=[[113.4,-22],[114.2,-26.3],[115,-29.5],[115.7,-31.8],[115,-34.3],[117.9,-35.1],[121.9,-33.9],[124,-33],[126,-32.3],[129,-31.7],[131.2,-31.5],[134.2,-32.6],[135.6,-34.9],[136.8,-33.6],[137.8,-32.6],[137.9,-34.4],[137.4,-35.6],[138.5,-34.8],[138.1,-35.6],[139.5,-35.9],[140.6,-38],[141.6,-38.4],[143.5,-38.8],[144.6,-38.2],[144.9,-37.9],[145.2,-38.4],[146.3,-39.1],[147.9,-37.9],[149.9,-37.5],[150.1,-36.3],[150.2,-35.8],[150.9,-34.4],[151.2,-33.9],[151.4,-33.5],[152.5,-32.4],[153,-31.4],[153.1,-30.3],[153.6,-28.6],[153.55,-28.2],[153.4,-27.9],[153.2,-27.2],[153.1,-25.8],[152.8,-25.3],[151.3,-23.8],[150.7,-22.4],[149.3,-21],[148.7,-20.3],[146.8,-19.2],[146,-17],[145.4,-15],[144.5,-14.3],[143.5,-14],[142.5,-10.7],[141.6,-13.5],[141.5,-16.5],[140.8,-17.5],[139.3,-17.4],[137,-15.9],[135.4,-14.8],[136.8,-12.2],[133,-11.4],[131,-12.2],[129.5,-14.9],[128,-15.3],[126.5,-14],[124.2,-16.3],[122.2,-18],[121,-19.6],[118.8,-20.3],[116.7,-20.6],[114.6,-21.8],[113.4,-22]];
const TAS=[[144.6,-40.7],[146.6,-41.1],[148.3,-40.9],[148.3,-42.2],[147.9,-43.2],[147,-43.6],[145.9,-43.5],[145.2,-42.2],[144.6,-40.7]];
const NZN=[[172.7,-34.4],[174.3,-35.3],[174.8,-36.8],[175.9,-37.4],[178.5,-37.7],[177.9,-39.1],[176.9,-39.6],[175.3,-41.6],[174.6,-41.3],[174.7,-39.9],[173.8,-39.2],[174.6,-38.1],[174.6,-36.6],[172.7,-34.4]];
const NZS=[[172.7,-40.5],[174.3,-41.7],[173.3,-43],[172.7,-43.8],[171.2,-44.5],[170.6,-45.9],[169.3,-46.6],[166.5,-46],[167.9,-44.4],[170.5,-42.9],[172.1,-41.1],[172.7,-40.5]];
/* build */
const AP={};
function autoLayout(a){const {ri,side:s,p}=a.auto,r=a.R[ri],L=r.L,n=6,tw=[{n:p,p:[[ri,40,s*190],[ri,L-40,s*190]]}];
 for(let i=0;i<n;i++){const d=40+(L-80)*i/(n-1);tw.push(c(p+(i+1),ri,d,s*190,i&&i<n-1?(i%2?-70:70)*Math.sign(s):0))}
 a.tw=tw;a.ap=[{n:'Main',p:[[ri,L*.34,s*235],[ri,L*.64,s*235],[ri,L*.64,s*560],[ri,L*.34,s*560]]}];a.bl=[{n:'TERMINAL',p:[[ri,L*.36,s*585],[ri,L*.62,s*585],[ri,L*.62,s*680],[ri,L*.36,s*680]]}];
 a.sd=Array.from({length:10},(_,i)=>({n:String(i+1),s:[ri,L*.36+i*(L*.26/9),s*520]}));a.tower=[ri,L*.7,s*640];a.sock=[[ri,280,-s*100],[ri,L-280,-s*100]];a.autoNote=1}
function buildAP(a){const k=a.icao;a.k=Math.cos(a.arp[0]*D2R);
 a.pj=(lat,lon)=>[(lon-a.arp[1])*111320*a.k,-(lat-a.arp[0])*110574];a.up=(x,y)=>[a.arp[0]-y/110574,a.arp[1]+x/(111320*a.k)];
 a.R=a.rw.map((r,ri)=>{const A=a.pj(...r.pa),B=a.pj(...r.pb),L=Math.hypot(B[0]-A[0],B[1]-A[1]),u=[(B[0]-A[0])/L,(B[1]-A[1])/L],n=[-u[1],u[0]],ht=(Math.atan2(u[0],-u[1])*R2D+360)%360;
  return Object.assign({},r,{ri,A,B,L,u,n,ht,ends:[{id:r.a,ri,thr:A,opp:B,dir:u,ht,elev:r.ea,tora:r.tora[0],lda:r.lda[0]},{id:r.b,ri,thr:B,opp:A,dir:[-u[0],-u[1]],ht:(ht+180)%360,elev:r.eb,tora:r.tora[1],lda:r.lda[1]}]})});
 a.P=s=>{if(s.length===2)return a.pj(s[0],s[1]);const r=a.R[s[0]];return [r.A[0]+r.u[0]*s[1]+r.n[0]*s[2],r.A[1]+r.u[1]*s[1]+r.n[1]*s[2]]};
 if(a.auto)autoLayout(a);
 a.ends=a.R.flatMap(r=>r.ends);a.mag=t=>((t-a.vari)%360+360)%360;
 a.tw.forEach(t=>{t.xy=t.p.map(a.P);t.len=t.xy.slice(1).reduce((s,p,i)=>s+Math.hypot(p[0]-t.xy[i][0],p[1]-t.xy[i][1]),0);
  if(t.h){const [p0,p1]=t.p,o1=p1[2],tt=90/Math.abs(o1),H=a.P([p0[0],p0[1]+(p1[1]-p0[1])*tt,Math.sign(o1)*90]);const dx=t.xy[1][0]-t.xy[0][0],dy=t.xy[1][1]-t.xy[0][1],l=Math.hypot(dx,dy);t.hold={x:H[0],y:H[1],px:-dy/l,py:dx/l,rw:a.R[p0[0]]}}});
 AP[k]=a;return a}
for(const k in APD)buildAP(APD[k]);

/* ======================= STATE ======================= */
const DEF=()=>({tab:'map',night:false,src:'auto',sbUser:'',plan:null,act:1,ata:{},fact:{},ooi:{},apt:'YBCG',chart:'apt',ccat:'TAXI',clips:[],annots:{},taxi:{},rot:0,
 wb:{dow:42600,dowi:50,pa:54,pb:58,pc:60,std:87,h1:900,h3:1100,h4:800,h5:200},
 perf:{ap:'YBCG',end:'14',oat:24,qnh:1014,wd:140,ws:12,wet:false,conf:'1',ab:'MED',lconf:'FULL',src:'ofp'},
 metar:'YBCG 261330Z 14012KT 9999 FEW025 SCT040 24/18 Q1014\nYSSY 261330Z 17015G25KT 9999 -SHRA BKN018 21/17 Q1011',
 chk:{},notes:{atis:'',clr:'',rte:'',alt:'',freq:'',sq:'',misc:''},scratch:[],
 map:{z:8,c:null,follow:1,mult:10,b:0},ov:{apt:1,nav:1,route:1,rings:1,trail:1,lbl:1,prof:0},base:'dark',panel:'',vw:0.5,viewer:false,fb:'',fbEmail:'',dest:'local',worldUrl:'https://davidmegginson.github.io/ourairports-data/',q:{dep:'YBCG',arr:'YSSY',altn:'YBBN',fl:350,fno:'TRN401',reg:'VH-XTR',type:'A320'}});
let S;try{S=Object.assign(DEF(),JSON.parse(localStorage.getItem('fdefb3')||'{}'))}catch(e){S=DEF()}
let saveT;const save=()=>{clearTimeout(saveT);saveT=setTimeout(()=>{try{localStorage.setItem('fdefb3',JSON.stringify(S))}catch(e){status('Storage full — annotations or OFP not saved')}},300)};
const status=t=>{window.uiStatus&&uiStatus(t)};

/* ======================= FLIGHT PLAN (SimBrief / quick) ======================= */
const AP_LL=k=>{if(!k)return null;if(AP[k])return AP[k].arp;const m=MAPAP.find(x=>x[0]===k);if(m)return [m[1],m[2]];const w=typeof worldAp==='function'&&worldAp(k);if(w)return [w[2],w[3]];const P=S.plan;if(P)for(const x of [P.dep,P.arr,P.altn])if(x&&x.icao===k)return [x.lat,x.lon];return null};
function apObj(k,extra={}){const ll=AP_LL(k)||[0,0],a=AP[k];return Object.assign({icao:k,name:a?a.name:k,lat:ll[0],lon:ll[1],elev:a?a.elev:0,rwy:'',metar:'',taf:''},extra)}
function quickPlan(q){const A=AP_LL(q.dep),B=AP_LL(q.arr);if(!A||!B)throw new Error('Unknown airport');
 const D=gcDist(A[0],A[1],B[0],B[1]),crz=q.fl*100,toc=Math.min(D*0.42,crz/35000*125),tod=Math.min(D*0.45,crz/1000*3.1),c0=brg(A[0],A[1],B[0],B[1]);
 const pts=[{id:q.dep,d:0,alt:AP[q.dep]?AP[q.dep].elev:0,stage:'CLB',type:'apt'},{id:'TOC',d:toc,alt:crz,stage:'CLB',type:'toc'}];
 const n=Math.max(0,Math.floor((D-toc-tod)/110));for(let i=1;i<=n;i++)pts.push({id:'WP'+pad(i),d:toc+(D-toc-tod)*i/(n+1),alt:crz,stage:'CRZ',type:'ltlg'});
 pts.push({id:'TOD',d:D-tod,alt:crz,stage:'CRZ',type:'tod'},{id:q.arr,d:D,alt:AP[q.arr]?AP[q.arr].elev:0,stage:'DSC',type:'apt'});
 let t=0,prev=pts[0];const tripF=Math.round((toc/330*3300+(D-toc-tod)/450*2350+tod/310*900+250)/10)*10,block=200+tripF+Math.max(300,Math.round(tripF*.005)*10)+1500+1100;
 const fixes=pts.map((p,i)=>{const ll=dest(A[0],A[1],c0,p.d),leg=p.d-prev.d,gs=p.stage==='CLB'?330:p.stage==='DSC'?310:450;const et=i?leg/gs*3600:0;t+=et;prev=p;
  return {id:p.id,name:p.id,type:p.type,lat:ll[0],lon:ll[1],awy:i?'DCT':'',alt:p.alt,trkM:i?toMag(brg(...dest(A[0],A[1],c0,p.d-leg),ll[0],ll[1]),ll[0],ll[1]):null,dist:leg,eteLeg:et,eteTot:t,fuelRem:null,wind:'',oat:null,stage:p.stage,ss:false}});
 fixes.forEach(f=>{f.fuelRem=Math.round(block-200-tripF*(f.eteTot/t))});
 const zfw=wbCalc().zfw;return {src:'quick',fno:q.fno,callsign:q.fno,reg:q.reg,type:q.type,dep:apObj(q.dep),arr:apObj(q.arr),altn:apObj(q.altn),route:'DCT',atcRoute:'DCT',fl:q.fl,ci:'',dist:D,fixes,
  fuel:{taxi:200,trip:tripF,cont:Math.max(300,Math.round(tripF*.005)*10),altn:1500,fr:1100,extra:0,block,tof:block-200,ldg:block-200-tripF},w:{zfw,tow:zfw+block-200,lw:zfw+block-200-tripF,mzfw:61000,mtow:77000,mlw:64500,pax:null,payload:null},
  times:{out:null,ete:t},units:'kgs',sid:'',star:'',text:'',loaded:Date.now()}}
function xml2obj(n){const kids=[...n.children];if(!kids.length)return n.textContent;const o={};for(const k of kids){const v=xml2obj(k);if(k.tagName in o){if(!Array.isArray(o[k.tagName]))o[k.tagName]=[o[k.tagName]];o[k.tagName].push(v)}else o[k.tagName]=v}return o}
function normOFP(o){if(o&&o.OFP)o=o.OFP;if(!o||!o.origin||!o.destination)throw new Error('This does not look like a SimBrief OFP (missing origin/destination).');
 if(o.fetch&&o.fetch.status&&!/success/i.test(o.fetch.status))throw new Error('SimBrief: '+o.fetch.status);
 const g=o.general||{},ap=x=>x&&({icao:x.icao_code,iata:x.iata_code,name:x.name||x.icao_code,lat:num(x.pos_lat),lon:num(x.pos_long),elev:num(x.elevation)||0,rwy:x.plan_rwy||'',metar:x.metar||'',taf:x.taf||''});
 const W=o.weather||{},dep=ap(o.origin),arv=ap(o.destination),alt=ap(arr(o.alternate)[0]);
 if(!dep.metar&&W.orig_metar)dep.metar=W.orig_metar;if(!arv.metar&&W.dest_metar)arv.metar=W.dest_metar;if(alt&&!alt.metar&&W.altn_metar)alt.metar=arr(W.altn_metar)[0];
 if(!dep.taf&&W.orig_taf)dep.taf=W.orig_taf;if(!arv.taf&&W.dest_taf)arv.taf=W.dest_taf;
 const fx=arr(o.navlog&&o.navlog.fix).map(f=>({id:f.ident,name:f.name||f.ident,type:f.type,lat:num(f.pos_lat),lon:num(f.pos_long),awy:f.via_airway||'',alt:num(f.altitude_feet),trkM:num(f.track_mag),dist:num(f.distance),eteLeg:parseDur(f.time_leg),eteTot:parseDur(f.time_total),fuelRem:num(f.fuel_plan_onboard),wind:f.wind_dir!=null&&f.wind_spd!=null&&f.wind_dir!==''?`${String(f.wind_dir).padStart(3,'0')}/${String(f.wind_spd).padStart(2,'0')}`:'',oat:num(f.oat),stage:f.stage||'',ss:f.is_sid_star==='1'||f.is_sid_star===1||f.is_sid_star===true,freq:f.frequency||''})).filter(f=>f.lat!=null&&f.lon!=null);
 if(!fx.length)throw new Error('OFP has no navlog fixes.');
 const F=o.fuel||{},Wt=o.weights||{},T=o.times||{};
 const fixes=[{id:dep.icao,name:dep.name,type:'apt',lat:dep.lat,lon:dep.lon,awy:'',alt:dep.elev,trkM:null,dist:0,eteLeg:0,eteTot:0,fuelRem:num(F.plan_takeoff),wind:'',oat:null,stage:'CLB',ss:false},...fx];
 const sidF=fx.find(f=>f.ss),starF=[...fx].reverse().find(f=>f.ss&&f.stage!=='CLB');
 let text='';const html=o.text&&o.text.plan_html;if(html){try{const d=new DOMParser().parseFromString(String(html).replace(/<br\s*\/?>/gi,'\n'),'text/html');text=d.body.textContent||''}catch(e){}}
 return {src:'simbrief',fno:(g.icao_airline||'')+(g.flight_number||''),callsign:(o.atc&&o.atc.callsign)||'',reg:(o.aircraft&&o.aircraft.reg)||'',type:(o.aircraft&&(o.aircraft.icaocode||o.aircraft.icao_code))||'',acname:(o.aircraft&&o.aircraft.name)||'',
  dep,arr:arv,altn:alt,route:g.route||'',atcRoute:(o.atc&&o.atc.route)||g.route||'',fpl:(o.atc&&o.atc.flightplan_text)||'',fl:Math.round((num(g.initial_altitude)||35000)/100),ci:g.costindex||'',dist:num(g.route_distance)||num(g.air_distance)||fixes.reduce((s,f)=>s+(f.dist||0),0),fixes,
  fuel:{taxi:num(F.taxi),trip:num(F.enroute_burn),cont:num(F.contingency),altn:num(F.alternate_burn),fr:num(F.reserve),extra:num(F.extra),block:num(F.plan_ramp),tof:num(F.plan_takeoff),ldg:num(F.plan_landing),minto:num(F.min_takeoff)},
  w:{zfw:num(Wt.est_zfw),tow:num(Wt.est_tow),lw:num(Wt.est_ldw),mzfw:num(Wt.max_zfw),mtow:num(Wt.max_tow),mlw:num(Wt.max_ldw),pax:num(Wt.pax_count),payload:num(Wt.payload),oew:num(Wt.oew)},
  times:{out:parseTime(T.sched_out),off:parseTime(T.sched_off),on:parseTime(T.sched_on),in:parseTime(T.sched_in),ete:parseDur(T.est_time_enroute)},
  units:(o.params&&o.params.units)||'kgs',sid:sidF?sidF.awy:'',star:starF?starF.awy:'',text,loaded:Date.now(),ofpId:(o.params&&o.params.request_id)||''}}
function importText(t){t=String(t).trim();if(!t)throw new Error('Nothing to import.');let o;
 if(t[0]==='{')o=JSON.parse(t);else if(t[0]==='<'){const d=new DOMParser().parseFromString(t,'application/xml');if(d.querySelector('parsererror'))throw new Error('XML could not be read.');o=xml2obj(d.documentElement);if(d.documentElement.tagName==='OFP')o={OFP:o}}else throw new Error('Expected SimBrief JSON or XML.');
 return normOFP(o)}
function loadPlan(P){S.plan=P;S.act=1;S.ata={};S.fact={};SIM.fly=false;TRAIL.length=0;
 if(AP[P.dep.icao]){S.apt=P.dep.icao}S.perf.ap=AP[P.arr.icao]?P.arr.icao:S.perf.ap;
 const mets=[P.dep.metar,P.arr.metar,P.altn&&P.altn.metar].filter(Boolean);if(mets.length)S.metar=mets.join('\n');
 save();refreshAll();status(`Loaded ${P.src==='simbrief'?'SimBrief OFP':'quick plan'} ${P.dep.icao} → ${P.arr.icao} · ${P.fixes.length} fixes`)}
async function fetchSimbrief(u){u=u.trim();if(!u)throw new Error('Enter your SimBrief username or Pilot ID.');
 const url='https://www.simbrief.com/api/xml.fetcher.php?'+(/^\d{1,7}$/.test(u)?'userid=':'username=')+encodeURIComponent(u)+'&json=v2';
 let r;try{r=await fetch(url,{cache:'no-store'})}catch(e){throw new Error('Could not reach SimBrief from this page (blocked or offline).\nUse “Open OFP file” or paste the OFP instead — or run the installed version of the app.')}
 const t=await r.text();if(!r.ok&&!t.trim().startsWith('{'))throw new Error('SimBrief returned HTTP '+r.status);return importText(t)}
const PLAN=()=>S.plan;

/* ======================= OWNSHIP / GPS / SIM / NAV ======================= */
const OWN={lat:null,lon:null,trk:0,gs:0,alt:0,acc:null,src:'none',t:0,sim:null};
let gpsState='wait',gpsMsg='';const TRAIL=[];
(()=>{const a=AP.YBCG,p=a.up(...a.P([0,1060,385]));OWN.sim={lat:p[0],lon:p[1],trk:60,gs:0,alt:21}})();
const useSim=()=>S.src==='sim'||(S.src==='auto'&&gpsState!=='ok');
function syncOwn(){if(useSim())Object.assign(OWN,{lat:OWN.sim.lat,lon:OWN.sim.lon,trk:OWN.sim.trk,gs:OWN.sim.gs,alt:OWN.sim.alt,acc:null,src:'sim',t:Date.now()});onOwn()}
let lastFix=null;
function startGPS(){if(!('geolocation' in navigator)){gpsState='none';gpsMsg='No geolocation in this browser';return syncOwn()}
 try{navigator.geolocation.watchPosition(p=>{const c=p.coords;gpsState='ok';let trk=c.heading;
  if((trk==null||isNaN(trk))&&lastFix&&gcDist(lastFix.lat,lastFix.lon,c.latitude,c.longitude)*NM>3)trk=brg(lastFix.lat,lastFix.lon,c.latitude,c.longitude);lastFix={lat:c.latitude,lon:c.longitude};
  if(!useSim())Object.assign(OWN,{lat:c.latitude,lon:c.longitude,trk:trk==null||isNaN(trk)?OWN.trk:trk,gs:c.speed!=null&&!isNaN(c.speed)?c.speed*1.94384:0,alt:c.altitude!=null?c.altitude*3.28084:OWN.alt,acc:c.accuracy,src:'gps',t:Date.now()});syncOwn()},
  e=>{gpsState='err';gpsMsg=e.message||'Location refused';syncOwn()},{enableHighAccuracy:true,maximumAge:1000,timeout:20000})}catch(e){gpsState='err';gpsMsg='Location blocked by this page';syncOwn()}}
const SIM={fly:false,last:0,leg:1};
function simTick(){const now=performance.now(),dt=Math.min(2,(now-SIM.last)/1000)*S.map.mult;SIM.last=now;if(!SIM.fly)return;const P=PLAN();if(!P){SIM.fly=false;return}
 const s=OWN.sim,fx=P.fixes;let tgt=S.dto||fx[Math.min(S.act,fx.length-1)];const last=fx[fx.length-1];
 const togo=gcDist(s.lat,s.lon,last.lat,last.lon);if(togo<0.5){SIM.fly=false;s.gs=0;s.alt=P.arr.elev||0;status('Sim: arrived '+P.arr.icao);syncOwn();return}
 let ta=tgt.alt!=null?tgt.alt:P.fl*100;if(tgt===last||togo<30)ta=Math.min(ta,(P.arr.elev||0)+togo*318);
 const vs=(ta>s.alt?2200:1800)/60*dt;s.alt+=Math.max(-vs,Math.min(vs,ta-s.alt));s.gs=s.alt<10000?Math.min(280,140+s.alt/50):Math.min(470,280+s.alt/150);
 const want=brg(s.lat,s.lon,tgt.lat,tgt.lon);let d=((want-s.trk+540)%360)-180;s.trk=(s.trk+Math.max(-3*dt,Math.min(3*dt,d))+360)%360;
 const p=dest(s.lat,s.lon,s.trk,s.gs*dt/3600);s.lat=p[0];s.lon=p[1];syncOwn()}
setInterval(simTick,400);
function navUpdate(){const P=PLAN();if(!P||OWN.lat==null)return;const fx=P.fixes;
 if(S.dto&&gcDist(OWN.lat,OWN.lon,S.dto.lat,S.dto.lon)<1.2){status('Direct-to '+S.dto.id+' reached');S.dto=null}
 let moved=false;while(S.act<fx.length-1){const a=fx[S.act-1],b=fx[S.act],d=gcDist(OWN.lat,OWN.lon,b.lat,b.lon),leg=gcDist(a.lat,a.lon,b.lat,b.lon),fromA=gcDist(a.lat,a.lon,OWN.lat,OWN.lon);
  if(d<Math.max(1.2,OWN.gs/60*0.4)||(fromA>leg&&d<leg*0.6&&OWN.gs>40)){S.ata[S.act]=Date.now();S.act++;moved=true}else break}
 if(moved){save();if(S.tab==='navlog')RENDER.navlog()}}
let lastTrail=0;function trail(){if(OWN.lat==null)return;const l=TRAIL[TRAIL.length-1];if(!l||gcDist(l[0],l[1],OWN.lat,OWN.lon)>0.25){TRAIL.push([OWN.lat,OWN.lon]);if(TRAIL.length>4000)TRAIL.shift()}}
const hooks=[];function onOwn(){navUpdate();trail();gpsUI();hooks.forEach(f=>f())}
function gpsUI(){window.uiGps&&uiGps()}
function navInfo(){const P=PLAN();if(!P||OWN.lat==null)return null;const fx=P.fixes,i=Math.min(S.act,fx.length-1),t=S.dto||fx[i],prev=S.dto?null:fx[i-1];
 const dist=gcDist(OWN.lat,OWN.lon,t.lat,t.lon),dtk=S.dto?toMag(brg(OWN.lat,OWN.lon,t.lat,t.lon),OWN.lat,OWN.lon):(t.trkM!=null?t.trkM:toMag(brg(prev.lat,prev.lon,t.lat,t.lon),t.lat,t.lon));
 let rem=dist;if(!S.dto)for(let k=i+1;k<fx.length;k++)rem+=gcDist(fx[k-1].lat,fx[k-1].lon,fx[k].lat,fx[k].lon);else{const l=fx[fx.length-1];rem=dist+gcDist(t.lat,t.lon,l.lat,l.lon)}
 let xtk=0;if(prev){const d13=gcDist(prev.lat,prev.lon,OWN.lat,OWN.lon)*NM/6371000,b13=brg(prev.lat,prev.lon,OWN.lat,OWN.lon)*D2R,b12=brg(prev.lat,prev.lon,t.lat,t.lon)*D2R;xtk=Math.asin(Math.sin(d13)*Math.sin(b13-b12))*6371000/NM}
 const mv=OWN.gs>=40,gs=Math.max(OWN.gs,1);return {t,i,dist,dtk,rem,xtk,mv,ete:mv?dist/gs:null,eteDest:mv?rem/gs:null,eta:mv?Date.now()+dist/gs*3600000:null,etaDest:mv?Date.now()+rem/gs*3600000:null}}

const RENDER={};
