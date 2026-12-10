import {all,exportBackupPayload,importBackupPayload,remove,save,syncEntries} from './storage.js?v=20261207g';
import {
 DEFAULT_GOOGLE_CLIENT_ID,
 disconnectDrive,
 getLastDriveSync,
 getSavedClientId,
 getTokenRemainingMs,
 isDriveConnected,
 syncGoogleDrive,
 wasDriveLinked,
} from './gdrive.js?v=20261207g';
import {SHEET_PROFILES,classifyGrapes,mountTastingSheet,profileKeyForItem,renderSavedNote} from './tasting-sheet.js?v=20261209b';
import {fetchWithTimeout,friendlyError,installGlobalErrorGuards,safeGet,safeSet,showToast} from './resilience.js?v=20261207c';
import {
 compileSearchQuery,
 countActiveCriteria,
 createEmptyFlavorFilter,
 evaluateFlavorMatch,
 fuzzyFallbackFilter,
 getMergedFlavor,
 intensityDots,
 matchesCompiledQuery,
 openFlavorSearchDialog,
 prepareSearchIndex,
 profileForCategory,
} from './search-filter.js?v=20261209c';
import {
 buildUserTasteProfile,
 computeTasteBonus,
 computeTasteMatch,
 getWishlistSet,
 renderCompareModalBody,
 renderTasteDashboard,
 toggleWishlistItem,
} from './insights.js?v=20261210a';
import {getAromaColor,openShareCardDialog} from './share-card.js?v=20261209b';
installGlobalErrorGuards();
const $=s=>document.querySelector(s), esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const data=[...(window.CATALOG||[]),...(window.LIQUOR_CATALOG||[])], money=n=>n>0?Number(n).toLocaleString('ko-KR')+'원':'가격 미확인';
prepareSearchIndex(data);
const show=x=>x==null||x===''||Array.isArray(x)&&!x.length?'미확인':typeof x==='object'?JSON.stringify(x):String(x);
function parseTasteRaw(raw){
 if(!raw)return null;
 if(Array.isArray(raw)){
  return {sugar:raw[0]||null,acidity:raw[1]||null,tannin:raw[2]||null,body:raw[3]||null,pairings:raw[4]||'',note:raw[5]||'',vol:raw[6]||null};
 }
 return {
  sugar:raw.s||null,
  acidity:raw.a||null,
  tannin:raw.t||null,
  body:raw.b||null,
  pairings:raw.p||'',
  note:raw.n||'',
  vol:raw.v||null,
  grapes:raw.g||'',
  region:raw.r||'',
  vintage:raw.y||'',
  alc:raw.al||null,
 };
}
const todayKst=new Date(Date.now()+9*3600000).toISOString().slice(0,10);
function applyLivePrice(w){
 const p=window.PRICES?.[w.id];
 if(!p)return;
 const [cur,base,since,until]=p;
 const expired=Boolean(until&&todayKst>until);
 if(expired){
  if(base>0)w.price=base;
  return;
 }
 if(cur>0)w.price=cur;
 if(base>cur&&cur>0){
  const pct=Math.round((1-cur/base)*100);
  if(pct>=1){
   w.basePrice=base;
   w.discountPct=pct;
   if(since)w.saleSince=since;
   if(until)w.saleUntil=until;
  }
 }
}
for(const w of data){
 applyLivePrice(w);
 if(w.itemTp==='LIQUOR'){
  const code=String(w.id).replace(/^liquor-/,'');
  const lr=window.LIQUOR_RATINGS?.[code];
  if(lr&&lr[0]>0){
   w.rating=lr[0];
   w.ratingCount=lr[1]||0;
   w.ratingUrl=lr[2]||null;
   w.ratingMatchedName=lr[3]||'';
   w.ratingSource='데일리샷';
  }
 }else{
  let code=w.source==='official'?String(w.id).replace(/^official-/,''):null;
  if(!code&&w.url&&w.url.includes('item_cd=')){
   const m=w.url.match(/item_cd=(\d+)/);
   if(m)code=m[1];
  }
  const tp=code?parseTasteRaw(window.TASTE?.[code]):null;
  if(tp){
   if(!w.grapes&&tp.grapes)w.grapes=tp.grapes;
   if(!w.region&&tp.region)w.region=tp.region;
   if(!w.vintage&&tp.vintage)w.vintage=tp.vintage;
   if(!w.alc&&tp.alc)w.alc=tp.alc;
   if(!w.notes&&tp.note)w.notes=tp.note;
  }
  if(!w.kind){
   const inferred=classifyGrapes(w.grapes,(w.name||'')+' '+(w.en||''));
   if(inferred?.kindKo)w.kind=inferred.kindKo;
  }
 }
}
const byId=new Map(data.map(w=>[String(w.id),w]));
const CATEGORIES=[
 {id:'all',label:'전체 보기',icon:'🍾'},
 {id:'wine',label:'와인',icon:'🍷'},
 {id:'whisky',label:'위스키',icon:'🥃'},
 {id:'spirits',label:'스피릿 · 리큐르',icon:'🍸'},
 {id:'sake',label:'사케 · 중국술',icon:'🍶'},
 {id:'etc',label:'미니어쳐',icon:'🧪'},
 {id:'beer',label:'맥주 · 전통주',icon:'🍺'},
];
function itemCategory(w){return w.category||'wine'}
const PAGE_SIZE_KEY='cellarnote-page-size', VALID_SIZES=[12,24,48,96,200];
let pageSize=Number(safeGet(PAGE_SIZE_KEY,'24'));
if(!VALID_SIZES.includes(pageSize))pageSize=24;
$('#pageSize').value=String(pageSize);
async function loadNotesSafe(){
 try{return await all()}
 catch(err){
  console.error('[CellarNote loadNotes]',err);
  showToast('저장된 시음 기록을 불러오지 못했습니다 · '+friendlyError(err),{type:'warn',duration:6000});
  return [];
 }
}
let notes=await loadNotesSafe(),category='all',tab='official',saleOnly=false,page=0,maxPage=1,list=[],active,historyMap,preferences;
window.__CELLAR_GET_NOTES__=()=>notes;
const flavorFilters={
 wine:createEmptyFlavorFilter('wine'),
 whisky:createEmptyFlavorFilter('whisky'),
 spirits:createEmptyFlavorFilter('spirits'),
 sake:createEmptyFlavorFilter('sake'),
};
let activeFlavorProfile='wine';
let lastMatchMap=new Map();
function currentFlavorProfile(){
 if(category==='wine'||category==='whisky'||category==='spirits'||category==='sake')return category;
 return activeFlavorProfile||'wine';
}
function currentFlavorFilter(){
 const pid=currentFlavorProfile();
 if(!flavorFilters[pid])flavorFilters[pid]=createEmptyFlavorFilter(pid);
 return flavorFilters[pid];
}
const KIND_ORDER=[
 '레드와인','화이트와인','스파클링와인','내츄럴와인','로제와인','주정강화와인','와인선물세트','논알콜와인',
 '싱글몰트위스키','블렌디드위스키','버번위스키','일본위스키',
 '리큐르','진','럼','데킬라','보드카','브랜디',
 '일본술','중국술','미니어쳐',
];
const GLASS_SVG={
 wine:(liq,rim='#f2d9d4')=>'<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M10 9h20c0 9-4 14-10 14s-10-5-10-14z" fill="'+rim+'"/><path d="M11.6 14h16.8c-.6 5-3.8 8.3-8.4 8.3s-7.8-3.3-8.4-8.3z" fill="'+liq+'"/><path d="M20 23v10M13 33h14" stroke="#2f3b35" stroke-width="2.6" stroke-linecap="round"/></svg>',
 flute:(liq='#f2c96b')=>'<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M15 7h10l-1.3 15.5c-.2 2-1.8 3.5-3.7 3.5s-3.5-1.5-3.7-3.5L15 7z" fill="#f7eed2"/><path d="M15.7 13h8.6l-.8 9.2c-.2 1.7-1.6 3-3.5 3s-3.3-1.3-3.5-3L15.7 13z" fill="'+liq+'"/><circle cx="19" cy="11" r="1.1" fill="#e0a43b"/><circle cx="21.5" cy="9" r=".9" fill="#e0a43b"/><path d="M20 26v8M14 34h12" stroke="#2f3b35" stroke-width="2.5" stroke-linecap="round"/></svg>',
 rocks:(liq='#e6883e',bg='#f7e4d2')=>'<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="9" y="10" width="22" height="21" rx="3.5" fill="'+bg+'"/><rect x="11.5" y="17" width="17" height="11.5" rx="2" fill="'+liq+'"/><path d="M11 33h18" stroke="#2f3b35" stroke-width="2.6" stroke-linecap="round"/></svg>',
 glencairn:(liq='#d97a2b')=>'<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M14 8h12l1.8 11c.5 4.2-2.6 8-7.8 8s-8.3-3.8-7.8-8L14 8z" fill="#f7e6d4"/><path d="M12.6 18h14.8c.2 4.3-2.5 8-7.4 8s-7.6-3.7-7.4-8z" fill="'+liq+'"/><path d="M16 27h8l1.2 5.5H14.8L16 27z" fill="#2f3b35"/></svg>',
 coupe:(liq='#eb6b56',bg='#fbe0da')=>'<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 10h24l-12 13L8 10z" fill="'+bg+'"/><path d="M12.5 14h15L20 22.2 12.5 14z" fill="'+liq+'"/><path d="M20 23v10M13 33h14" stroke="#2f3b35" stroke-width="2.6" stroke-linecap="round"/></svg>',
 snifter:(liq='#a84c20')=>'<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M13 9h14c3.5 4 4.5 10 1.2 14.2C26.2 25.7 23.3 27 20 27s-6.2-1.3-8.2-3.8C8.5 19 9.5 13 13 9z" fill="#f3e1d3"/><path d="M10.8 18h18.4c-.3 5.2-3.9 8.6-9.2 8.6s-8.9-3.4-9.2-8.6z" fill="'+liq+'"/><path d="M20 27v6M14 33h12" stroke="#2f3b35" stroke-width="2.6" stroke-linecap="round"/></svg>',
 shot:(liq='#76b8e5',bg='#e2f0fa')=>'<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M12 11h16l-2.2 19.5c-.2 1.4-1.3 2.5-2.8 2.5h-6c-1.5 0-2.6-1.1-2.8-2.5L12 11z" fill="'+bg+'"/><path d="M13.2 19h13.6l-1.4 11c-.1 1-.9 1.8-2 1.8h-6.8c-1.1 0-1.9-.8-2-1.8L13.2 19z" fill="'+liq+'"/><path d="M13.5 34h13" stroke="#2f3b35" stroke-width="2.4" stroke-linecap="round"/></svg>',
 ochoko:(liq='#e89968',bg='#f8e5d8')=>'<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M11 12h18v11c0 5-4 8.5-9 8.5s-9-3.5-9-8.5V12z" fill="'+bg+'"/><path d="M12.5 18h15v5c0 4-3.3 7-7.5 7s-7.5-3-7.5-7v-5z" fill="'+liq+'"/><path d="M15 33.5h10" stroke="#2f3b35" stroke-width="2.8" stroke-linecap="round"/></svg>',
 bottle:(liq='#5e9e6e')=>'<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="17" y="6" width="6" height="7" rx="1.2" fill="#2f3b35"/><path d="M16 13h8l3 5v14a2.5 2.5 0 0 1-2.5 2.5h-9A2.5 2.5 0 0 1 13 32V18l3-5z" fill="#e5efe7"/><rect x="14.5" y="20" width="11" height="12.5" rx="1.5" fill="'+liq+'"/></svg>',
 gift:()=>'<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="9" y="15" width="22" height="17" rx="2.5" fill="#f4d8d4"/><rect x="8" y="12" width="24" height="5" rx="1.5" fill="#c94a55"/><rect x="18" y="12" width="4" height="20" fill="#a82a36"/><path d="M15 12c-2-3.5 2-5.5 5-2 3-3.5 7-1.5 5 2" fill="none" stroke="#a82a36" stroke-width="2" stroke-linecap="round"/></svg>',
};
const KIND_TILE_META={
 '레드와인':{top:'레드',label:'레드와인',icon:GLASS_SVG.wine('#b52b45','#f5dce0')},
 '화이트와인':{top:'화이트',label:'화이트와인',icon:GLASS_SVG.wine('#e8c75a','#f7f1d5')},
 '스파클링와인':{top:'스파클링',label:'스파클링',icon:GLASS_SVG.flute('#efc75e')},
 '내츄럴와인':{top:'내츄럴',label:'내츄럴와인',icon:GLASS_SVG.wine('#e38b4f','#f9e6d7')},
 '로제와인':{top:'로제',label:'로제와인',icon:GLASS_SVG.wine('#e87f98','#fae2e8')},
 '주정강화와인':{top:'주정강화',label:'주정강화',icon:GLASS_SVG.snifter('#8c2638')},
 '와인선물세트':{top:'선물세트',label:'선물세트',icon:GLASS_SVG.gift()},
 '논알콜와인':{top:'논알콜',label:'논알콜',icon:GLASS_SVG.wine('#6cb583','#e3f2e8')},
 '싱글몰트위스키':{top:'싱글몰트',label:'싱글몰트',icon:GLASS_SVG.glencairn('#d97a2b')},
 '블렌디드위스키':{top:'블렌디드',label:'블렌디드',icon:GLASS_SVG.rocks('#e3893b','#f7e5d4')},
 '버번위스키':{top:'버번',label:'버번위스키',icon:GLASS_SVG.rocks('#c85a24','#f5dfd3')},
 '일본위스키':{top:'일본',label:'일본위스키',icon:GLASS_SVG.rocks('#e6b24c','#f8efd6')},
 '리큐르':{top:'리큐르',label:'리큐르',icon:GLASS_SVG.coupe('#eb6b56','#fbe0da')},
 '진':{top:'진',label:'진',icon:GLASS_SVG.wine('#64b5d6','#e2f3fa')},
 '럼':{top:'럼',label:'럼',icon:GLASS_SVG.rocks('#c4702b','#f5e4d4')},
 '데킬라':{top:'데킬라',label:'데킬라',icon:GLASS_SVG.shot('#e6b94c','#f7f0d4')},
 '보드카':{top:'보드카',label:'보드카',icon:GLASS_SVG.shot('#88c2e8','#e6f3fc')},
 '브랜디':{top:'브랜디',label:'브랜디',icon:GLASS_SVG.snifter('#a84c20')},
 '일본술':{top:'사케',label:'일본술',icon:GLASS_SVG.ochoko('#e89968','#f8e5d8')},
 '중국술':{top:'백주',label:'중국술',icon:GLASS_SVG.ochoko('#d45348','#f8dfdc')},
 '미니어쳐':{top:'미니',label:'미니어쳐',icon:GLASS_SVG.bottle('#4c8c64')},
};
const POPOVER_TITLES={
 all:'전체 주류 유형별 BEST',
 wine:'와인 유형별 BEST',
 whisky:'위스키 유형별 BEST',
 spirits:'스피릿 · 리큐르 유형별 BEST',
 sake:'사케 · 중국술 유형별 BEST',
 etc:'미니어쳐 빠른 검색',
 journal:'평가한 술 유형별 보기',
};
let searchPopoverOpen=false;
function renderSearchPopover(){
 const pop=$('#searchPopover');
 if(!pop)return;
 if(!searchPopoverOpen){pop.hidden=true;return}
 const isPersonal=category==='journal'||category==='wishlist',isAll=category==='all';
 const catAll=getCategoryPool(category);
 const hasMultipleSources=!isPersonal&&!isAll&&catAll.some(w=>w.source==='official')&&catAll.some(w=>w.source==='jamsil');
 const base=isPersonal||isAll?catAll:hasMultipleSources?catAll.filter(w=>w.source===tab):catAll;
 const kindCounts=new Map();
 for(const w of base){
  if(!w.kind)continue;
  kindCounts.set(w.kind,(kindCounts.get(w.kind)||0)+1);
 }
 const availKinds=[...kindCounts.keys()].sort((a,b)=>{
  const ia=KIND_ORDER.indexOf(a),ib=KIND_ORDER.indexOf(b);
  return (ia<0?999:ia)-(ib<0?999:ib)||a.localeCompare(b,'ko');
 });
 if(!availKinds.length){pop.hidden=true;return}
 const curType=$('#type').value;
 const title=POPOVER_TITLES[category]||'유형별 BEST';
 pop.hidden=false;
 pop.innerHTML=
  '<div class="sp-head">'
   +'<strong>'+esc(title)+'</strong>'
   +'<span class="sp-sub">누르면 바로 추천순 조회</span>'
   +(curType?'<button type="button" class="sp-reset" data-pop-kind="">전체 보기</button>':'')
  +'</div>'
  +'<div class="sp-grid">'
   +availKinds.map(k=>{
    const meta=KIND_TILE_META[k]||{top:k.slice(0,4),label:k,icon:GLASS_SVG.bottle('#5a7c66')};
    const active=curType===k;
    return '<button type="button" class="sp-tile'+(active?' active':'')+'" data-pop-kind="'+esc(k)+'" title="'+esc(k)+' ('+kindCounts.get(k).toLocaleString()+'종)">'
     +'<span class="sp-card">'
      +'<span class="sp-top">'+esc(meta.top)+'</span>'
      +'<span class="sp-icon">'+meta.icon+'</span>'
     +'</span>'
     +'<span class="sp-label">'+esc(meta.label)+'</span>'
    +'</button>';
   }).join('')
  +'</div>';
}
function openSearchPopover(){
 searchPopoverOpen=true;
 renderSearchPopover();
}
function closeSearchPopover(){
 if(!searchPopoverOpen)return;
 searchPopoverOpen=false;
 const pop=$('#searchPopover');
 if(pop)pop.hidden=true;
}
function getCategoryPool(cat){
 if(cat==='journal')return data.filter(w=>historyMap.has(String(w.id)));
 if(cat==='wishlist')return data.filter(w=>wishlistSet.has(String(w.id)));
 if(cat==='all')return data.filter(w=>w.source==='official'||itemCategory(w)!=='wine');
 return data.filter(w=>itemCategory(w)===cat);
}
function matchesBudget(price,val){
 if(!val)return true;
 const p=Number(price)||0;
 if(!(p>0))return false;
 const s=String(val);
 if(s.includes('-')){
  const [loS,hiS]=s.split('-');
  const lo=Number(loS)||0,hi=Number(hiS)||0;
  if(lo>0&&p<=lo)return false;
  if(hi>0&&p>hi)return false;
  return true;
 }
 const cap=Number(s)||0;
 return !cap||p<=cap;
}
function getBaseFilteredPool(){
 const query=$('#search').value.trim().toLowerCase(),budgetVal=$('#budget').value;
 const isPersonal=category==='journal'||category==='wishlist',isAll=category==='all';
 const catAll=getCategoryPool(category);
 const hasMultipleSources=!isPersonal&&!isAll&&catAll.some(w=>w.source==='official')&&catAll.some(w=>w.source==='jamsil');
 const base=isPersonal||isAll?catAll:hasMultipleSources?catAll.filter(w=>w.source===tab):catAll;
 const inventory=$('#stock').value;
 const typeVal=$('#type').value;
 const compiledQuery=compileSearchQuery($('#search').value);
 const preQueryBase=base.filter(w=>(!inventory||stock(w)[0]===inventory)&&(!typeVal||w.kind===typeVal)&&matchesBudget(w.price,budgetVal));
 let filtered=preQueryBase.filter(w=>matchesCompiledQuery(w,compiledQuery));
 if(compiledQuery&&!filtered.length)filtered=fuzzyFallbackFilter(preQueryBase,$('#search').value);
 return saleOnly?filtered.filter(w=>w.discountPct>=1):filtered;
}
function renderActiveFlavorBar(filter){
 const bar=$('#activeFlavorBar');
 if(!bar)return;
 const cnt=countActiveCriteria(filter);
 const btn=$('#flavorFilterBtn');
 if(btn){
  btn.textContent=cnt?'향·맛 필터 ('+cnt+')':'향·맛 세부 검색';
  btn.classList.toggle('active',cnt>0);
 }
 if(!cnt){bar.hidden=true;bar.innerHTML='';return}
 const pills=[];
 const aromaEntries=Object.entries(filter.aromas||{});
 if(aromaEntries.length>1){
  pills.push('<span class="afb-mode">'+(filter.aromaMode==='or'?'향 OR':'향 AND')+'</span>');
 }
 for(const [name,lvl] of aromaEntries){
  const lbl=lvl===3?' 강함':lvl===2?' 보통+':'';
  pills.push('<button type="button" class="afb-pill" data-afb-aroma="'+esc(name)+'">'+esc(name)+lbl+' ×</button>');
 }
 for(const [k,vals] of Object.entries(filter.taste||{})){
  if(!vals||!vals.length)continue;
  pills.push('<button type="button" class="afb-pill is-taste" data-afb-axis="'+esc(k)+'">'+esc(k)+' '+vals.join(',')+' ×</button>');
 }
 if(Number(filter.minRating)>0){
  pills.push('<button type="button" class="afb-pill is-extra" data-afb-extra="rating">★ '+filter.minRating+'+ ×</button>');
 }
 if(filter.minAbv!==''||filter.maxAbv!==''){
  pills.push('<button type="button" class="afb-pill is-extra" data-afb-extra="abv">도수 '+(filter.minAbv||'0')+'~'+(filter.maxAbv||'∞')+'% ×</button>');
 }
 bar.hidden=false;
 bar.innerHTML='<span class="afb-label">적용 중인 세부 필터</span>'+pills.join('')
  +'<button type="button" class="afb-edit" id="afbEditBtn">수정</button>'
  +'<button type="button" class="afb-clear" id="afbClearBtn">전체 해제</button>';
}
function renderMiniCardRadar(tasteObj,pid){
 const prof=SHEET_PROFILES[pid]||SHEET_PROFILES.wine;
 const axes=prof.radarOrder;
 const vals=axes.map(k=>{const v=Number(tasteObj?.[k]?.val||0);return v>=1&&v<=5?v:0});
 if(vals.filter(v=>v>0).length<2)return '';
 const n=axes.length;
 const pt=(i,r)=>{const a=(2*Math.PI*i)/n;return [68+r*Math.sin(a),63-r*Math.cos(a)]};
 const poly=arr=>arr.map((r,i)=>pt(i,r).map(v=>v.toFixed(1)).join(',')).join(' ');
 const grids=[14,27,40].map(r=>'<polygon points="'+poly(axes.map(()=>r))+'" fill="none" stroke="rgba(245,242,235,0.22)" stroke-width="0.9"/>').join('');
 const area='<polygon points="'+poly(vals.map(v=>v>0?v*8:4.5))+'" fill="rgba(214,179,106,0.34)" stroke="#d6b36a" stroke-width="2" stroke-linejoin="round"/>';
 const dots=vals.map((v,i)=>{if(v<=0)return '';const [x,y]=pt(i,v*8);return '<circle cx="'+x.toFixed(1)+'" cy="'+y.toFixed(1)+'" r="2.4" fill="#e6c373" stroke="#111613" stroke-width="0.8"/>'}).join('');
 const labels=axes.map((k,i)=>{const [x,y]=pt(i,52);return '<text x="'+x.toFixed(1)+'" y="'+(y+3.5).toFixed(1)+'" text-anchor="middle" font-size="10" font-weight="700" fill="#f5f2eb">'+esc(k)+'</text>'}).join('');
 return '<svg class="card-radar-svg" viewBox="0 0 136 126" aria-hidden="true">'+grids+area+dots+labels+'</svg>';
}
let wishlistSet=getWishlistSet();
let userTasteProfile=null;
let compareIds=[];

let tasteBonusCache=new Map();
function profile(){
 historyMap=new Map();preferences=new Map();
 wishlistSet=getWishlistSet();
 tasteBonusCache=new Map();
 for(const n of notes){const w=byId.get(n.wine);if(!w)continue;const arr=historyMap.get(n.wine)||[];arr.push(n);historyMap.set(n.wine,arr);
 for(const key of traits(w)){const [s,c]=preferences.get(key)||[0,0];preferences.set(key,[s+(Number(n.stars)-3),c+1])}}
 userTasteProfile=buildUserTasteProfile(notes,byId);
}
function getTasteBonus(w){
 const key=String(w.id);
 if(tasteBonusCache.has(key))return tasteBonusCache.get(key);
 const res=computeTasteBonus(w,userTasteProfile,historyMap.get(key)||null);
 tasteBonusCache.set(key,res);
 return res;
}
function traits(w){return ['kind','country','grapes'].filter(k=>w[k]&&show(w[k])!=='미확인').map(k=>k+'='+show(w[k]))}
function expected(price){const p=Math.max(10000,Number(price)||10000);return Math.min(4.65,3.58+0.216*Math.log(p/10000))}
function expectedStd(price){const p=Math.max(10000,Number(price)||10000);return Math.max(0.15,0.26-0.028*Math.log(p/10000))}
function adjustedLiquorRating(rating,count){const n=Math.max(0,Number(count)||0);return (n*Number(rating)+30*4.55)/(n+30)}
const LIQUOR_Z_CFG={
 whisky:[4.61,0.077,0.13],
 spirits:[4.82,0.023,0.12],
 sake:[4.68,0.042,0.14],
 etc:[4.65,0.035,0.15],
};
function liquorValueScore(w,ep){
 const cfg=LIQUOR_Z_CFG[w.category]||LIQUOR_Z_CFG.whisky;
 const p=Math.max(10000,Number(ep)||10000);
 const exp=Math.min(4.93,cfg[0]+cfg[1]*Math.log(p/10000));
 const rc=Math.max(0,Number(w.ratingCount)||0);
 const adj=(rc*Number(w.rating)+50*exp)/(rc+50);
 return Math.round(100+25*(adj-exp)/cfg[2]);
}
function ratingSortVal(w){
 if(!(w.rating>0))return 0;
 return w.itemTp==='LIQUOR'?adjustedLiquorRating(w.rating,w.ratingCount):Number(w.rating);
}
function parseVolumeMl(w){
 const isLiq=w.itemTp==='LIQUOR';
 const apiVol=isLiq?Number(liquorProfile(w)?.vol):Number(bunkerTaste(w)?.vol);
 if(apiVol>=50&&apiVol<=6000)return Math.round(apiVol);
 const txt=((w.name||'')+' '+(w.en||'')).toLowerCase();
 const m=txt.match(/(\d+(?:\.\d+)?)\s*(ml|l\b)/i);
 if(m){
  const n=Number(m[1]);
  const ml=m[2].toLowerCase()==='l'?Math.round(n*1000):Math.round(n);
  if(ml>=50&&ml<=6000)return ml;
 }
 const m2=txt.match(/\((200|300|350|375|500|700|720|750|1000)\)/);
 if(m2)return Number(m2[1]);
 if(!isLiq){
  if(/하프|\bhalf\b/.test(txt))return 375;
  if(/매그넘|\bmagnum\b/.test(txt))return 1500;
  if(/피콜로|\bpiccolo\b/.test(txt))return 200;
 }
 return null;
}
function effectivePrice(w){
 const p=Number(w.price)||0;
 if(p<=0)return 0;
 const std=w.itemTp==='LIQUOR'?700:750;
 const vol=parseVolumeMl(w);
 if(vol&&vol!==std)return Math.round(p*std/vol);
 return p;
}
function value(w){
 if(!(w.rating>0&&w.price>0))return null;
 const ep=effectivePrice(w);
 if(w.itemTp==='LIQUOR'){
  return liquorValueScore(w,ep);
 }
 const exp=expected(ep);
 const effCount=Number(w.ratingCount)>0?Number(w.ratingCount):15;
 const adj=(effCount*Number(w.rating)+30*exp)/(effCount+30);
 return Math.round(100+25*(adj-exp)/expectedStd(ep));
}
function rec(w){
 const base=value(w)??85;
 const {bonus}=getTasteBonus(w);
 return base+bonus;
}
function img(w){const u=String(w.img||'');return /^(https:\/\/|(?:\.\/)?(?:assets|images|thumbs)\/)/.test(u)?'<img loading="lazy" alt="" src="'+esc(u)+'">':'사진 미등록'}
const stockLabels={in:'재고 있음',out:'품절',unknown:'재고 미확인'};
function stock(w){return window.STOCK?.[w.id] ?? ['unknown',null]}
function scope(w){return w.source==='official'?'전 지점 합산':'잠실점'}
function checkedTime(w){
 const date=stock(w)[1];
 return date?new Date(date).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',hour12:false})+' (한국시간)':'미확인';
}
const stockDates={};
for(const w of data){
 const checked=stock(w)[1];
 if(checked && (!stockDates[w.source] || checked>stockDates[w.source]))stockDates[w.source]=checked;
}
function pagerHtml(cur,total){
 return '<button type="button" data-page="first" title="첫 페이지" aria-label="첫 페이지" '+(!cur?'disabled':'')+'>«</button>'
  +'<button type="button" data-page="prev" title="이전 페이지" aria-label="이전 페이지" '+(!cur?'disabled':'')+'>‹</button>'
  +'<label class="page-jump"><input type="number" class="page-input" min="1" max="'+total+'" value="'+(cur+1)+'" aria-label="페이지 이동"><span>/ '+total+'</span></label>'
  +'<button type="button" data-page="next" title="다음 페이지" aria-label="다음 페이지" '+(cur+1>=total?'disabled':'')+'>›</button>'
  +'<button type="button" data-page="last" title="마지막 페이지" aria-label="마지막 페이지" '+(cur+1>=total?'disabled':'')+'>»</button>';
}
function renderSidebar(){
 const counts=new Map();
 let allTotal=0;
 for(const w of data){
  if(w.source==='official'||itemCategory(w)!=='wine'){
   const c=itemCategory(w);
   counts.set(c,(counts.get(c)||0)+1);
   allTotal+=1;
  }
 }
 counts.set('all',allTotal);
 const mobLabel=$('#mobileMenuLabel');
 if(mobLabel){
  if(category==='journal')mobLabel.textContent='📝 평가한 술';
  else if(category==='wishlist')mobLabel.textContent='❤️ 찜한 술';
  else{
   const curMeta=CATEGORIES.find(c=>c.id===category);
   mobLabel.textContent=curMeta?(curMeta.icon+' '+curMeta.label):'메뉴';
  }
 }
 let wishSaleCnt=0;
 for(const id of wishlistSet){const w=byId.get(id);if(w&&w.discountPct>=1)wishSaleCnt++}
 $('#sidebar').innerHTML=
  '<div class="sb-group">'
   +'<div class="sb-title">MY CELLAR</div>'
   +'<button type="button" class="sb-item '+(category==='journal'?'active':'')+'" data-cat="journal">'
    +'<span class="sb-name"><span>📝</span>평가한 술 리스트</span>'
    +'<span class="sb-badge">'+historyMap.size+'</span>'
   +'</button>'
   +'<button type="button" class="sb-item '+(category==='wishlist'?'active':'')+'" data-cat="wishlist">'
    +'<span class="sb-name"><span>❤️</span>찜한 술 리스트'+(wishSaleCnt?' <em class="sb-sale-dot">할인 '+wishSaleCnt+'</em>':'')+'</span>'
    +'<span class="sb-badge">'+wishlistSet.size+'</span>'
   +'</button>'
  +'</div>'
  +'<div class="sb-group">'
   +'<div class="sb-title">주종 카테고리</div>'
   +CATEGORIES.map(c=>{
    const cnt=counts.get(c.id)||0;
    const badge=cnt?cnt.toLocaleString():'준비 중';
    return '<button type="button" class="sb-item '+(category===c.id?'active':'')+' '+(cnt?'':'is-empty')+'" data-cat="'+c.id+'">'
     +'<span class="sb-name"><span>'+c.icon+'</span>'+esc(c.label)+'</span>'
     +'<span class="sb-badge">'+badge+'</span>'
    +'</button>';
   }).join('')
  +'</div>';
}
function render(){
 renderSidebar();
 const query=$('#search').value.trim().toLowerCase(),budgetVal=$('#budget').value,type=$('#type').value;
 const isJournal=category==='journal',isWishlist=category==='wishlist',isPersonal=isJournal||isWishlist,isAll=category==='all';
 const catMeta=CATEGORIES.find(c=>c.id===category);
 const catAll=getCategoryPool(category);
 const hasMultipleSources=!isPersonal&&!isAll&&catAll.some(w=>w.source==='official')&&catAll.some(w=>w.source==='jamsil');
 $('#sourceTabs').hidden=!hasMultipleSources;
 const base=isPersonal||isAll?catAll:hasMultipleSources?catAll.filter(w=>w.source===tab):catAll;
 const kinds=[...new Set(base.map(w=>w.kind).filter(Boolean))].sort();
 $('#type').innerHTML='<option value="">전체 종류</option>'+kinds.map(k=>'<option>'+esc(k)+'</option>').join('');$('#type').value=kinds.includes(type)?type:'';
 const inventory=$('#stock').value;
 const compiledQuery=compileSearchQuery($('#search').value);
 const preQueryBase=base.filter(w=>(!inventory||stock(w)[0]===inventory)&&(!$('#type').value||w.kind===$('#type').value)&&matchesBudget(w.price,budgetVal));
 let filteredBase=preQueryBase.filter(w=>matchesCompiledQuery(w,compiledQuery));
 let usedFuzzy=false;
 let fuzzyRankMap=null;
 if(compiledQuery&&!filteredBase.length){
  const fuzzyHits=fuzzyFallbackFilter(preQueryBase,$('#search').value);
  if(fuzzyHits.length){
   filteredBase=fuzzyHits;
   usedFuzzy=true;
   fuzzyRankMap=new Map(fuzzyHits.map((w,idx)=>[String(w.id),idx]));
  }
 }
 const activeFilter=currentFlavorFilter();
 const hasFlavorFilter=countActiveCriteria(activeFilter)>0;
 renderActiveFlavorBar(activeFilter);
 lastMatchMap=new Map();
 const preSaleList=hasFlavorFilter
  ?filteredBase.filter(w=>{
   const res=evaluateFlavorMatch(w,activeFilter,historyMap.get(String(w.id))||null);
   if(res.matched){lastMatchMap.set(String(w.id),res);return true}
   return false;
  })
  :filteredBase;
 const saleCount=preSaleList.filter(w=>w.discountPct>=1).length;
 const saleBtn=$('#saleOnly');
 if(saleBtn){
  saleBtn.textContent=saleCount?'할인 중만 ('+saleCount+')':'할인 중만';
  saleBtn.classList.toggle('active',saleOnly);
  saleBtn.setAttribute('aria-pressed',String(saleOnly));
 }
 list=saleOnly?preSaleList.filter(w=>w.discountPct>=1):preSaleList;
 const order=$('#sort').value;
 list.sort((a,b)=>{
  if(order==='match'&&hasFlavorFilter){
   const sa=lastMatchMap.get(String(a.id))?.score||0;
   const sb=lastMatchMap.get(String(b.id))?.score||0;
   if(sb!==sa)return sb-sa;
  }
  if(usedFuzzy&&order==='recommend'&&fuzzyRankMap){
   const ra=fuzzyRankMap.get(String(a.id))??99999;
   const rb=fuzzyRankMap.get(String(b.id))??99999;
   if(ra!==rb)return ra-rb;
  }
  if(order==='taste'&&userTasteProfile?.totalNotes>0){
   const ba=getTasteBonus(a);
   const bb=getTasteBonus(b);
   if(bb.bonus!==ba.bonus)return bb.bonus-ba.bonus;
   if(bb.signalCount!==ba.signalCount)return bb.signalCount-ba.signalCount;
   return rec(b)-rec(a);
  }
  return order==='price'?(a.price||Infinity)-(b.price||Infinity):order==='rating'?ratingSortVal(b)-ratingSortVal(a):order==='value'?(value(b)??-999)-(value(a)??-999):rec(b)-rec(a);
 });
 maxPage=Math.max(1,Math.ceil(list.length/pageSize));page=Math.max(0,Math.min(page,maxPage-1));
 const desc=isJournal?'평가한 술 리스트':isWishlist?'찜한 술 리스트':isAll?'전체 주류 통합 카탈로그 (와인 · 위스키 · 리큐르 · 사케)':hasMultipleSources?(tab==='official'?'전 지점 공식 카탈로그 · 공식 표시가':'데일리샷 잠실점 등재 · 잠실점 재고'):(catMeta?catMeta.label+' 카탈로그':'');
 const ratedCount=list.filter(w=>w.rating>0).length;
 $('#count').textContent=(usedFuzzy?'💡 오타 보정 · ':'')+list.length.toLocaleString()+'종'+(ratedCount?' · 평점 확인 '+ratedCount.toLocaleString()+'종':'')+(desc?' · '+desc:'');
 const refDate=stockDates[hasMultipleSources?tab:'official'];
 $('#summary').textContent=(refDate?'재고 조회 '+new Date(refDate).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',month:'long',day:'numeric',hour:'2-digit',minute:'2-digit'})+' 기준 · ':'')+'평가한 술 '+historyMap.size+'종 · 찜 '+wishlistSet.size+'종';
 const dashEl=$('#cellarDashboard');
 if(dashEl){
  if(isJournal&&userTasteProfile?.totalNotes>0){
   dashEl.innerHTML=renderTasteDashboard(userTasteProfile);
   dashEl.hidden=false;
  }else if(isWishlist&&catAll.length>0){
   const saleWish=catAll.filter(w=>w.discountPct>=1);
   if(saleWish.length){
    dashEl.innerHTML='<div class="wish-sale-banner"><span>🔥 찜한 술 중 <strong>'+saleWish.length+'종</strong>이 지금 할인 중이에요!</span><button type="button" id="wishSaleToggle" class="'+(saleOnly?'active':'')+'">'+(saleOnly?'전체 찜 보기':'할인 중만 보기')+'</button></div>';
    dashEl.hidden=false;
   }else{
    dashEl.hidden=true;dashEl.innerHTML='';
   }
  }else{
   dashEl.hidden=true;dashEl.innerHTML='';
  }
 }
 const emptyHtml=isJournal
  ?'<div class="empty-state"><strong>아직 평가한 술이 없어요</strong><p>카탈로그에서 술을 선택해 첫 시음 노트를 남겨보세요.</p></div>'
  :isWishlist
   ?'<div class="empty-state"><strong>아직 찜한 술이 없어요</strong><p>마셔보고 싶은 술의 ♡ 버튼을 눌러 나만의 위시리스트를 모아보세요.</p></div>'
   :(!catAll.length&&catMeta
    ?'<div class="empty-state"><strong>'+catMeta.icon+' '+esc(catMeta.label)+' 리스트 준비 중</strong><p>추후 보틀벙커 '+esc(catMeta.label)+' 데이터가 추가되면 여기에서 바로 조회하고 평가할 수 있습니다.</p></div>'
    :'<div class="empty-state"><strong>조건에 맞는 상품이 없어요</strong><p>검색어나 필터 조건을 변경해 보세요.</p></div>');
 $('#grid').innerHTML=list.slice(page*pageSize,page*pageSize+pageSize).map((w,i)=>{
  const isLiq=w.itemTp==='LIQUOR';
  const kindLabel=w.kind||catMeta?.label||(isLiq?'주류':'와인');
  const originLabel=w.country&&w.country!=='미확인'?w.country:'';
  const topSub=esc(kindLabel)+(originLabel?' · '+esc(originLabel):'');
  const ratingStampHtml=w.rating
   ?'<span class="card-rating-stamp" title="공식 평점"><i>★</i> '+Number(w.rating).toFixed(1)+'</span>'
   :'';
  const myEntries=historyMap.get(String(w.id));
  const latestMy=myEntries&&myEntries.length?myEntries.slice().sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')))[0]:null;
  const myBadgeHtml=latestMy
   ?'<span class="card-my-note">내 평가 ★ '+Number(latestMy.stars||0).toFixed(1)+(isJournal&&latestMy.date?' · '+esc(latestMy.date):'')+(myEntries.length>1?' ('+myEntries.length+'회)':'')+'</span>'
   :'';
  const matchPct=userTasteProfile?.readyForMatch?computeTasteMatch(w,userTasteProfile,myEntries||null):null;
  const tasteMatchHtml=matchPct!=null&&matchPct>=75
   ?'<span class="card-match-pct'+(matchPct>=85?' is-high':'')+'">취향 '+matchPct+'%</span>'
   :'';
  const valScore=value(w);
  const stCode=stock(w)[0];
  const stShort=stCode==='in'?(w.source==='jamsil'?'잠실 재고':'재고 있음'):stCode==='out'?'품절':'재고 미확인';
  const botMetaHtml='<span class="card-meta-row"><span class="stock-dot is-'+stCode+'"><i></i>'+stShort+'</span>'+(valScore!=null?'<span class="card-val-score">가성비 <b>'+valScore+'</b></span>':'')+'</span>';
  const priceHtml=w.discountPct>=1
   ?'<span class="price-sale"><span class="dc-badge">-'+w.discountPct+'%</span><strong>'+money(w.price)+'</strong><del>'+money(w.basePrice)+'</del></span>'
   :'<strong>'+money(w.price)+'</strong>';
  const mInfo=hasFlavorFilter?lastMatchMap.get(String(w.id)):null;
  const matchHtml=mInfo&&(mInfo.matchedAromas.length||mInfo.matchedAxes.length)
   ?'<span class="card-match-tags">'
     +mInfo.matchedAromas.slice(0,3).map(a=>'<span class="cm-tag'+(a.mine?' is-mine':'')+'">'+esc(a.name)+' <i>'+intensityDots(a.intensity)+'</i></span>').join('')
     +mInfo.matchedAxes.slice(0,2).map(ax=>'<span class="cm-tag is-axis">'+esc(ax.key)+' '+ax.val+'</span>').join('')
   +'</span>'
   :'';
  const wished=wishlistSet.has(String(w.id));
  const compared=compareIds.includes(String(w.id));
  const mergedFlav=getMergedFlavor(w,myEntries||null,true);
  const topAromaList=mergedFlav?.aromas?.size?[...mergedFlav.aromas.entries()].sort((a,b)=>b[1].intensity-a[1].intensity).slice(0,3).map(x=>x[0]):[];
  const cardAromaHtml=!matchHtml&&topAromaList.length
   ?'<span class="card-aroma-row">'+topAromaList.map(a=>'<span class="card-aroma-chip"><i style="background:'+getAromaColor(a)+'"></i>'+esc(a)+'</span>').join('')+'</span>'
   :'';
  const radarSvgHtml=mergedFlav?.taste?renderMiniCardRadar(mergedFlav.taste,profileKeyForItem(w)):'';
  const radarOverlayHtml=radarSvgHtml
   ?'<button type="button" class="card-radar-btn" data-radar-toggle="1" aria-label="맛 프로필 미리보기" title="맛 프로필 미리보기">⬠ 맛</button>'
    +'<span class="card-radar-overlay" aria-hidden="true">'+radarSvgHtml+'<span class="card-radar-cap">맛 프로필</span></span>'
   :'';
  const badgesRow=(myBadgeHtml||tasteMatchHtml)?'<span class="card-badge-row">'+myBadgeHtml+tasteMatchHtml+'</span>':'';
  return '<div class="card'+(radarSvgHtml?' has-radar':'')+'" data-i="'+i+'" tabindex="0" role="button">'
   +'<span class="photo">'
    +img(w)
    +'<button type="button" class="card-act-btn card-cmp-btn'+(compared?' active':'')+'" data-cmp-toggle="'+esc(w.id)+'" aria-pressed="'+compared+'" title="비교 담기">'+(compared?'✓ 비교':'⚖️')+'</button>'
    +'<button type="button" class="card-act-btn card-wish-btn'+(wished?' active':'')+'" data-wish-toggle="'+esc(w.id)+'" aria-pressed="'+wished+'" aria-label="찜하기">'+(wished?'♥':'♡')+'</button>'
    +ratingStampHtml
    +radarOverlayHtml
   +'</span>'
   +'<span class="body"><small>'+topSub+'</small><b>'+esc(w.name)+'</b>'+priceHtml+badgesRow+matchHtml+cardAromaHtml+botMetaHtml+'</span>'
  +'</div>';
 }).join('')||emptyHtml;
 renderCompareTray();
 const pHtml=pagerHtml(page,maxPage);
 const showPager=maxPage>1;
 $('#pagerTop').innerHTML=showPager?pHtml:'';
 $('#pagerTop').hidden=!showPager;
 $('#pager').innerHTML=showPager?pHtml:'';
 $('#pager').hidden=!showPager;
 $('#pageSize').hidden=list.length<=12;
 for(const b of document.querySelectorAll('[data-tab]'))b.classList.toggle('active',b.dataset.tab===tab)
}
profile();render();
let mobileMenuOpen=false;
function setMobileMenu(open){
 mobileMenuOpen=Boolean(open);
 const sb=$('#sidebar'),btn=$('#mobileMenuBtn');
 if(sb)sb.classList.toggle('is-open',mobileMenuOpen);
 if(btn){
  btn.classList.toggle('is-open',mobileMenuOpen);
  btn.setAttribute('aria-expanded',String(mobileMenuOpen));
 }
}
$('#mobileMenuBtn')?.addEventListener('click',e=>{
 e.stopPropagation();
 closeSearchPopover();
 setMobileMenu(!mobileMenuOpen);
});
$('#sidebar').onclick=e=>{
 const btn=e.target.closest('[data-cat]');
 if(!btn)return;
 const next=btn.dataset.cat;
 setMobileMenu(false);
 if(next===category)return;
 if((category==='journal'||category==='wishlist')&&next!=='journal'&&next!=='wishlist')$('#stock').value='in';
 category=next;
 if(category==='journal'||category==='wishlist')$('#stock').value='';
 page=0;$('#type').value='';
 closeSearchPopover();
 render();
};
$('#search').addEventListener('focus',()=>{if(!$('#search').value.trim())openSearchPopover()});
$('#search').addEventListener('click',()=>{if(!$('#search').value.trim())openSearchPopover()});
$('#search').addEventListener('input',()=>{
 if($('#search').value.trim())closeSearchPopover();
 else openSearchPopover();
});
$('#search').addEventListener('keydown',e=>{
 if(e.key==='Escape'||e.key==='Enter')closeSearchPopover();
});
$('#searchPopover').onclick=e=>{
 const tile=e.target.closest('[data-pop-kind]');
 if(!tile)return;
 const kind=tile.dataset.popKind;
 $('#search').value='';
 $('#type').value=kind;
 if(kind)$('#sort').value='recommend';
 page=0;
 closeSearchPopover();
 render();
};
document.addEventListener('click',e=>{
 if(searchPopoverOpen&&!e.target.closest('#searchWrap'))closeSearchPopover();
 if(mobileMenuOpen&&!e.target.closest('#sidebar')&&!e.target.closest('#mobileMenuBtn'))setMobileMenu(false);
});
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&mobileMenuOpen)setMobileMenu(false);
});
function toggleCompareId(id){
 const key=String(id||'');
 if(!key)return false;
 const idx=compareIds.indexOf(key);
 if(idx>=0){
  compareIds.splice(idx,1);
  renderCompareTray();
  return false;
 }
 if(compareIds.length>=3){
  showToast('최대 3병까지 동시에 비교할 수 있습니다.',{type:'warn',duration:2500});
  return false;
 }
 compareIds.push(key);
 renderCompareTray();
 return true;
}
function renderCompareTray(){
 const tray=$('#compareTray');
 if(!tray)return;
 const items=compareIds.map(id=>byId.get(id)).filter(Boolean);
 if(!items.length){tray.hidden=true;tray.innerHTML='';return}
 tray.hidden=false;
 tray.innerHTML=
  '<div class="cmp-tray-items">'
   +items.map(w=>'<span class="cmp-tray-chip"><span>'+esc(w.name)+'</span><button type="button" data-tray-remove="'+esc(w.id)+'" aria-label="제거">×</button></span>').join('')
  +'</div>'
  +'<div class="cmp-tray-actions">'
   +'<button type="button" class="cmp-tray-clear" id="cmpTrayClear">비우기</button>'
   +'<button type="button" class="cmp-tray-go" id="cmpTrayGo"'+(items.length<2?' disabled':'')+'>비교하기 ('+items.length+'/3)</button>'
  +'</div>';
}
function openCompareModal(){
 const items=compareIds.map(id=>byId.get(id)).filter(Boolean);
 if(items.length<2){showToast('2병 이상 담아야 비교할 수 있습니다.',{type:'warn',duration:2400});return}
 const dlg=$('#compareDialog'),host=$('#compareHost');
 $('#compareDialogTitle').textContent='술 나란히 비교 ('+items.length+'병)';
 host.innerHTML=renderCompareModalBody(items,{
  img,
  money,
  effectivePrice,
  parseVolumeMl,
  value,
  stockLabel:w=>stockLabels[stock(w)[0]],
  historyMap,
  userProfile:userTasteProfile,
  bunkerTaste,
  liquorProfile,
 });
 if(!dlg.open)dlg.showModal();
 host.scrollTop=0;
}
$('#compareTray')?.addEventListener('click',e=>{
 const rem=e.target.closest('[data-tray-remove]');
 if(rem){toggleCompareId(rem.dataset.trayRemove);render();if($('#detail').open&&active)detail(active);return}
 if(e.target.closest('#cmpTrayClear')){compareIds=[];render();if($('#detail').open&&active)detail(active);return}
 if(e.target.closest('#cmpTrayGo'))openCompareModal();
});
$('#compareHost')?.addEventListener('click',e=>{
 const rem=e.target.closest('[data-cmp-remove]');
 if(rem){
  toggleCompareId(rem.dataset.cmpRemove);
  render();
  if(compareIds.length<2)$('#compareDialog').close();
  else openCompareModal();
  return;
 }
 const openBtn=e.target.closest('[data-cmp-open]');
 if(openBtn){
  const w=byId.get(openBtn.dataset.cmpOpen);
  if(w){$('#compareDialog').close();openWine(w)}
 }
});
$('#cellarDashboard')?.addEventListener('click',e=>{
 if(e.target.closest('#wishSaleToggle')){saleOnly=!saleOnly;page=0;render()}
});
function handleWishToggle(id){
 const added=toggleWishlistItem(id);
 wishlistSet=getWishlistSet();
 render();
 if($('#detail').open&&active&&String(active.id)===String(id))detail(active);
 showToast(added?'❤️ 찜한 술 리스트에 담았습니다.':'찜 목록에서 제거했습니다.',{type:'info',duration:2000});
 scheduleAutoDriveSync();
}
$('#grid').onclick=e=>{
 const rBtn=e.target.closest('[data-radar-toggle]');
 if(rBtn){
  e.stopPropagation();
  const card=rBtn.closest('.card');
  if(card){
   const next=!card.classList.contains('is-radar-open');
   for(const c of $('#grid').querySelectorAll('.card.is-radar-open'))c.classList.remove('is-radar-open');
   card.classList.toggle('is-radar-open',next);
  }
  return;
 }
 const wBtn=e.target.closest('[data-wish-toggle]');
 if(wBtn){e.stopPropagation();handleWishToggle(wBtn.dataset.wishToggle);return}
 const cBtn=e.target.closest('[data-cmp-toggle]');
 if(cBtn){e.stopPropagation();toggleCompareId(cBtn.dataset.cmpToggle);render();return}
 const b=e.target.closest('[data-i]');
 if(b)openWine(list[page*pageSize+Number(b.dataset.i)]);
};
$('#grid').onkeydown=e=>{
 if((e.key==='Enter'||e.key===' ')&&e.target.classList.contains('card')){
  e.preventDefault();
  openWine(list[page*pageSize+Number(e.target.dataset.i)]);
 }
};
$('#sourceTabs').onclick=e=>{if(e.target.dataset.tab){tab=e.target.dataset.tab;page=0;$('#type').value='';render()}};
$('.filters').oninput=e=>{
 if(e?.target?.id==='sort'&&e.target.value==='taste'&&(!userTasteProfile||userTasteProfile.totalNotes===0)){
  showToast('시음 노트를 1건 이상 기록하면 내가 좋아하는 맛순으로 정렬됩니다.',{type:'info',duration:3000});
 }
 page=0;render();
};
$('#saleOnly').onclick=()=>{saleOnly=!saleOnly;page=0;render()};
function openFlavorModal(){
 const allowSwitch=category==='all'||category==='journal'||category==='etc'||category==='beer';
 const initProf=currentFlavorProfile();
 openFlavorSearchDialog($('#flavorDialog'),$('#flavorHost'),{
  initialProfile:initProf,
  allowProfileSwitch:allowSwitch,
  filter:flavorFilters[initProf],
  getCandidates:()=>getBaseFilteredPool(),
  historyMap,
  onApply:nextFilter=>{
   activeFlavorProfile=nextFilter.profileId;
   flavorFilters[nextFilter.profileId]=nextFilter;
   const cnt=countActiveCriteria(nextFilter);
   if(cnt>0&&$('#sort').value==='recommend')$('#sort').value='match';
   else if(cnt===0&&$('#sort').value==='match')$('#sort').value='recommend';
   page=0;
   render();
  },
 });
}
$('#flavorFilterBtn').onclick=openFlavorModal;
$('#activeFlavorBar').onclick=e=>{
 const cur=currentFlavorFilter();
 const aBtn=e.target.closest('[data-afb-aroma]');
 if(aBtn){delete cur.aromas[aBtn.dataset.afbAroma];page=0;render();return}
 const xBtn=e.target.closest('[data-afb-axis]');
 if(xBtn){delete cur.taste[xBtn.dataset.afbAxis];page=0;render();return}
 const exBtn=e.target.closest('[data-afb-extra]');
 if(exBtn){
  if(exBtn.dataset.afbExtra==='rating')cur.minRating=0;
  if(exBtn.dataset.afbExtra==='abv'){cur.minAbv='';cur.maxAbv=''}
  page=0;render();return;
 }
 if(e.target.closest('#afbEditBtn')){openFlavorModal();return}
 if(e.target.closest('#afbClearBtn')){
  const pid=currentFlavorProfile();
  flavorFilters[pid]=createEmptyFlavorFilter(pid);
  if($('#sort').value==='match')$('#sort').value='recommend';
  page=0;render();
 }
};
$('#pageSize').onchange=e=>{
 const next=Number(e.target.value);
 if(!VALID_SIZES.includes(next))return;
 const firstIdx=page*pageSize;
 pageSize=next;
 safeSet(PAGE_SIZE_KEY,String(pageSize));
 page=Math.floor(firstIdx/pageSize);
 render();
};
function goPage(nextPage,scrollTop=false){
 const clamped=Math.max(0,Math.min(maxPage-1,nextPage));
 if(clamped===page)return;
 page=clamped;
 render();
 if(scrollTop)$('.list-bar').scrollIntoView({behavior:'smooth',block:'start'});
}
function bindPager(el,scrollTop){
 el.onclick=e=>{
  const btn=e.target.closest('[data-page]');
  if(!btn)return;
  const act=btn.dataset.page;
  if(act==='first')goPage(0,scrollTop);
  else if(act==='prev')goPage(page-1,scrollTop);
  else if(act==='next')goPage(page+1,scrollTop);
  else if(act==='last')goPage(maxPage-1,scrollTop);
 };
 el.onchange=e=>{
  if(!e.target.classList.contains('page-input'))return;
  const num=Number(e.target.value);
  if(Number.isFinite(num))goPage(Math.round(num)-1,scrollTop);
  else e.target.value=String(page+1);
 };
 el.onkeydown=e=>{
  if(e.key==='Enter'&&e.target.classList.contains('page-input')){e.preventDefault();e.target.blur()}
 };
}
bindPager($('#pagerTop'),false);
bindPager($('#pager'),true);
window.addEventListener('keydown',e=>{
 if(e.altKey||e.ctrlKey||e.metaKey||$('#detail').open||$('#sync').open||$('#tastingDialog').open)return;
 const tag=document.activeElement?.tagName;
 if(tag==='INPUT'||tag==='TEXTAREA'||tag==='SELECT')return;
 if(e.key==='ArrowLeft')goPage(page-1,false);
 else if(e.key==='ArrowRight')goPage(page+1,false);
});
function itemCode(w){
 if(w.itemTp==='LIQUOR')return String(w.id).replace(/^liquor-/,'');
 if(w.source==='official')return String(w.id).replace(/^official-/,'');
 try{
  const u=new URL(w.url||'');
  if(u.hostname==='www.bottlebunker.co.kr'&&u.pathname==='/product'){
   const c=u.searchParams.get('item_cd');
   if(c&&/^\d+$/.test(c))return c;
  }
 }catch{}
 return null;
}
function liquorProfile(w){
 if(w.itemTp!=='LIQUOR')return null;
 if(w.liquorProfile)return w.liquorProfile;
 const code=itemCode(w);
 const raw=code&&window.LIQUOR_TASTE?.[code];
 if(!raw)return null;
 return {
  aromas:raw.a||'',
  tastes:raw.t||'',
  finishes:raw.f||'',
  country:raw.c||'',
  region:raw.r||'',
  alc:raw.alc||'',
  vol:raw.vol||'',
  sake:Boolean(raw.sake),
  ricePr:raw.rp??null,
  smv:raw.smv??null,
  acidity:raw.ac||'',
  dist:raw.dist||'',
  desc:raw.desc||'',
 };
}
function renderLiquorProfile(w){
 const lp=liquorProfile(w);
 if(!lp)return '';
 const rows=[
  ['Nose · 향',lp.aromas,'nose'],
  ['Palate · 맛',lp.tastes,'palate'],
  ['Finish · 여운',lp.finishes,'finish'],
 ].filter(r=>r[1]);
 const stageHtml=rows.length?'<div class="lq-stages">'+rows.map(([label,text,cls])=>{
  const tags=text.split(',').map(s=>s.trim()).filter(Boolean).map(t=>'<span class="lq-tag '+cls+'">'+esc(t)+'</span>').join('');
  return '<div class="lq-stage"><strong>'+label+'</strong><div class="lq-tags">'+tags+'</div></div>';
 }).join('')+'</div>':'';
 const sakeSpecs=lp.sake?[
  lp.ricePr!=null?'정미보합 '+lp.ricePr+'%':'',
  lp.smv!=null?'일본주도 '+(lp.smv>0?'+'+lp.smv:lp.smv):'',
  lp.alc?'도수 '+lp.alc+'%':'',
  lp.vol?lp.vol+'ml':'',
 ].filter(Boolean):[];
 const sakeHtml=sakeSpecs.length?'<div class="lq-sake-specs">'+sakeSpecs.map(s=>'<span class="bb-tag">'+esc(s)+'</span>').join('')+'</div>':'';
 const distHtml=(lp.dist||lp.desc)?'<div class="lq-dist">'+(lp.dist?'<strong>증류소 · 양조장: '+esc(lp.dist)+'</strong>':'')+(lp.desc?'<p class="bb-note">'+esc(lp.desc)+'</p>':'')+'</div>':'';
 if(!stageHtml&&!sakeHtml&&!distHtml)return '';
 return '<section class="bb-profile lq-profile"><div class="bb-head"><strong>보틀벙커 공식 테이스팅 프로필</strong><small>Nose · Palate · Finish</small></div>'+stageHtml+sakeHtml+distHtml+'</section>';
}
function bunkerTaste(w){
 if(w.bunkerTaste)return w.bunkerTaste;
 const code=itemCode(w);
 return code?parseTasteRaw(window.TASTE?.[code]):null;
}
function renderBunkerTaste(w){
 const t=bunkerTaste(w);
 const noteText=w.notes||t?.note||'';
 const axes=[
  ['당도',t?.sugar,'드라이','달콤'],
  ['산도',t?.acidity,'낮음','높음'],
  ['타닌',t?.tannin,'낮음','높음'],
  ['바디',t?.body,'라이트','풀'],
 ];
 const hasScores=axes.some(a=>a[1]>=1&&a[1]<=5);
 const pairings=(t?.pairings||'').split(',').map(s=>s.trim()).filter(Boolean);
 if(!hasScores&&!pairings.length&&!noteText)return '';
 const meters=hasScores?'<div class="bb-meters">'+axes.map(([label,val,low,high])=>{
  const score=Number(val)||0;
  const dots=[1,2,3,4,5].map(i=>'<i class="bb-dot '+(i<=score?'on':'')+'"></i>').join('');
  return '<div class="bb-row"><strong>'+label+'</strong><span class="bb-pole low">'+low+'</span><span class="bb-dots" aria-label="'+label+' '+(score?score+'/5':'미제공')+'">'+dots+'</span><span class="bb-pole high">'+high+'</span><span class="bb-val">'+(score?score+'/5':'—')+'</span></div>';
 }).join('')+'</div>':'';
 const pairingHtml=pairings.length?'<div class="bb-pairings"><small>추천 페어링</small><div class="bb-tags">'+pairings.map(p=>'<span class="bb-tag">'+esc(p)+'</span>').join('')+'</div></div>':'';
 const noteHtml=noteText?'<p class="bb-note">'+esc(noteText)+'</p>':'';
 return '<section class="bb-profile"><div class="bb-head"><strong>보틀벙커 공식 맛 평가</strong>'+(hasScores?'<small>1~5단계</small>':'')+'</div>'+meters+pairingHtml+noteHtml+'</section>';
}
async function openWine(w){
 detail(w);
 const code=itemCode(w);
 const hasProfile=w.itemTp==='LIQUOR'?Boolean(liquorProfile(w)):Boolean(bunkerTaste(w));
 if((w.tasteFetched||hasProfile)||!code||!['localhost','127.0.0.1'].includes(location.hostname))return;
 w.tasteFetched=true;
 try{
  const res=await fetchWithTimeout('/wine-detail?id='+encodeURIComponent(w.id)+'&item_cd='+encodeURIComponent(code),{},{timeoutMs:6000});
  if(!res.ok)return;
  const extra=await res.json();
  if(extra.liquorProfile)w.liquorProfile=extra.liquorProfile;
  if(extra.liquorRating&&extra.liquorRating.rating>0){
   w.rating=extra.liquorRating.rating;
   w.ratingCount=extra.liquorRating.count||0;
   w.ratingUrl=extra.liquorRating.url||null;
   w.ratingMatchedName=extra.liquorRating.name||'';
   w.ratingSource='데일리샷';
  }
  if(extra.bunkerTaste)w.bunkerTaste=extra.bunkerTaste;
  if(!w.notes&&extra.bunkerTaste?.note)w.notes=extra.bunkerTaste.note;
  if(!w.region&&extra.region)w.region=extra.region;
  if(!w.grapes&&extra.grapes)w.grapes=extra.grapes;
  if(!w.vintage&&extra.vintage)w.vintage=extra.vintage;
  if(!w.alc&&extra.alc)w.alc=extra.alc;
  if(active===w&&$('#detail').open)detail(w);
 }catch{/* Offline catalog stays available */}
}
function openTastingPopup(w,editingNote=null){
 const dlg=$('#tastingDialog');
 const host=$('#tastingHost');
 const t=bunkerTaste(w);
 const lp=liquorProfile(w);
 const officialPairings=(t?.pairings||'').split(',').map(s=>s.trim()).filter(Boolean);
 $('#tastingDialogTitle').textContent=(editingNote?'시음 노트 수정':'시음 노트 작성')+' · '+w.name;
 mountTastingSheet(host,{
  wine:w,
  nextNumber:notes.length+1,
  initialNote:editingNote,
  officialPairings,
  officialProfile:lp,
  onSubmit:async entry=>{
   await save(entry);
   dlg.close();
   notes=await loadNotesSafe();
   profile();
   render();
   if($('#detail').open&&active===w)detail(w);
   showToast('시음 기록이 저장되었습니다.',{type:'info',duration:2500});
   scheduleAutoDriveSync();
  },
  onCancel:()=>dlg.close()
 });
 if(!dlg.open)dlg.showModal();
 dlg.scrollTop=0;
 host.scrollTop=0;
}
$('#tastingDialog').onclose=()=>{$('#tastingHost').innerHTML=''};
function renderExtractedFlavorBox(w,personalNotes){
 const merged=getMergedFlavor(w,personalNotes,true);
 if(!merged||!merged.aromas.size)return '';
 const sortedAromas=[...merged.aromas.entries()].sort((a,b)=>b[1].intensity-a[1].intensity);
 const srcLabel=merged.hasMine?'공식 · Vivino + 내 시음기록 태그':merged.quality>=3?'보틀벙커 + Vivino 커뮤니티 추출 향·강도':merged.quality>=2?'공식 설명 · Vivino 추출 향·강도':'주종·상품명 기반 추정 향';
 return '<section class="bb-taste fl-detail-box">'
  +'<div class="bb-head"><strong>추출된 향 태그 · 강도</strong><span>'+esc(srcLabel)+'</span></div>'
  +'<div class="fl-detail-tags">'
   +sortedAromas.slice(0,14).map(([name,info])=>'<span class="fl-dtag'+(info.intensity===3?' is-strong':'')+(info.mine?' is-mine':'')+'">'+esc(name)+' <i>'+intensityDots(info.intensity)+'</i></span>').join('')
  +'</div>'
 +'</section>';
}
function detail(w){
 const wasOpen=$('#detail').open;
 const prevId=active?.id;
 active=w;const entries=historyMap.get(String(w.id))||[];
 const detailTitleEl=$('#detailDialogTitle');
 if(detailTitleEl)detailTitleEl.textContent=w.name||'상품 상세';
 const sorted=entries.slice().sort((a,b)=>b.date.localeCompare(a.date));
 const isLiq=w.itemTp==='LIQUOR';
 const lp=isLiq?liquorProfile(w):null;
 const vol=parseVolumeMl(w);
 const effPrice=effectivePrice(w);
 const stdVol=isLiq?700:750;
 const grapeInfo=!isLiq?classifyGrapes(w.grapes,(w.name||'')+' '+(w.en||'')):null;
 const grapeDisplay=w.grapes?(grapeInfo?w.grapes+' ('+grapeInfo.label+')':w.grapes):null;
 const saleFacts=w.discountPct>=1
  ?{'정가':money(w.basePrice),'할인가':money(w.price)+' (-'+w.discountPct+'%)'+(w.saleUntil?' · ~'+w.saleUntil+'까지':''),'할인 감지일':w.saleSince||null}
  :{};
 const baseVal=value(w);
 const recBonus=Math.round(getTasteBonus(w).bonus);
 const recScore=Math.round(rec(w));
 const recDisplay=userTasteProfile?.totalNotes>0&&recBonus!==0
  ?recScore+' (가성비 '+(baseVal??85)+' '+(recBonus>0?'+ ':'- ')+'취향 '+Math.abs(recBonus)+')'
  :String(recScore);
 const facts=isLiq
  ?{'보틀벙커 재고':scope(w)+' · '+stockLabels[stock(w)[0]],'재고 확인 시각':checkedTime(w),...saleFacts,'주종':w.kind,'국가':lp?.country||w.country,'증류소 · 양조장':lp?.dist,'알코올 도수':lp?.alc?lp.alc+'%':null,'용량':vol?vol+'ml':null,...(effPrice&&effPrice!==Number(w.price)?{'700ml 환산가':money(effPrice)}:{}),'데일리샷 평점':w.rating?Number(w.rating).toFixed(1)+' / 5 · '+Number(w.ratingCount||0).toLocaleString()+'건 (신뢰도 보정 '+adjustedLiquorRating(w.rating,w.ratingCount).toFixed(2)+')':'동일 상품 평점 미확인','매칭 상품명':w.ratingMatchedName||null,'가성비 지수':baseVal,'취향 추천 지수':recDisplay,...(lp?.sake?{'정미보합률':lp.ricePr!=null?lp.ricePr+'%':null,'일본주도 (SMV)':lp.smv!=null?(lp.smv>0?'+'+lp.smv:String(lp.smv)):null}:{}) }
  :{'보틀벙커 재고':scope(w)+' · '+stockLabels[stock(w)[0]],'재고 확인 시각':checkedTime(w),...saleFacts,'생산국':w.country,'생산지역':w.region,'생산자':w.producer,'품종 · 비율':grapeDisplay,'빈티지':w.vintage,'알코올 도수':w.alc?String(w.alc).replace(/%?$/,'%'):null,...(vol&&vol!==stdVol?{'용량':vol+'ml','750ml 환산가':money(effPrice)}:{}),'비비노':w.rating ? Number(w.rating).toFixed(1)+' / 5'+(w.ratingCount?' · '+Number(w.ratingCount).toLocaleString()+'건':''):'동일 상품 평점 미확인','평점 출처':w.ratingSource,'평점 기준':w.ratingScope,'평점 기준일':w.ratingDate,'조회 결과':w.vivinoStatus,'데일리샷평점':w.other>0?w.other+' / 5 ('+(w.otherCount||0)+'건)':null,'가성비 지수':baseVal,'취향 추천 지수':recDisplay};
 const detailPriceHtml=w.discountPct>=1
  ?'<del class="detail-del">'+money(w.basePrice)+'</del> <strong>'+money(w.price)+'</strong> <span class="dc-badge">-'+w.discountPct+'%'+(w.saleUntil?' (~'+esc(w.saleUntil)+')':'')+'</span>'
  :'<strong>'+money(w.price)+'</strong>';
 const formulaHtml=isLiq
  ?'<details><summary>지표 계산 방식 (가성비 + 베이지안 취향 보정)</summary>데일리샷 평점은 리뷰 수 기반 베이지안 보정(기본선 4.55 · 신뢰 가중 30건) 후 700ml 환산가 기대 평점(3만 원 4.65 · 5만 원 4.82 · 17만 원 4.90)과 비교해 가성비 지수(기준 100)를 계산합니다. 취향 추천 지수는 가성비 지수에 내 시음 기록의 향·맛 프로필·종류·국가 선호도(최대 -20~+22점, 기록 수 N/(N+5) 신뢰도 감쇠 및 개인 평균 별점 보정 적용)를 더해 산출합니다.</details>'
  :'<details><summary>지표 계산 방식 (가성비 + 베이지안 취향 보정)</summary>750ml 환산가 기준 기대 평점(15,000원 3.5점 · 28,000원 4.0점 · 35,000원 4.3점) 대비 비비노 0.1점 차이를 가성비 지수 10점으로 환산합니다(기준 100). 취향 추천 지수는 가성비 지수에 내 시음 기록의 향·5축 맛·품종·국가 선호도 보정값(최대 -20~+22점 ≈ 비비노 0.1~0.2점 수준)을 더하며, 소표본 편향을 막기 위해 기록 수 신뢰도 감쇠 N/(N+5)와 개인 평균 별점 보정을 적용합니다.</details>';
 const wideFactKeys=new Set(['재고 확인 시각','품종 · 비율','비비노','데일리샷 평점','매칭 상품명','증류소 · 양조장','할인가']);
 const detailEnHtml=w.en?'<span class="detail-en">'+esc(w.en)+'</span>':'';
 const wished=wishlistSet.has(String(w.id));
 const compared=compareIds.includes(String(w.id));
 const matchPct=userTasteProfile?.readyForMatch?computeTasteMatch(w,userTasteProfile,sorted):null;
 const matchBadgeHtml=matchPct!=null?'<span class="detail-match-badge'+(matchPct>=85?' is-high':'')+'">내 취향 '+matchPct+'% 일치</span>':'';
 $('#inside').innerHTML=
  '<div class="detail-hero">'
   +'<div class="mini">'+img(w)+'</div>'
   +'<div class="detail-title">'
    +'<small>'+esc(isLiq?'보틀벙커 공식 · '+(w.kind||'주류'):w.source==='official'?'공식 카탈로그':'데일리샷 잠실점 등재')+'</small>'
    +'<h2>'+esc(w.name)+'</h2>'
    +'<div class="detail-sub">'+detailEnHtml+'<span class="detail-price">'+detailPriceHtml+'</span></div>'
    +'<div class="detail-quick-actions">'
     +'<button type="button" class="dq-btn'+(wished?' active-wish':'')+'" id="detailWishBtn">'+(wished?'♥ 찜됨':'♡ 찜하기')+'</button>'
     +'<button type="button" class="dq-btn'+(compared?' active-cmp':'')+'" id="detailCmpBtn">'+(compared?'✓ 비교 중 ('+compareIds.length+'/3)':'⚖️ 비교 담기')+'</button>'
     +matchBadgeHtml
    +'</div>'
    +'<p class="detail-links"><a target="_blank" rel="noopener" href="'+esc(w.url)+'">'+(w.url.includes('/search?')?'보틀벙커에서 이름 검색':'보틀벙커 상품 보기')+' ↗</a> '+(w.ratingUrl?'<a target="_blank" rel="noopener" href="'+esc(w.ratingUrl)+'">'+(isLiq?'데일리샷 평점 출처':'평점 출처')+' ↗</a>':'')+'</p>'
   +'</div>'
  +'</div>'
  +'<section class="ts-journal-top">'
   +'<div class="ts-journal-head"><h3>'+(sorted.length?'나의 시음 기록 · '+sorted.length+'회':'아직 시음하지 않음')+'</h3><button type="button" class="ts-open-btn" id="openComposer">+ 시음 노트 작성</button></div>'
   +(sorted.length?'<div class="ts-saved-list" id="savedList">'+sorted.map(renderSavedNote).join('')+'</div>':'<p class="ts-empty-hint">버튼을 눌러 별점·향·맛을 클릭으로 간편하게 기록해 보세요.</p>')
  +'</section>'
  +(isLiq?renderLiquorProfile(w):renderBunkerTaste(w))
  +renderExtractedFlavorBox(w,sorted)
  +'<div class="facts">'+Object.entries(facts).map(([k,v])=>'<div'+(wideFactKeys.has(k)?' class="fact-wide"':'')+'><small>'+k+'</small><br>'+esc(show(v))+'</div>').join('')+'</div>'
  +formulaHtml;
 if(!wasOpen)$('#detail').showModal();
 if(!wasOpen||prevId!==w.id){$('#inside').scrollTop=0;$('#detail').scrollTop=0}
 $('#detailWishBtn').onclick=()=>handleWishToggle(w.id);
 $('#detailCmpBtn').onclick=()=>{toggleCompareId(w.id);render();detail(w)};
 $('#openComposer').onclick=()=>openTastingPopup(w,null);
 const savedList=$('#savedList');
 if(savedList){
  savedList.onclick=async e=>{
   const shareBtn=e.target.closest('[data-share-note]');
   if(shareBtn){
    const target=sorted.find(x=>x.id===shareBtn.dataset.shareNote);
    if(target){
     $('#shareDialogTitle').textContent='시음 공유 카드 · '+(target.name||w.name);
     openShareCardDialog($('#shareDialog'),$('#shareHost'),{note:target,wine:w,onToast:showToast});
    }
    return;
   }
   const editBtn=e.target.closest('[data-edit-note]');
   if(editBtn){const target=sorted.find(x=>x.id===editBtn.dataset.editNote);if(target)openTastingPopup(w,target);return}
   const delBtn=e.target.closest('[data-delete-note]');
   if(delBtn){
    if(!confirm('이 시음 기록을 삭제할까요?'))return;
    try{
     await remove(delBtn.dataset.deleteNote);
     notes=await loadNotesSafe();
     profile();render();detail(w);
     showToast('시음 기록을 삭제했습니다.',{type:'info',duration:2400});
     scheduleAutoDriveSync();
    }catch(err){
     showToast('삭제 실패 · '+friendlyError(err),{type:'error',duration:5000});
    }
   }
  };
 }
}
for(const b of document.querySelectorAll('.close'))b.onclick=()=>b.closest('dialog').close();
let autoSyncTimer=null,periodicSyncTimer=null,autoSyncBusy=false,pendingSaveResync=false,lastBgSyncAt=0;
function updateSyncHeaderBtn(stateText=''){
 const btn=$('#syncOpen');
 if(!btn)return;
 if(stateText){
  btn.textContent=stateText;
  btn.classList.add('is-synced');
  btn.classList.remove('is-expired');
  return;
 }
 if(isDriveConnected()){
  btn.textContent='☁️ 동기화됨';
  btn.classList.add('is-synced');
  btn.classList.remove('is-expired');
 }else if(wasDriveLinked()){
  btn.textContent='☁️ 재연결';
  btn.classList.remove('is-synced');
  btn.classList.add('is-expired');
 }else{
  btn.textContent='기기 동기화 ↗';
  btn.classList.remove('is-synced','is-expired');
 }
}
function notifySyncConflicts(res){
 if(!res?.conflicts)return;
 const first=res.conflictItems?.[0]?.name;
 const target=first?(res.conflicts>1?`"${first}" 외 ${res.conflicts-1}건`:`"${first}"`):`${res.conflicts}건`;
 showToast(`⚠️ 동기화 충돌 감지 (${target}) · 둘 다 잃지 않도록 [충돌 사본]으로 보존했습니다.`,{type:'warn',duration:7000});
}
async function runBackgroundDriveSync({reason='save',notifyIfPulled=false}={}){
 if(!isDriveConnected()){updateSyncHeaderBtn();return}
 if(typeof navigator!=='undefined'&&navigator.onLine===false)return;
 if(reason==='periodic'&&document.visibilityState==='hidden')return;
 if(reason==='resume'&&Date.now()-lastBgSyncAt<30_000)return;
 if(autoSyncBusy){
  if(reason==='save')pendingSaveResync=true;
  return;
 }
 autoSyncBusy=true;
 updateSyncHeaderBtn('☁️ 동기화 중…');
 try{
  const res=await syncGoogleDrive(getSavedClientId(),()=>{},{silent:true});
  lastBgSyncAt=Date.now();
  if(res?.changed){
   notes=await loadNotesSafe();
   profile();render();
   if($('#detail').open&&active&&!$('#tastingDialog').open)detail(active);
   if(res.conflicts>0){
    notifySyncConflicts(res);
   }else if(notifyIfPulled&&(res.pulled>0||res.deleted>0)){
    const bits=[];
    if(res.pulled)bits.push('받음 '+res.pulled+'건');
    if(res.deleted)bits.push('삭제 '+res.deleted+'건');
    showToast('☁️ 다른 기기 변경사항 반영 ('+bits.join(' · ')+')',{type:'info',duration:3200});
   }
  }
 }catch(err){
  if(reason==='save'){
   showToast('Google 자동 동기화 지연 · '+friendlyError(err),{type:'warn',duration:4500});
  }
 }finally{
  autoSyncBusy=false;
  updateSyncHeaderBtn();
  if($('#sync')?.open)updateDriveUi();
  if(pendingSaveResync){
   pendingSaveResync=false;
   scheduleAutoDriveSync();
  }
 }
}
function scheduleAutoDriveSync(){
 if(!isDriveConnected()||typeof navigator!=='undefined'&&navigator.onLine===false)return;
 clearTimeout(autoSyncTimer);
 autoSyncTimer=setTimeout(()=>runBackgroundDriveSync({reason:'save',notifyIfPulled:false}),700);
}
periodicSyncTimer=setInterval(()=>runBackgroundDriveSync({reason:'periodic',notifyIfPulled:true}),5*60*1000);
setInterval(()=>updateSyncHeaderBtn(),60_000);
document.addEventListener('visibilitychange',()=>{
 if(document.visibilityState==='visible'){
  updateSyncHeaderBtn();
  runBackgroundDriveSync({reason:'resume',notifyIfPulled:true});
 }
});
window.addEventListener('online',()=>{
 runBackgroundDriveSync({reason:'resume',notifyIfPulled:true});
});
function updateDriveUi(){
 const field=$('#gdriveClientField'),inp=$('#gdriveForm').elements.clientId,disc=$('#gdriveDisconnect'),guide=$('#gdriveGuide'),meta=$('#gdriveMeta'),syncBtn=$('#gdriveSyncBtn');
 if(DEFAULT_GOOGLE_CLIENT_ID){
  field.hidden=true;inp.required=false;inp.value=DEFAULT_GOOGLE_CLIENT_ID;
  if(guide)guide.hidden=true;
 }else{
  field.hidden=false;inp.required=true;if(!inp.value)inp.value=getSavedClientId();
  if(guide)guide.hidden=false;
 }
 const connected=isDriveConnected();
 disc.hidden=!(connected||wasDriveLinked());
 if(syncBtn)syncBtn.textContent=connected?'지금 다시 동기화':wasDriveLinked()?'Google 드라이브 다시 연결 및 동기화':'Google로 연결 및 동기화';
 if(meta){
  const last=getLastDriveSync();
  const remMin=Math.max(1,Math.round(getTokenRemainingMs()/60000));
  if(connected){
   const formatted=last?new Date(last).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'}):'방금';
   meta.textContent='● 연결됨 (약 '+remMin+'분 유지 · 5분마다 자동) · 마지막 '+formatted;
   meta.hidden=false;
  }else if(last||wasDriveLinked()){
   const formatted=last?new Date(last).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'}):'이전 기록';
   meta.textContent='○ 이전 연결됨 · 다시 연결하면 자동 동기화 재개 (마지막 '+formatted+')';
   meta.hidden=false;
  }else{
   meta.hidden=true;
  }
 }
 updateSyncHeaderBtn();
}
updateSyncHeaderBtn();
for(const t of document.querySelectorAll('[data-sync-tab]')){
 t.onclick=()=>{
  const mode=t.dataset.syncTab;
  for(const b of document.querySelectorAll('[data-sync-tab]')){const on=b.dataset.syncTab===mode;b.classList.toggle('active',on);b.setAttribute('aria-selected',String(on))}
  $('#syncPanelGdrive').hidden=mode!=='gdrive';
  $('#syncPanelBackup').hidden=mode!=='backup';
  $('#syncPanelS3').hidden=mode!=='s3';
  $('#syncStatus').textContent='';
 };
}
$('#backupExportBtn')?.addEventListener('click',async()=>{
 const status=t=>$('#syncStatus').textContent=t;
 try{
  const payload=await exportBackupPayload();
  const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'});
  const url=URL.createObjectURL(blob);
  const a=document.createElement('a');
  a.href=url;
  a.download='cellarnote-backup-'+new Date(Date.now()+9*3600000).toISOString().slice(0,10)+'.json';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
  status('백업 파일 다운로드 완료 · 총 '+payload.entries.length+'건');
 }catch(err){
  status('백업 내보내기 실패 · '+friendlyError(err));
 }
});
$('#backupImportBtn')?.addEventListener('click',()=>$('#backupImportInput')?.click());
$('#backupImportInput')?.addEventListener('change',async e=>{
 const file=e.target.files?.[0];
 e.target.value='';
 if(!file)return;
 const status=t=>$('#syncStatus').textContent=t;
 status('백업 파일 읽는 중…');
 try{
  const text=await file.text();
  const res=await importBackupPayload(JSON.parse(text));
  notes=await loadNotesSafe();
  profile();render();
  status('복원 완료 · 추가 '+res.added+'건 / 갱신 '+res.updated+'건 (총 '+res.total+'건)');
  showToast('백업 파일에서 시음 기록을 불러왔습니다.',{type:'info',duration:3000});
  scheduleAutoDriveSync();
 }catch(err){
  status('불러오기 실패 · '+friendlyError(err));
 }
});
$('#syncOpen').onclick=()=>{updateDriveUi();$('#syncStatus').textContent='';$('#sync').showModal()};
$('#sync').onclose=()=>{for(const k of ['accessKeyId','secretAccessKey','sessionToken'])$('#cloud').elements[k].value=''};
$('#gdriveDisconnect').onclick=()=>{disconnectDrive();updateDriveUi();$('#syncStatus').textContent='Google 드라이브 연결을 해제했습니다.'};
$('#gdriveForm').onsubmit=async e=>{
 e.preventDefault();
 const b=$('#gdriveSyncBtn');b.disabled=true;
 const status=t=>$('#syncStatus').textContent=t;
 status('연결 준비 중…');
 try{
  const res=await syncGoogleDrive(e.target.elements.clientId.value,status);
  lastBgSyncAt=Date.now();
  status(res.message);
  notifySyncConflicts(res);
 }
 catch(err){status('동기화 실패 · '+friendlyError(err))}
 finally{
  try{notes=await loadNotesSafe();profile();render();updateDriveUi()}
  finally{b.disabled=false}
 }
};
$('#cloud').onsubmit=async e=>{
 e.preventDefault();
 const b=e.target.querySelector('button');b.disabled=true;
 const status=t=>$('#syncStatus').textContent=t;
 status('연결 중…');
 try{status(await syncEntries(Object.fromEntries(new FormData(e.target)),status))}
 catch(err){status('동기화 실패 · '+friendlyError(err))}
 finally{
  try{notes=await loadNotesSafe();profile();render()}
  finally{b.disabled=false}
 }
};
if(location.protocol==='https:'&&'serviceWorker' in navigator){navigator.serviceWorker.register('./sw.js').catch(()=>{})}
