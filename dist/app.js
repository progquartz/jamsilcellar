import {all,exportBackupPayload,importBackupPayload,remove,save,syncEntries} from './storage.js?v=20261229a';
import {
 DEFAULT_GOOGLE_CLIENT_ID,
 disconnectDrive,
 getLastDriveSync,
 getSavedClientId,
 getTokenRemainingMs,
 isDriveConnected,
 syncGoogleDrive,
 wasDriveLinked,
} from './gdrive.js?v=20261222e';
import {
 deleteSupabaseCloudData,
 getLastCloudSync,
 getSupabaseUser,
 initSupabaseAuth,
 isSupabaseSignedIn,
 signInWithGoogle,
 signOutSupabase,
 syncSupabaseCloud,
} from './supabase-sync.js?v=20261229a';
import {SHEET_PROFILES,classifyGrapes,mountTastingSheet,profileKeyForItem,renderSavedNote} from './tasting-sheet.js?v=20261216l';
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
 scoreSearchRelevance,
} from './search-filter.js?v=20261215s';
import {
 adjustCellarItemQty,
 buildUserTasteProfile,
 computeTasteBonus,
 computeTasteMatch,
 getCellarMap,
 getWishlistSavedPrice,
 getWishlistSet,
 renderTasteDashboard,
 setCellarItemQty,
 toggleWishlistItem,
} from './insights.js?v=20261228b';
import {getAromaColor,openShareCardDialog} from './share-card.js?v=20261215a';
import {computeBoostScore,createSearchOverlay,findDrinkBoostByCategory,findFoodBoostByKey,matchesDrinkBoost,resolveDrinkPairings} from './search-overlay.js?v=20261230a';
installGlobalErrorGuards();
const $=s=>document.querySelector(s), esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const data=[], money=n=>n>0?Number(n).toLocaleString('ko-KR')+'원':'가격 미확인';
const byId=new Map();
const stockDates={};
const dbLoadState={wave:0,totalWaves:3,done:false,error:false};
const loadedScripts=new Set();
function loadScriptAsync(src){
 if(loadedScripts.has(src))return Promise.resolve();
 return new Promise((resolve,reject)=>{
  const s=document.createElement('script');
  s.src=src;
  s.async=true;
  s.onload=()=>{loadedScripts.add(src);resolve()};
  s.onerror=()=>reject(new Error('Failed to load '+src));
  document.head.appendChild(s);
 });
}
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
function applyEffectiveOfferPricing(w){
 if(!Array.isArray(w._rawOffers)||!w._rawOffers.length)return;
 const activeOffs=excludeStoreOnly?w._rawOffers.filter(o=>o[5]!=='dailyshot-store'):w._rawOffers;
 if(activeOffs.length){
  w.offers=activeOffs;
  w.offerCount=activeOffs.length;
  const best=activeOffs[0];
  if(best&&best[1]>0){
   w.price=best[1];
   if(best[2]>best[1]){
    w.basePrice=best[2];
    w.discountPct=Math.round((1-best[1]/best[2])*100);
   }else{
    delete w.basePrice;
    delete w.discountPct;
   }
  }
 }else{
  w.offers=[];
  w.offerCount=0;
  w.price=w._origPrice;
  if(w._origBasePrice&&w._origDiscountPct){
   w.basePrice=w._origBasePrice;
   w.discountPct=w._origDiscountPct;
  }else{
   delete w.basePrice;
   delete w.discountPct;
  }
 }
 w._val=computeValue(w);
}
function syncActivePricesForMode(){
 for(const w of data){
  if(w._rawOffers)applyEffectiveOfferPricing(w);
 }
}
function applyOffers(w){
 if(w._origPrice===undefined){
  w._origPrice=w.price;
  w._origBasePrice=w.basePrice;
  w._origDiscountPct=w.discountPct;
 }
 const offs=window.OFFERS?.[w.id];
 if(!Array.isArray(offs)||!offs.length)return;
 w._rawOffers=offs;
 applyEffectiveOfferPricing(w);
}
function hydrateItem(w){
 applyLivePrice(w);
 applyOffers(w);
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
 delete w._val;
 w._val=computeValue(w);
 const checked=stock(w)[1];
 if(checked&&(!stockDates[w.source]||checked>stockDates[w.source]))stockDates[w.source]=checked;
}
function ingestCatalogItems(items){
 if(!Array.isArray(items)||!items.length)return 0;
 let added=0;
 for(const w of items){
  const key=String(w.id);
  if(byId.has(key))continue;
  hydrateItem(w);
  data.push(w);
  byId.set(key,w);
  added++;
 }
 return added;
}
function refreshExistingHydration(){
 for(const w of data)hydrateItem(w);
}
const CATEGORIES=[
 {id:'all',label:'전체 보기',icon:'🍾'},
 {id:'wine',label:'와인',icon:'🍷'},
 {id:'whisky',label:'위스키',icon:'🥃'},
 {id:'gin_vodka',label:'진 · 보드카',icon:'🍸'},
 {id:'rum_tequila',label:'럼 · 데킬라',icon:'🏝️'},
 {id:'brandy_liqueur',label:'브랜디 · 리큐르',icon:'🍹'},
 {id:'sake',label:'사케 · 중국술',icon:'🍶'},
 {id:'beer',label:'맥주 · 사이더',icon:'🍺'},
 {id:'korean',label:'전통주 · 우리술',icon:'🏺'},
 {id:'etc',label:'미니어쳐',icon:'🧪'},
];
function itemCategory(w){
 const raw=w?.category||'wine';
 const k=String(w?.kind||'').trim();
 if(raw==='spirits'){
  if(k==='진'||k==='보드카'||/진|보드카/.test(k))return 'gin_vodka';
  if(k==='럼'||k==='데킬라'||k==='메즈칼'||/럼|데킬라|테킬라|메즈칼/.test(k))return 'rum_tequila';
  return 'brandy_liqueur';
 }
 if(raw==='beer'){
  if(/증류주|발효주|약주|미드|전통주|소주|막걸리|청주|탁주/.test(k))return 'korean';
  return 'beer';
 }
 return raw;
}
let pageSize=24;
async function loadNotesSafe(){
 try{return await all()}
 catch(err){
  console.error('[CellarNote loadNotes]',err);
  showToast('저장된 시음 기록을 불러오지 못했습니다 · '+friendlyError(err),{type:'warn',duration:6000});
  return [];
 }
}
let notes=await loadNotesSafe(),category='all',tab='all',saleOnly=false,excludeStoreOnly=true,page=0,maxPage=1,visibleCount=pageSize,renderedCount=0,lastRenderCtx=null,list=[],active,historyMap,preferences;
let activeRecBoosts=[],boostScoreMap=new Map();
function renderRecBubbleBar(){
 const bar=$('#recBubbleBar');
 const inp=$('#search');
 if(inp){
  inp.placeholder=activeRecBoosts.length
   ?'조건 추가 또는 술 이름 검색...'
   :'술 이름, 향·맛(꿀향, 달달한), 음식으로 검색';
 }
 if(!bar)return;
 if(!activeRecBoosts.length){
  bar.hidden=true;
  bar.innerHTML='';
  return;
 }
 bar.hidden=false;
 bar.innerHTML=
  activeRecBoosts.map(b=>
   '<span class="rec-bubble rec-bubble--'+esc(b.type)+'">'
    +'<span>'+esc(b.badge||b.label)+'</span>'
    +'<button type="button" class="rec-bubble-x" data-remove-boost="'+esc(b.id)+'" aria-label="'+esc(b.badge||b.label)+' 해제">×</button>'
   +'</span>'
  ).join('')
  +'<button type="button" class="rec-bubble-add" data-add-boost="1">+ 조건 추가</button>'
  +(activeRecBoosts.length>=2?'<button type="button" class="rec-bubble-clear" data-clear-boosts="1">전체 해제</button>':'');
}
const isPersonalCat=c=>c==='journal'||c==='cellar'||c==='wishlist';
const personalState={
 q:'',
 cellarFilter:'all',
 cellarSort:'recent',
 journalFilter:'all',
 journalSort:'recent',
 wishFilter:'all',
 wishSort:'recent',
};
let lastPersonalHubMode='';
function renderPersonalHub(mode){
 const hub=$('#personalHub');
 if(!hub)return;
 const isPersonal=isPersonalCat(mode);
 const filtersEl=$('.filters');
 if(filtersEl)filtersEl.hidden=isPersonal;
 if(!isPersonal){
  hub.hidden=true;
  lastPersonalHubMode='';
  return;
 }
 hub.hidden=false;
 const cellarCnt=data.filter(w=>cellarMap.has(String(w.id))).length;
 const journalCnt=data.filter(w=>historyMap.has(String(w.id))).length;
 const wishCnt=data.filter(w=>wishlistSet.has(String(w.id))).length;
 const curSort=mode==='cellar'?personalState.cellarSort:mode==='journal'?personalState.journalSort:personalState.wishSort;
 const curChip=mode==='cellar'?personalState.cellarFilter:mode==='journal'?personalState.journalFilter:personalState.wishFilter;
 const sortOpts=mode==='cellar'
  ?[['recent','최근 추가순'],['qty','병 수 많은순'],['price','가격순']]
  :mode==='journal'
   ?[['recent','최근 시음순'],['rating','내 별점순']]
   :[['recent','최근 찜한순'],['discount','할인율순'],['price','가격 낮은순'],['value','가성비순']];
 const chipOpts=mode==='cellar'
  ?[['all','전체'],['wine','와인'],['whisky','위스키'],['etc','기타']]
  :mode==='journal'
   ?[['all','전체'],['4.5','★ 4.5+ 인생술'],['4.0','★ 4.0+']]
   :[['all','전체'],['sale','할인 중'],['drop','↘ 최근 최저가']];
 const existingInput=hub.querySelector('#pSearchInput');
 const keepFocus=existingInput&&document.activeElement===existingInput&&lastPersonalHubMode===mode;
 if(keepFocus){
  const cnts={cellar:cellarCnt,journal:journalCnt,wishlist:wishCnt};
  for(const t of hub.querySelectorAll('[data-p-tab]')){
   const b=t.querySelector('em');
   if(b)b.textContent=String(cnts[t.dataset.pTab]||0);
  }
  const clr=hub.querySelector('#pSearchClear');
  if(clr)clr.hidden=!personalState.q;
  return;
 }
 lastPersonalHubMode=mode;
 hub.innerHTML=
  '<div class="ph-tabs" role="tablist" aria-label="내 컬렉션 전환">'
   +'<button type="button" class="ph-tab'+(mode==='cellar'?' active':'')+'" data-p-tab="cellar" role="tab" aria-selected="'+(mode==='cellar')+'">가진 술 <em>'+cellarCnt+'</em></button>'
   +'<button type="button" class="ph-tab'+(mode==='journal'?' active':'')+'" data-p-tab="journal" role="tab" aria-selected="'+(mode==='journal')+'">마신 술 <em>'+journalCnt+'</em></button>'
   +'<button type="button" class="ph-tab'+(mode==='wishlist'?' active':'')+'" data-p-tab="wishlist" role="tab" aria-selected="'+(mode==='wishlist')+'">찜한 술 <em>'+wishCnt+'</em></button>'
  +'</div>'
  +'<div class="ph-row">'
   +'<div class="ph-search-wrap">'
    +'<svg class="ph-search-ico" viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="9" r="6"/><path d="M13.5 13.5L17 17"/></svg>'
    +'<input id="pSearchInput" type="search" value="'+esc(personalState.q)+'" placeholder="'+(mode==='journal'?'시음 기록·술 이름·메모 검색':'내 목록에서 이름·품종 검색')+'" autocomplete="off" aria-label="내 컬렉션 검색">'
    +'<button type="button" id="pSearchClear" class="ph-search-clear" aria-label="검색어 지우기"'+(personalState.q?'':' hidden')+'>×</button>'
   +'</div>'
   +'<select id="pSortSelect" class="ph-sort" aria-label="컬렉션 정렬">'
    +sortOpts.map(([v,lbl])=>'<option value="'+v+'"'+(curSort===v?' selected':'')+'>'+lbl+'</option>').join('')
   +'</select>'
  +'</div>'
  +'<div class="ph-chips">'
   +chipOpts.map(([v,lbl])=>'<button type="button" class="ph-chip'+(curChip===v?' active':'')+'" data-p-chip="'+v+'">'+lbl+'</button>').join('')
   +'<button type="button" class="ph-back-btn" data-p-catalog="1">← 카탈로그</button>'
  +'</div>';
}
function renderPersonalCardHtml(w,absIdx,mode){
 const myEntries=historyMap.get(String(w.id));
 const myQty=Number(cellarMap.get(String(w.id))?.qty||0);
 const wished=wishlistSet.has(String(w.id));
 const kindLabel=shortKindLabel(w);
 const topSub=esc(w.kind||w.type||'')+(w.country?' · '+esc(w.country):'');
 if(mode==='journal'){
  const sortedNotes=myEntries?[...myEntries].sort((a,b)=>String(b.date||'').localeCompare(String(a.date||''))):[];
  const latest=sortedNotes[0]||null;
  const latestRating=latest?.rating?Number(latest.rating):0;
  const dateStr=latest?.date?String(latest.date).slice(2,10).replace(/-/g,'.'):'';
  const memoText=(latest?.memo||latest?.note||latest?.comment||'').trim();
  const noteAromas=[];
  if(latest?.aromas&&typeof latest.aromas==='object'){
   for(const [k,v] of Object.entries(latest.aromas)){if(Number(v)>0)noteAromas.push(k)}
  }else if(Array.isArray(latest?.aromaTags)){
   for(const k of latest.aromaTags)noteAromas.push(k);
  }
  const mergedFlav=noteAromas.length?null:getMergedFlavor(w,myEntries||null,true);
  const showAromas=noteAromas.length?noteAromas.slice(0,3):(mergedFlav?.aromas?.size?[...mergedFlav.aromas.entries()].sort((a,b)=>b[1].intensity-a[1].intensity).slice(0,3).map(x=>x[0]):[]);
  const ratingBadge=latestRating>0?'<span class="pc-my-star">★ '+latestRating.toFixed(1)+'</span>':'<span class="pc-my-star is-unrated">기록됨</span>';
  const countPill=sortedNotes.length>1?'<span class="pc-repeat-pill">'+sortedNotes.length+'회</span>':'';
  return '<div class="card is-personal-card is-journal-card" data-i="'+absIdx+'" data-tone="'+kindToneKey(w)+'" tabindex="0" role="button">'
   +'<span class="photo">'
    +img(w)
    +ratingBadge
    +countPill
    +'<span class="card-radar-btn is-static">'+esc(kindLabel)+'</span>'
   +'</span>'
   +'<span class="body">'
    +'<small>'+topSub+(dateStr?' · '+esc(dateStr):'')+'</small>'
    +'<span class="card-title-row"><b>'+esc(w.name)+'</b></span>'
    +(memoText?'<p class="pc-memo">“'+esc(memoText)+'”</p>':'<p class="pc-memo is-empty">메모 없음 · 탭해서 기록 추가</p>')
    +(showAromas.length?'<span class="card-aroma-row">'+showAromas.map(a=>'<span class="card-aroma-chip"><i style="background:'+getAromaColor(a)+'"></i>'+esc(a)+'</span>').join('')+'</span>':'')
    +'<span class="pc-actions">'
     +'<button type="button" class="pc-act-btn is-primary" data-edit-latest-note="'+esc(w.id)+'">시음 수정</button>'
     +'<button type="button" class="pc-act-btn" data-quick-taste="'+esc(w.id)+'">+ 추가 기록</button>'
    +'</span>'
   +'</span>'
  +'</div>';
 }
 if(mode==='cellar'){
  const priceLine=w.price>0?'<span class="pc-price-sub">'+money(w.price)+(myQty>1?' · 총 '+money(w.price*myQty):'')+'</span>':'';
  return '<div class="card is-personal-card is-cellar-card" data-i="'+absIdx+'" data-tone="'+kindToneKey(w)+'" tabindex="0" role="button">'
   +'<span class="photo">'
    +img(w)
    +'<span class="card-owned-bookmark">'+myQty+'병 보유</span>'
    +'<span class="card-radar-btn is-static">'+esc(kindLabel)+'</span>'
   +'</span>'
   +'<span class="body">'
    +'<small>'+topSub+'</small>'
    +'<span class="card-title-row"><b>'+esc(w.name)+'</b></span>'
    +priceLine
    +'<span class="pc-cellar-ctrl">'
     +'<span class="pc-qty-stepper">'
      +'<button type="button" class="pc-qty-btn" data-cellar-step="-1" data-cellar-id="'+esc(w.id)+'" aria-label="1병 줄이기">−</button>'
      +'<strong>'+myQty+'병</strong>'
      +'<button type="button" class="pc-qty-btn" data-cellar-step="1" data-cellar-id="'+esc(w.id)+'" aria-label="1병 늘리기">+</button>'
     +'</span>'
     +'<button type="button" class="pc-act-btn is-primary" data-quick-taste="'+esc(w.id)+'">시음 기록</button>'
    +'</span>'
   +'</span>'
  +'</div>';
 }
 // mode === 'wishlist'
 const dropInfo=priceDropBadge(w);
 const dcPct=w.discountPct>=1?'<span class="dc-pct">'+w.discountPct+'%</span>':'';
 const priceHtml=w.discountPct>=1
  ?'<span class="price-sale">'+dcPct+'<strong>'+money(w.price)+'</strong>'+(w.regularPrice>w.price?'<del>'+money(w.regularPrice)+'</del>':'')+(dropInfo?'<span class="price-tag is-low">↘ 최저</span>':'<span class="price-tag is-deal">특가</span>')+'</span>'
  :'<span class="price-single"><strong>'+money(w.price)+'</strong>'+(dropInfo?'<span class="price-tag is-low">↘ 최저</span>':'')+'</span>';
 const valScore=value(w);
 return '<div class="card is-personal-card is-wish-card" data-i="'+absIdx+'" data-tone="'+kindToneKey(w)+'" tabindex="0" role="button">'
  +'<span class="photo">'
   +img(w)
   +(myQty>0?'<span class="card-owned-bookmark">'+myQty+'병 보유</span>':'')
   +'<button type="button" class="card-act-btn card-wish-btn active" data-wish-toggle="'+esc(w.id)+'" aria-pressed="true" aria-label="찜 해제">♥</button>'
   +'<span class="card-radar-btn is-static">'+esc(kindLabel)+'</span>'
  +'</span>'
  +'<span class="body">'
   +'<small>'+topSub+'</small>'
   +'<span class="card-title-row"><b>'+esc(w.name)+'</b></span>'
   +priceHtml
   +'<span class="pc-actions">'
    +'<button type="button" class="pc-act-btn is-primary" data-wish-buy="'+esc(w.id)+'">'+(myQty>0?'+ 1병 담기':'구매했어요')+'</button>'
    +(valScore!=null?'<span class="card-val-score">가성비 <b>'+Math.round(valScore)+'</b></span>':'')
   +'</span>'
  +'</span>'
 +'</div>';
}
function syncKindBoostForCategory(catId){
 const nonKind=activeRecBoosts.filter(b=>b.type!=='kind');
 const b=findDrinkBoostByCategory(catId);
 activeRecBoosts=b?[...nonKind,b]:nonKind;
 renderRecBubbleBar();
}
function addRecBoost(boost){
 if(!boost)return;
 const next=activeRecBoosts.filter(b=>{
  if(b.id===boost.id)return false;
  if(boost.type==='kind'&&b.type==='kind')return false;
  if(boost.type==='food'&&b.type==='food')return false;
  return true;
 });
 next.push(boost);
 activeRecBoosts=next;
 if(boost.type==='kind'&&boost.category&&!isPersonalCat(category)){
  if(CATEGORIES.some(c=>c.id===boost.category)){
   category=boost.category;
   const typeEl=$('#type');
   if(typeEl)typeEl.value='';
  }
 }
 renderRecBubbleBar();
}
function removeRecBoost(id){
 const removed=activeRecBoosts.find(b=>b.id===id);
 activeRecBoosts=activeRecBoosts.filter(b=>b.id!==id);
 if(removed?.type==='kind'&&!isPersonalCat(category)){
  category='all';
  const typeEl=$('#type');
  if(typeEl)typeEl.value='';
 }
 renderRecBubbleBar();
 page=0;visibleCount=pageSize;
 render();
}
function clearRecBoosts(){
 const hadKind=activeRecBoosts.some(b=>b.type==='kind');
 activeRecBoosts=[];
 if(hadKind&&!isPersonalCat(category)){
  category='all';
  const typeEl=$('#type');
  if(typeEl)typeEl.value='';
 }
 renderRecBubbleBar();
}
let isRestoringPopState=false,pendingDeepLinkWineId='',pendingDeepLinkType='';
const RECENT_KEY='cellarnote-recent-v1', RECENT_MAX=8;
function getRecentIds(){
 try{
  const raw=JSON.parse(safeGet(RECENT_KEY,'[]'));
  return Array.isArray(raw)?raw.map(String).filter(Boolean).slice(0,RECENT_MAX):[];
 }catch{return []}
}
let recentIds=getRecentIds();
let recentCollapsed=false;
function recordRecentItem(id){
 const key=String(id||'');
 if(!key)return;
 recentIds=[key,...recentIds.filter(x=>x!==key)].slice(0,RECENT_MAX);
 safeSet(RECENT_KEY,JSON.stringify(recentIds));
 renderRecentRail();
 renderSidebar();
}
function clearRecentItems(){
 recentIds=[];
 safeSet(RECENT_KEY,'[]');
 renderRecentRail();
 renderSidebar();
}
function ensureRecentRail(){
 let el=document.getElementById('recentRail');
 if(!el){
  el=document.createElement('aside');
  el.id='recentRail';
  el.className='recent-rail';
  el.setAttribute('aria-label','최근 본 술');
  document.body.appendChild(el);
  el.addEventListener('click',e=>{
   if(e.target.closest('[data-recent-toggle]')){
    recentCollapsed=!recentCollapsed;
    renderRecentRail();
    return;
   }
   if(e.target.closest('[data-recent-clear]')){
    clearRecentItems();
    return;
   }
   const openBtn=e.target.closest('[data-recent-open]');
   if(openBtn){
    const w=byId.get(openBtn.dataset.recentOpen);
    if(w)openWine(w);
   }
  });
 }
 return el;
}
function renderRecentRail(){
 const el=ensureRecentRail();
 const items=recentIds.map(id=>byId.get(id)).filter(Boolean);
 if(!items.length){
  el.hidden=true;
  el.innerHTML='';
  document.body.classList.remove('has-recent-rail');
  return;
 }
 el.hidden=false;
 document.body.classList.add('has-recent-rail');
 el.classList.toggle('is-collapsed',recentCollapsed);
 el.innerHTML=
  '<div class="rr-head">'
   +'<button type="button" class="rr-toggle" data-recent-toggle="1" aria-expanded="'+String(!recentCollapsed)+'">'
    +'<span class="rr-title">최근 본 술</span>'
    +'<span class="rr-cnt">'+items.length+'</span>'
   +'</button>'
   +(!recentCollapsed?'<button type="button" class="rr-clear" data-recent-clear="1" title="기록 비우기">비우기</button>':'')
  +'</div>'
  +(recentCollapsed?'':'<div class="rr-list">'
   +items.map(w=>'<button type="button" class="rr-item" data-recent-open="'+esc(w.id)+'" title="'+esc(w.name)+'">'
    +'<span class="rr-thumb">'+img(w)+'</span>'
    +'<span class="rr-info"><strong class="rr-name">'+esc(w.name)+'</strong><span class="rr-price">'+money(w.price)+'</span></span>'
   +'</button>').join('')
  +'</div>');
}
function buildAppUrl(extraWineId){
 const p=new URLSearchParams();
 if(category&&category!=='all')p.set('cat',category);
 if(tab&&tab!=='all')p.set('tab',tab);
 const q=$('#search')?.dataset.recBoost?'':($('#search')?.value.trim()||'');
 if(q)p.set('q',q);
 const tp=$('#type')?.value||'';
 if(tp)p.set('type',tp);
 const bg=$('#budget')?.value||'';
 if(bg)p.set('budget',bg);
 const st=$('#sort')?.value||'recommend';
 if(st&&st!=='recommend'&&st!=='relevance')p.set('sort',st);
 if(saleOnly)p.set('sale','1');
 if(!excludeStoreOnly)p.set('store','1');
 const wid=extraWineId!==undefined?extraWineId:($('#detail')?.open&&active?String(active.id):'');
 if(wid)p.set('wine',wid);
 const qs=p.toString();
 return location.pathname+(qs?'?'+qs:'');
}
function currentHistoryState(modalId='',wineId=''){
 return {
  cn:true,
  modal:modalId||'',
  wine:wineId||'',
  cat:category,
  tab,
  q:$('#search')?.value.trim()||'',
  type:$('#type')?.value||'',
  budget:$('#budget')?.value||'',
  sort:$('#sort')?.value||'recommend',
  sale:saleOnly,
  nostore:excludeStoreOnly,
 };
}
function hasPendingAuthCallback(){
 const h=String(location.hash||''),s=String(location.search||'');
 return /access_token=|refresh_token=|error_description=/.test(h)||/[?&](?:code|error)=/.test(s);
}
function syncAppHistory({push=false,modal='',wine=''}={}){
 if(isRestoringPopState||typeof history==='undefined'||hasPendingAuthCallback())return;
 const url=buildAppUrl(wine);
 const st=currentHistoryState(modal,wine);
 try{
  if(push)history.pushState(st,'',url);
  else history.replaceState(st,'',url);
 }catch{}
}
function restoreInitialUrlState(){
 const p=new URLSearchParams(location.search);
 const cat=p.get('cat');
 if(cat&&(isPersonalCat(cat)||CATEGORIES.some(c=>c.id===cat))){category=cat;syncKindBoostForCategory(category)}
 const tb=p.get('tab');
 if(tb&&['all','official','jamsil','dailyshot','dailyshot-store'].includes(tb))tab=tb;
 const q=p.get('q');
 if(q&&$('#search'))$('#search').value=q;
 const tp=p.get('type');
 if(tp)pendingDeepLinkType=tp;
 const bg=p.get('budget');
 if(bg&&$('#budget')){
  if(![...$('#budget').options].some(o=>o.value===bg)){
   const opt=document.createElement('option');
   opt.value=bg;opt.textContent=bg;
   $('#budget').appendChild(opt);
  }
  $('#budget').value=bg;
 }
 const st=p.get('sort');
 if(st&&$('#sort')&&[...$('#sort').options].some(o=>o.value===st))$('#sort').value=st;
 if(p.get('sale')==='1')saleOnly=true;
 if(p.get('store')==='1')excludeStoreOnly=false;
 else if(p.get('nostore')==='1')excludeStoreOnly=true;
 if(tab==='dailyshot-store')excludeStoreOnly=false;
 const wid=p.get('wine');
 if(wid)pendingDeepLinkWineId=wid;
 if(!hasPendingAuthCallback()){
  try{history.replaceState(currentHistoryState('',wid||''),'',buildAppUrl(wid||''))}catch{}
 }
}
function checkPendingDeepLink(){
 if(pendingDeepLinkType&&$('#type')&&[...$('#type').options].some(o=>o.value===pendingDeepLinkType)){
  $('#type').value=pendingDeepLinkType;
  pendingDeepLinkType='';
 }
 if(pendingDeepLinkWineId){
  const w=byId.get(pendingDeepLinkWineId);
  if(w){
   pendingDeepLinkWineId='';
   openWine(w,{fromHistory:true});
  }
 }
}
window.__CELLAR_GET_NOTES__=()=>notes;
const flavorFilters={};
let activeFlavorProfile='wine';
let lastMatchMap=new Map();
function currentFlavorProfile(){
 const typeVal=$('#type')?.value||'';
 if(typeVal){
  const byKind=profileKeyForItem({category,kind:typeVal});
  if(SHEET_PROFILES[byKind])return byKind;
 }
 if(category==='wine'||category==='whisky'||category==='sake'||category==='beer'||category==='korean')return category;
 if(category==='gin_vodka')return activeFlavorProfile==='gin'?'gin':'vodka';
 if(category==='rum_tequila')return activeFlavorProfile==='tequila'?'tequila':'rum';
 if(category==='brandy_liqueur')return activeFlavorProfile==='brandy'?'brandy':'liqueur';
 return SHEET_PROFILES[activeFlavorProfile]?activeFlavorProfile:'wine';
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
 const isPersonal=isPersonalCat(category),isAll=category==='all';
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
 const curType=$('#type')?.value||'';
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
function filterByChannel(arr,ch){
 if(ch==='official')return arr.filter(w=>w.source==='official'||w.offers?.some(o=>o[5]==='bottlebunker'));
 if(ch==='jamsil')return arr.filter(w=>w.source==='jamsil'||w.offers?.some(o=>o[5]==='jamsil'));
 if(ch==='dailyshot'){
  return arr.filter(w=>
   (w.source==='dailyshot'&&(w.pickupType==='nationwide'||w.pickupType==='delivery'||w.hasBothPickup))
   ||w.offers?.some(o=>o[5]==='dailyshot')
  );
 }
 if(ch==='dailyshot-store'){
  return arr.filter(w=>
   (w.source==='dailyshot'&&(w.pickupType==='store'||w.hasBothPickup))
   ||w.offers?.some(o=>o[5]==='dailyshot-store')
  );
 }
 return arr.filter(w=>w.source!=='jamsil');
}
function getCategoryPool(cat){
 if(cat==='journal')return data.filter(w=>historyMap.has(String(w.id)));
 if(cat==='cellar')return data.filter(w=>cellarMap.has(String(w.id)));
 if(cat==='wishlist')return data.filter(w=>wishlistSet.has(String(w.id)));
 if(cat==='all')return data.filter(w=>w.source!=='jamsil');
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
  if(lo>0&&p<lo)return false;
  if(hi>0&&p>hi)return false;
  return true;
 }
 const cap=Number(s)||0;
 return !cap||p<=cap;
}
function getBaseFilteredPool(){
 const query=$('#search').value.trim().toLowerCase(),budgetVal=$('#budget').value;
 const isPersonal=isPersonalCat(category);
 const catAll=getCategoryPool(category);
 const base=isPersonal?catAll:filterByChannel(catAll,tab);
 const inventory=isPersonal?'':'in';
 const compiledQuery=compileSearchQuery($('#search').value);
 const preQueryBase=base.filter(w=>(!inventory||stock(w)[0]===inventory)&&matchesBudget(w.price,budgetVal));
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
  btn.textContent=cnt?'향 · 맛 ('+cnt+')':'향 · 맛';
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
let cellarMap=getCellarMap();
let userTasteProfile=null;

let tasteBonusCache=new Map();
function profile(){
 historyMap=new Map();preferences=new Map();
 wishlistSet=getWishlistSet();
 cellarMap=getCellarMap();
 tasteBonusCache=new Map();
 for(const n of notes){const w=byId.get(n.wine);if(!w)continue;const arr=historyMap.get(n.wine)||[];arr.push(n);historyMap.set(n.wine,arr);
 for(const key of traits(w)){const [s,c]=preferences.get(key)||[0,0];preferences.set(key,[s+(Number(n.stars)-3),c+1])}}
 const combinedPosIds=[...new Set([...wishlistSet,...cellarMap.keys()])];
 userTasteProfile=buildUserTasteProfile(notes,byId,{wishlistIds:combinedPosIds});
}
let _latestSaleDateMs=0,_latestSaleDatePricesRef=null;
function getLatestSaleDateMs(){
 if(_latestSaleDatePricesRef===window.PRICES&&_latestSaleDateMs>0)return _latestSaleDateMs;
 _latestSaleDatePricesRef=window.PRICES||null;
 let maxMs=0;
 if(window.PRICES&&typeof window.PRICES==='object'){
  for(const k in window.PRICES){
   const d=window.PRICES[k]?.[2];
   if(d&&typeof d==='string'){
    const ms=Date.parse(d);
    if(Number.isFinite(ms)&&ms>maxMs)maxMs=ms;
   }
  }
 }
 _latestSaleDateMs=maxMs||Date.now();
 return _latestSaleDateMs;
}
function priceDropBadge(w){
 const pct=Number(w?.discountPct)||0;
 const cur=Number(w?.price)||0;
 const base=Number(w?.basePrice)||0;
 const diff=base>cur?base-cur:0;
 if(pct<15||diff<2000)return null;
 let isRecent=false;
 if(w?.saleSince){
  const ms=Date.parse(w.saleSince);
  if(Number.isFinite(ms)){
   const refMs=getLatestSaleDateMs();
   const days=(refMs-ms)/86400000;
   if(days>=-1&&days<=14)isRecent=true;
  }
 }
 if(isRecent){
  return {label:'최근 최저가',shortLabel:'최근 최저',diff,pct,isRecent:true,title:'최근 인하 감지 ('+esc(w.saleSince)+') · 정가 대비 -'+diff.toLocaleString('ko-KR')+'원'};
 }
 if(pct>=25&&diff>=5000){
  return {label:'특가 인하',shortLabel:'특가',diff,pct,isRecent:false,title:'정가 대비 -'+pct+'% (-'+diff.toLocaleString('ko-KR')+'원)'};
 }
 return null;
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
 beer:[4.71,0.023,0.24],
 etc:[4.65,0.035,0.18],
};
function liquorValueScore(w,ep){
 const cfg=LIQUOR_Z_CFG[w.category]||LIQUOR_Z_CFG.whisky;
 const p=Math.max(10000,Number(ep)||10000);
 const exp=Math.min(4.93,cfg[0]+cfg[1]*Math.log(p/10000));
 const rc=Math.max(0,Number(w.ratingCount)||0);
 const adj=(rc*Number(w.rating)+50*exp)/(rc+50);
 return Math.round(100+25*(adj-exp)/cfg[2]);
}
const VIVINO_RATING_KNOTS=[[3.800,10],[4.000,50],[4.298,90],[4.454,95],[4.600,99],[4.788,100]];
const DAILYSHOT_RATING_KNOTS=[[4.640,10],[4.707,50],[4.781,90],[4.817,95],[4.878,99],[4.969,100]];
function piecewiseNorm(x,knots){
 if(x<=knots[0][0]){
  const [x0,y0]=knots[0],[x1,y1]=knots[1];
  return Math.max(0,y0-(y1-y0)*(x0-x)/(x1-x0)*0.5);
 }
 for(let i=0;i<knots.length-1;i++){
  const [x0,y0]=knots[i],[x1,y1]=knots[i+1];
  if(x<=x1)return y0+(y1-y0)*(x-x0)/(x1-x0);
 }
 const [x0,y0]=knots[knots.length-2],[x1,y1]=knots[knots.length-1];
 return y1+(y1-y0)*(x-x1)/(x1-x0)*0.5;
}
function ratingSortVal(w){
 if(!(w.rating>0))return 0;
 const r=Number(w.rating);
 const rc=Math.max(0,Number(w.ratingCount)||0);
 const srcKey=ratingSourceKey(w);
 if(srcKey==='dailyshot'){
  const adj=(rc*r+40*4.70)/(rc+40);
  return piecewiseNorm(adj,DAILYSHOT_RATING_KNOTS);
 }
 const adj=(rc*r+25*4.00)/(rc+25);
 return piecewiseNorm(adj,VIVINO_RATING_KNOTS);
}
function parseVolumeMl(w){
 const directVol=Number(w.vol);
 if(directVol>=50&&directVol<=6000)return Math.round(directVol);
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
 const m2=txt.match(/\((200|300|350|375|500|700|720|750|1000|1500)\)/);
 if(m2)return Number(m2[1]);
 if(!isLiq){
  if(/하프|\bhalf\b/.test(txt))return 375;
  if(/매그넘|\bmagnum\b/.test(txt))return 1500;
  if(/피콜로|\bpiccolo\b/.test(txt))return 200;
 }
 return null;
}
const MULTIPACK_RE=/(\d+)\s*(캔|병|개입|입|팩|박스)|박스|묶음/;
function specialVolumeBadge(w){
 if(MULTIPACK_RE.test(String(w.name||'')))return null;
 const vol=parseVolumeMl(w);
 if(!vol)return null;
 const catId=w.category||'wine';
 const isLiq=w.itemTp==='LIQUOR';
 let kind=null;
 if(catId==='beer'){
  if(vol>=1000)kind='large';
 }else if(isLiq){
  if(vol<700)kind='small';
  else if(vol>=1000)kind='large';
 }else{
  if(vol<750)kind='small';
  else if(vol>750)kind='large';
 }
 if(!kind)return null;
 const label=vol>=1000?(Number((vol/1000).toFixed(2))+'L'):(vol+'ml');
 return {vol,kind,label};
}
function effectivePrice(w){
 const p=Number(w.price)||0;
 if(p<=0)return 0;
 if(MULTIPACK_RE.test(String(w.name||'')))return p;
 const std=w.itemTp==='LIQUOR'?700:750;
 const vol=parseVolumeMl(w);
 if(vol&&vol!==std){
  if(vol>std)return Math.round(p*Math.pow(std/vol,0.55));
  return Math.round(p*std/vol);
 }
 return p;
}
function priceAffordabilityPenalty(ep){
 if(!(ep>30000))return 0;
 return 7.5*Math.pow(Math.log(ep/30000),1.35);
}
function specialVolumePenalty(w){
 if(MULTIPACK_RE.test(String(w.name||'')))return 0;
 if((w.category||'')==='beer')return 0;
 const vol=parseVolumeMl(w);
 if(!vol)return 0;
 if(vol<500)return 14*Math.log(750/vol);
 if(vol>=1000)return 16*Math.log(vol/750);
 return 0;
}
function computeValue(w){
 if(!(w.rating>0&&w.price>0))return null;
 const ep=effectivePrice(w);
 const pen=priceAffordabilityPenalty(ep)+specialVolumePenalty(w);
 if(w.itemTp==='LIQUOR'||w.ratingSource==='데일리샷'){
  return Math.round(liquorValueScore(w,ep)-pen);
 }
 const exp=expected(ep);
 const effCount=Number(w.ratingCount)>0?Number(w.ratingCount):15;
 const adj=(effCount*Number(w.rating)+30*exp)/(effCount+30);
 return Math.round(100+25*(adj-exp)/expectedStd(ep)-pen);
}
function value(w){
 if(w._val!==undefined)return w._val;
 w._val=computeValue(w);
 return w._val;
}
function rec(w){
 const base=value(w)??85;
 const {bonus}=getTasteBonus(w);
 return base+bonus;
}
const RATING_SOURCE_META={
 vivino:{
  cls:'is-vivino',
  label:'Vivino 평점',
  svg:'<svg viewBox="0 0 16 16" aria-hidden="true"><rect width="16" height="16" rx="4" fill="#8f1d2c"/><path d="M4.3 4.2h2l1.7 5.5 1.7-5.5h2L8.9 12H7.1L4.3 4.2z" fill="#fff"/></svg>',
 },
 dailyshot:{
  cls:'is-dailyshot',
  label:'데일리샷 평점',
  svg:'<svg viewBox="0 0 16 16" aria-hidden="true"><rect width="16" height="16" rx="4" fill="#e86f1c"/><path d="M4.6 4.2h3.4c2.3 0 3.7 1.4 3.7 3.8s-1.4 3.8-3.7 3.8H4.6V4.2zm1.8 1.5v4.6h1.5c1.3 0 2-.8 2-2.3s-.7-2.3-2-2.3H6.4z" fill="#fff"/></svg>',
 },
 cellar:{
  cls:'is-cellar',
  label:'Cellar Notes 자체 평점',
  svg:'<svg viewBox="0 0 16 16" aria-hidden="true"><rect width="16" height="16" rx="4" fill="#1f362c"/><path d="M5.2 3.8h5.6c0 2.6-1.1 4.1-2.8 4.1S5.2 6.4 5.2 3.8z" fill="#e6c373"/><path d="M8 7.9v3.6M5.8 11.7h4.4" stroke="#f5f2eb" stroke-width="1.4" stroke-linecap="round"/></svg>',
 },
};
function ratingSourceKey(w){
 const src=String(w?.ratingSource||'').toLowerCase();
 if(src.includes('vivino')||src.includes('비비노'))return 'vivino';
 if(src.includes('데일리샷')||src.includes('dailyshot'))return 'dailyshot';
 if(src.includes('cellar')||src.includes('자체'))return 'cellar';
 if(w?.itemTp==='LIQUOR')return 'dailyshot';
 return w?.ratingUrl&&String(w.ratingUrl).includes('vivino')?'vivino':'cellar';
}
function renderRatingSourceIcon(w){
 const meta=RATING_SOURCE_META[ratingSourceKey(w)]||RATING_SOURCE_META.cellar;
 return '<span class="rating-src-icon '+meta.cls+'" title="'+meta.label+'" aria-label="'+meta.label+'">'+meta.svg+'</span>';
}
function img(w){const u=String(w.img||'');return /^(https:\/\/|(?:\.\/)?(?:assets|images|thumbs)\/)/.test(u)?'<img loading="lazy" alt="" src="'+esc(u)+'">':'사진 미등록'}
const stockLabels={in:'재고 있음',out:'품절',unknown:'재고 미확인'};
function stock(w){
 if(w.source==='dailyshot')return ['in',null];
 const base=window.STOCK?.[w.id] ?? ['unknown',null];
 if(base[0]!=='in'&&w.offers?.some(o=>o[3]==='in'))return ['in',base[1]];
 return base;
}
function scope(w){
 if(w.source==='dailyshot')return w.pickupLabel||'데일리샷 픽업';
 return w.source==='official'?'전 지점 합산':'잠실점';
}
function checkedTime(w){
 const date=stock(w)[1];
 return date?new Date(date).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',hour12:false})+' (한국시간)':'미확인';
}
function renderSkeletonGrid(cnt=12){
 return Array.from({length:cnt},()=>'<div class="card is-skeleton" aria-hidden="true"><span class="photo"><span class="sk-bottle"></span></span><span class="body"><span class="sk-line is-xs"></span><span class="sk-line is-lg"></span><span class="sk-line is-md"></span><span class="sk-line is-sm"></span></span></div>').join('');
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
 const mobLabel=$('#mobileMenuLabel'),mobBtn=$('#mobileMenuBtn');
 if(mobLabel){
  mobLabel.textContent='내 컬렉션';
 }
 if(mobBtn){
  mobBtn.classList.toggle('is-active',isPersonalCat(category));
  mobBtn.setAttribute('aria-pressed',String(isPersonalCat(category)));
 }
 let wishSaleCnt=0;
 for(const id of wishlistSet){const w=byId.get(id);if(w&&w.discountPct>=1)wishSaleCnt++}
 let cellarBottles=0;
 for(const v of cellarMap.values())cellarBottles+=(Number(v?.qty)||0);
 const recentItems=recentIds.map(id=>byId.get(id)).filter(Boolean).slice(0,6);
 const isPersonalView=isPersonalCat(category);
 $('#sidebar').innerHTML=
  '<div class="sb-group sb-group--personal">'
   +'<div class="sb-title">MY CELLAR</div>'
   +(isPersonalView
    ?'<button type="button" class="sb-item sb-item--mob-all" data-cat="all">'
      +'<span class="sb-name"><span>←</span>전체 술 둘러보기</span>'
     +'</button>'
    :'')
   +'<button type="button" class="sb-item '+(category==='journal'?'active':'')+'" data-cat="journal">'
    +'<span class="sb-name"><span>📝</span>내가 마신 술</span>'
    +'<span class="sb-badge">'+historyMap.size+'</span>'
   +'</button>'
   +'<button type="button" class="sb-item '+(category==='cellar'?'active':'')+'" data-cat="cellar">'
    +'<span class="sb-name"><span>🍾</span>내가 가진 술</span>'
    +'<span class="sb-badge">'+(cellarBottles?cellarBottles+'병':'0')+'</span>'
   +'</button>'
   +'<button type="button" class="sb-item '+(category==='wishlist'?'active':'')+'" data-cat="wishlist">'
    +'<span class="sb-name"><span>❤️</span>마셔보고 싶은 술'+(wishSaleCnt?' <em class="sb-sale-dot">할인 '+wishSaleCnt+'</em>':'')+'</span>'
    +'<span class="sb-badge">'+wishlistSet.size+'</span>'
   +'</button>'
  +'</div>'
  +(recentItems.length
   ?'<div class="sb-group sb-group--mob-recent">'
     +'<div class="sb-recent-head">'
      +'<span class="sb-title">최근 본 술</span>'
      +'<button type="button" class="sb-recent-clear" data-sb-recent-clear="1">비우기</button>'
     +'</div>'
     +'<div class="sb-recent-list">'
      +recentItems.map(w=>'<button type="button" class="sb-recent-item" data-sb-recent-open="'+esc(w.id)+'">'
       +'<span class="sb-recent-thumb">'+img(w)+'</span>'
       +'<span class="sb-recent-info"><strong>'+esc(w.name)+'</strong><span>'+money(w.price)+'</span></span>'
      +'</button>').join('')
     +'</div>'
    +'</div>'
   :'')
  +'<div class="sb-group sb-group--categories">'
   +'<div class="sb-title">종류별 둘러보기</div>'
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
let prevSortBeforeSearch='recommend';
let wasQueryActive=false;
function syncSearchSortMode(hasQuery){
 const sortEl=$('#sort');
 const relOpt=sortEl?.querySelector('option[value="relevance"]');
 if(!sortEl||!relOpt)return;
 if(hasQuery){
  relOpt.hidden=false;
  if(!wasQueryActive){
   if(sortEl.value!=='relevance')prevSortBeforeSearch=sortEl.value;
   sortEl.value='relevance';
  }
 }else{
  relOpt.hidden=true;
  if(sortEl.value==='relevance')sortEl.value=prevSortBeforeSearch||'recommend';
 }
 wasQueryActive=hasQuery;
}
const SHORT_KIND_MAP={
 '레드와인':'레드','레드':'레드',
 '화이트와인':'화이트','화이트':'화이트',
 '스파클링와인':'스파클','스파클링':'스파클',
 '내츄럴와인':'내츄럴','로제와인':'로제','로제':'로제',
 '주정강화와인':'강화','주정강화':'강화',
 '디저트와인':'디저트','디저트':'디저트',
 '오렌지와인':'오렌지','논알콜와인':'논알콜','논알콜':'논알콜',
 '와인선물세트':'세트',
 '싱글몰트위스키':'싱몰','싱글몰트':'싱몰',
 '블렌디드위스키':'블렌드',
 '버번위스키':'버번','아메리칸(버번)':'버번',
 '일본위스키':'위스키','라이':'라이',
 '리큐르':'리큐르','진':'진','럼':'럼','데킬라':'데킬라','메즈칼':'메즈칼',
 '보드카':'보드카','브랜디':'브랜디','버무스':'버무스','하이볼':'하이볼',
 '일본술':'사케','사케(청주)':'사케',
 '중국술':'백주','백주(고량주)':'백주',
 '라거':'라거','에일':'에일','사워':'사워','맥주':'맥주','사이더':'사이더','발포주':'발포주',
 '증류주':'소주','일본식 소주':'소주','발효주':'막걸리','약주':'약주','청주':'청주','우리술':'우리술','미드':'미드',
 '미니어쳐':'미니',
};
function shortKindLabel(w){
 const k=String(w?.kind||'').trim();
 if(SHORT_KIND_MAP[k])return SHORT_KIND_MAP[k];
 if(k)return k.slice(0,3);
 return w?.itemTp==='LIQUOR'?'주류':'와인';
}
function kindToneKey(w){
 const k=String(w?.kind||'').trim();
 if(k==='레드와인'||k==='레드')return 'red';
 if(k==='화이트와인'||k==='화이트')return 'white';
 if(k==='스파클링와인'||k==='스파클링')return 'sparkling';
 if(k==='로제와인'||k==='로제'||k==='오렌지와인'||k==='내츄럴와인')return 'rose';
 if(k==='주정강화와인'||k==='주정강화'||k==='디저트와인'||k==='디저트')return 'fortified';
 const pid=profileKeyForItem(w);
 if(pid==='wine')return 'red';
 return pid;
}
function renderCardHtml(w,absIdx,ctx){
 const {catMeta,isJournal,hasFlavorFilter}=ctx;
 const isLiq=w.itemTp==='LIQUOR';
 const kindLabel=w.kind||catMeta?.label||(isLiq?'주류':'와인');
 const originLabel=w.country&&w.country!=='미확인'?w.country:'';
 const topSub=esc(kindLabel)+(originLabel?' · '+esc(originLabel):'');
 const rSrcKey=w.rating?ratingSourceKey(w):'';
 const rSrcMeta=rSrcKey?RATING_SOURCE_META[rSrcKey]:null;
 const ratingStampHtml=w.rating
  ?'<span class="card-rating-stamp '+rSrcMeta.cls+'" title="'+rSrcMeta.label+(w.ratingCount?' · '+Number(w.ratingCount).toLocaleString()+'건':'')+'">'+renderRatingSourceIcon(w)+'<i>★</i> '+Number(w.rating).toFixed(1)+'</span>'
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
 const bestOff=w.offers?.[0];
 const isStoreBest=!excludeStoreOnly&&(tab==='dailyshot-store'
  ||(w.source==='dailyshot'&&w.pickupType==='store'&&!w.hasBothPickup)
  ||(bestOff&&bestOff[5]==='dailyshot-store'));
 let storeReg=w.storeRegion||'';
 if(!storeReg&&bestOff&&bestOff[5]==='dailyshot-store'){
  const m=String(bestOff[0]||'').match(/\(([^)]+)\)/);
  if(m)storeReg=m[1];
 }
 if(!storeReg&&tab==='dailyshot-store'&&w.offers){
  const so=w.offers.find(o=>o[5]==='dailyshot-store');
  const m=so&&String(so[0]||'').match(/\(([^)]+)\)/);
  if(m)storeReg=m[1];
 }
 const stShort=isStoreBest
  ?(storeReg?'매장 방문 필요 · '+storeReg:'매장 방문 필요')
  :(w.source==='dailyshot'?(w.pickupType==='delivery'?'택배배송':'전국픽업'):(stCode==='in'?(w.source==='jamsil'?'잠실 재고':'재고 있음'):stCode==='out'?'품절':'재고 미확인'));
 const ownedQty=Number(cellarMap.get(String(w.id))?.qty||0);
 const valG=valueGradeFromScore(valScore);
 const stClass=isStoreBest?'is-store':('is-'+stCode);
 const rightMetaHtml=latestMy
  ?'<span class="card-my-mini">★ '+Number(latestMy.stars||0).toFixed(1)+'</span>'
  :matchPct!=null&&matchPct>=75
   ?'<span class="card-match-pct'+(matchPct>=85?' is-high':'')+'">취향 '+matchPct+'%</span>'
   :(valG?'<span class="card-grade-pill '+valG.cls+'" title="'+esc(valG.label)+'">가성비 <em>'+valScore+'</em></span>':'');
 const ownedBookmarkHtml=ownedQty>0
  ?'<span class="card-owned-bookmark" title="내가 가진 술 · '+ownedQty+'병 보유">'+ownedQty+'병 보유</span>'
  :'';
 const botMetaHtml='<span class="card-meta-row"><span class="stock-dot '+stClass+'"><i></i>'+esc(stShort)+'</span>'+rightMetaHtml+'</span>';
 const dropInfo=priceDropBadge(w);
 const priceTagHtml=dropInfo
  ?'<span class="price-tag'+(dropInfo.isRecent?' is-low':' is-deal')+'" title="'+dropInfo.title+'">'+(dropInfo.isRecent?'<i aria-hidden="true">↘</i>최저':'특가')+'</span>'
  :(w.offerCount>=2?'<span class="price-tag is-multi" title="'+w.offerCount+'개 판매처 중 최저가">'+w.offerCount+'곳</span>':'');
 const priceHtml=w.discountPct>=1
  ?'<span class="price-sale"><span class="dc-pct">'+w.discountPct+'%</span><strong>'+money(w.price)+'</strong><del>'+money(w.basePrice)+'</del>'+priceTagHtml+'</span>'
  :'<span class="price-single"><strong>'+money(w.price)+'</strong>'+priceTagHtml+'</span>';
 const mInfo=hasFlavorFilter?lastMatchMap.get(String(w.id)):null;
 const matchHtml=mInfo&&(mInfo.matchedAromas.length||mInfo.matchedAxes.length)
  ?'<span class="card-match-tags">'
    +mInfo.matchedAromas.slice(0,3).map(a=>'<span class="cm-tag'+(a.mine?' is-mine':'')+'">'+esc(a.name)+' <i>'+intensityDots(a.intensity)+'</i></span>').join('')
    +mInfo.matchedAxes.slice(0,2).map(ax=>'<span class="cm-tag is-axis">'+esc(ax.key)+' '+ax.val+'</span>').join('')
  +'</span>'
  :'';
 const wished=wishlistSet.has(String(w.id));
 const mergedFlav=getMergedFlavor(w,myEntries||null,true);
 const topAromaList=mergedFlav?.aromas?.size?[...mergedFlav.aromas.entries()].sort((a,b)=>b[1].intensity-a[1].intensity).slice(0,3).map(x=>x[0]):[];
 const cardAromaHtml=!matchHtml&&topAromaList.length
  ?'<span class="card-aroma-row">'+topAromaList.map(a=>'<span class="card-aroma-chip"><i style="background:'+getAromaColor(a)+'"></i>'+esc(a)+'</span>').join('')+'</span>'
  :'';
 const radarSvgHtml=mergedFlav?.taste?renderMiniCardRadar(mergedFlav.taste,profileKeyForItem(w)):'';
 const kindChipLabel=shortKindLabel(w);
 const radarOverlayHtml=radarSvgHtml
  ?'<button type="button" class="card-radar-btn" data-radar-toggle="1" aria-label="'+esc(kindChipLabel)+' · 맛 프로필 보기" title="클릭해 맛 프로필 보기">'+esc(kindChipLabel)+'</button>'
   +'<span class="card-radar-overlay" aria-hidden="true">'+radarSvgHtml+'<span class="card-radar-cap">맛 프로필</span></span>'
  :'<span class="card-radar-btn is-static">'+esc(kindChipLabel)+'</span>';
 const volBadge=specialVolumeBadge(w);
 const volBadgeHtml=volBadge?'<span class="vol-pill is-'+volBadge.kind+'" title="용량 '+volBadge.vol+'ml">'+esc(volBadge.label)+'</span>':'';
 const softBoosts=activeRecBoosts.filter(b=>b.type!=='kind');
 const boostVal=softBoosts.length?(boostScoreMap.get(String(w.id))||0):0;
 const boostBadgeHtml=softBoosts.length&&boostVal>=60?'<span class="card-boost-tag">'+esc(softBoosts[0].badge)+'</span>':'';
 return '<div class="card'+(radarSvgHtml?' has-radar':'')+'" data-i="'+absIdx+'" data-tone="'+kindToneKey(w)+'" tabindex="0" role="button">'
  +'<span class="photo">'
   +img(w)
   +ownedBookmarkHtml
   +'<button type="button" class="card-act-btn card-wish-btn'+(wished?' active':'')+'" data-wish-toggle="'+esc(w.id)+'" aria-pressed="'+wished+'" aria-label="찜하기">'+(wished?'♥':'♡')+'</button>'
   +ratingStampHtml
   +radarOverlayHtml
  +'</span>'
  +'<span class="body"><small>'+topSub+'</small><span class="card-title-row"><b>'+esc(w.name)+'</b>'+volBadgeHtml+'</span>'+priceHtml+boostBadgeHtml+matchHtml+cardAromaHtml+botMetaHtml+'</span>'
 +'</div>';
}
let infiniteObserver=null;
function updateInfiniteFooter(){
 const foot=$('#pager');
 if(!foot)return;
 if(!list.length){
  foot.hidden=true;
  foot.innerHTML='';
  return;
 }
 const hasMore=renderedCount<list.length;
 foot.hidden=false;
 foot.className='infinite-footer';
 foot.innerHTML=hasMore
  ?'<span class="inf-status"><strong>'+renderedCount.toLocaleString()+'</strong> / '+list.length.toLocaleString()+'종 표시 중</span>'
   +'<button type="button" class="inf-more-btn" id="infMoreBtn">'+Math.min(pageSize,list.length-renderedCount)+'종 더 불러오기</button>'
   +'<div id="infSentinel" class="inf-sentinel" aria-hidden="true"></div>'
  :'<span class="inf-status is-done">총 '+list.length.toLocaleString()+'종을 모두 불러왔어요</span>';
 if(infiniteObserver){infiniteObserver.disconnect();infiniteObserver=null}
 const sentinel=$('#infSentinel');
 if(hasMore&&sentinel&&typeof IntersectionObserver==='function'){
  infiniteObserver=new IntersectionObserver(entries=>{
   if(entries.some(e=>e.isIntersecting))appendMoreCards();
  },{rootMargin:'340px 0px'});
  infiniteObserver.observe(sentinel);
 }
}
function appendMoreCards(){
 if(!lastRenderCtx||renderedCount>=list.length)return;
 const nextEnd=Math.min(list.length,renderedCount+pageSize);
 const slice=list.slice(renderedCount,nextEnd);
 if(!slice.length)return;
 const html=slice.map((w,offset)=>lastRenderCtx.personalMode?renderPersonalCardHtml(w,renderedCount+offset,lastRenderCtx.personalMode):renderCardHtml(w,renderedCount+offset,lastRenderCtx)).join('');
 $('#grid').insertAdjacentHTML('beforeend',html);
 renderedCount=nextEnd;
 visibleCount=nextEnd;
 updateInfiniteFooter();
}
function render(){
 renderSidebar();
 updatePriceAlertBell();
 const isJournal=category==='journal',isCellar=category==='cellar',isWishlist=category==='wishlist',isPersonal=isJournal||isCellar||isWishlist,isAll=category==='all';
 renderPersonalHub(category);
 if(isPersonal){
  const rb=$('#recBubbleBar'),afb=$('#activeFlavorBar');
  if(rb)rb.hidden=true;
  if(afb)afb.hidden=true;
  const catAll=getCategoryPool(category);
  const pq=personalState.q.trim().toLowerCase();
  const matchesPersonalQuery=w=>{
   if(!pq)return true;
   const hay=[w.name,w.enName,w.producer,w.kind,w.type,w.country,w.region].filter(Boolean).join(' ').toLowerCase();
   if(hay.includes(pq))return true;
   if(isJournal){
    const ents=historyMap.get(String(w.id))||[];
    for(const e of ents){
     const m=[e.memo,e.note,e.comment,Object.keys(e.aromas||{}).join(' ')].filter(Boolean).join(' ').toLowerCase();
     if(m.includes(pq))return true;
    }
   }
   return false;
  };
  let filtered=catAll.filter(matchesPersonalQuery);
  if(isCellar&&personalState.cellarFilter!=='all'){
   filtered=filtered.filter(w=>{
    const ic=itemCategory(w);
    if(personalState.cellarFilter==='wine')return ic==='wine';
    if(personalState.cellarFilter==='whisky')return ic==='whisky';
    return ic!=='wine'&&ic!=='whisky';
   });
  }else if(isJournal&&personalState.journalFilter!=='all'){
   const minR=Number(personalState.journalFilter)||0;
   filtered=filtered.filter(w=>{
    const ents=historyMap.get(String(w.id))||[];
    return ents.some(e=>Number(e.rating||0)>=minR);
   });
  }else if(isWishlist&&personalState.wishFilter!=='all'){
   if(personalState.wishFilter==='sale')filtered=filtered.filter(w=>w.discountPct>=1);
   else if(personalState.wishFilter==='drop')filtered=filtered.filter(w=>Boolean(priceDropBadge(w)));
  }
  const latestNoteInfo=w=>{
   const ents=historyMap.get(String(w.id))||[];
   let maxDate='',maxR=0;
   for(const e of ents){
    const d=String(e.date||e.updatedAt||'');
    if(d>maxDate)maxDate=d;
    const r=Number(e.rating||0);
    if(r>maxR)maxR=r;
   }
   return {maxDate,maxR};
  };
  list=[...filtered];
  if(isCellar){
   if(personalState.cellarSort==='qty')list.sort((a,b)=>(Number(cellarMap.get(String(b.id))?.qty||0)-Number(cellarMap.get(String(a.id))?.qty||0))||String(a.name).localeCompare(String(b.name),'ko'));
   else if(personalState.cellarSort==='price')list.sort((a,b)=>(Number(b.price||0)-Number(a.price||0)));
   else list.sort((a,b)=>String(cellarMap.get(String(b.id))?.updatedAt||'').localeCompare(String(cellarMap.get(String(a.id))?.updatedAt||'')));
  }else if(isJournal){
   if(personalState.journalSort==='rating')list.sort((a,b)=>(latestNoteInfo(b).maxR-latestNoteInfo(a).maxR)||latestNoteInfo(b).maxDate.localeCompare(latestNoteInfo(a).maxDate));
   else list.sort((a,b)=>latestNoteInfo(b).maxDate.localeCompare(latestNoteInfo(a).maxDate));
  }else if(isWishlist){
   if(personalState.wishSort==='discount')list.sort((a,b)=>(Number(b.discountPct||0)-Number(a.discountPct||0))||(a.price||Infinity)-(b.price||Infinity));
   else if(personalState.wishSort==='price')list.sort((a,b)=>(a.price||Infinity)-(b.price||Infinity));
   else if(personalState.wishSort==='value')list.sort((a,b)=>(value(b)??-999)-(value(a)??-999));
   else list.sort((a,b)=>(b.discountPct>=1?1:0)-(a.discountPct>=1?1:0)||String(a.name).localeCompare(String(b.name),'ko'));
  }
  maxPage=Math.max(1,Math.ceil(list.length/pageSize));page=Math.max(0,Math.min(page,maxPage-1));
  const desc=isJournal?'내가 마신 술':isCellar?'내가 가진 술':'마셔보고 싶은 술';
  $('#count').innerHTML=esc(list.length.toLocaleString()+'종 · '+desc+(pq?' (검색: "'+personalState.q.trim()+'")':''));
  const dashEl=$('#cellarDashboard');
  if(dashEl){
   if(isJournal&&userTasteProfile?.hasTasteSignals){
    dashEl.innerHTML=renderTasteDashboard(userTasteProfile);
    dashEl.hidden=false;
   }else if(isCellar&&catAll.length>0){
    let totalBottles=0,totalValue=0;
    for(const w of catAll){
     const q=Number(cellarMap.get(String(w.id))?.qty||0);
     totalBottles+=q;
     if(w.price>0)totalValue+=Number(w.price)*q;
    }
    dashEl.innerHTML='<div class="cellar-summary-banner"><span>보유 중 <strong>'+catAll.length+'종 · '+totalBottles+'병</strong>'+(totalValue>0?' <small>(추정 약 '+totalValue.toLocaleString('ko-KR')+'원)</small>':'')+'</span></div>';
    dashEl.hidden=false;
   }else if(isWishlist&&catAll.length>0){
    const saleWish=catAll.filter(w=>w.discountPct>=1);
    const dropWish=catAll.filter(w=>Boolean(priceDropBadge(w)));
    if(saleWish.length){
     dashEl.innerHTML='<div class="wish-sale-banner"><span>찜한 술 중 <strong>'+saleWish.length+'종</strong> 할인 중'+(dropWish.length?' · 최근 최저가 <strong class="is-drop">'+dropWish.length+'종</strong>':'')+'</span></div>';
     dashEl.hidden=false;
    }else{
     dashEl.hidden=true;dashEl.innerHTML='';
    }
   }else{
    dashEl.hidden=true;dashEl.innerHTML='';
   }
  }
  const hasPersonalFilter=Boolean(pq)||(isCellar&&personalState.cellarFilter!=='all')||(isJournal&&personalState.journalFilter!=='all')||(isWishlist&&personalState.wishFilter!=='all');
  const emptyHtml=catAll.length>0&&hasPersonalFilter
   ?'<div class="empty-state"><strong>조건에 맞는 내 술이 없어요</strong><p>내 컬렉션 검색어나 필터를 초기화해 보세요.</p><div class="empty-actions"><button type="button" class="empty-act-btn is-primary" data-empty-action="reset-personal">내 목록 필터 초기화</button></div></div>'
   :isJournal
    ?'<div class="empty-state"><strong>아직 평가한 술이 없어요</strong><p>카탈로그에서 술을 선택해 첫 시음 노트를 남겨보세요.</p></div>'
    :isCellar
     ?'<div class="empty-state"><strong>아직 등록된 보유 술이 없어요</strong><p>구매한 술의 상세 페이지에서 <b>🛒 구매했어요</b> 버튼을 눌러 내가 가진 술에 담아보세요.</p></div>'
     :'<div class="empty-state"><strong>아직 찜한 술이 없어요</strong><p>마셔보고 싶은 술의 ♡ 버튼을 눌러 나만의 위시리스트를 모아보세요.</p></div>';
  lastRenderCtx={catMeta:null,isJournal,hasFlavorFilter:false,personalMode:category};
  const targetCount=Math.min(list.length,Math.max(pageSize,visibleCount));
  renderedCount=targetCount;
  $('#grid').innerHTML=list.slice(0,targetCount).map((w,i)=>renderPersonalCardHtml(w,i,category)).join('')||emptyHtml;
  updateInfiniteFooter();
  return;
 }
 const query=$('#search').value.trim().toLowerCase(),budgetVal=$('#budget').value;
 const catMeta=CATEGORIES.find(c=>c.id===category);
 const catAll=getCategoryPool(category);
 $('#sourceTabs').hidden=false;
 const base=isPersonal?catAll:filterByChannel(catAll,tab);
 const inventory=isPersonal?'':'in';
 const rawSearchText=$('#search').value;
 const compiledQuery=compileSearchQuery(rawSearchText);
 syncSearchSortMode(Boolean(compiledQuery));
 const isStoreOnlyItem=w=>w.source==='dailyshot'&&w.pickupType==='store'&&!w.hasBothPickup;
 const drinkBoosts=activeRecBoosts.filter(b=>b.type==='kind');
 const softBoosts=activeRecBoosts.filter(b=>b.type!=='kind');
 const drinkMatchCtx={getMergedFlavor,getItemCategory:itemCategory};
 const preQueryBase=base.filter(w=>(!inventory||stock(w)[0]===inventory)&&matchesBudget(w.price,budgetVal)&&(!excludeStoreOnly||!isStoreOnlyItem(w))&&(!drinkBoosts.length||drinkBoosts.every(b=>matchesDrinkBoost(w,b,drinkMatchCtx))));
 let filteredBase=preQueryBase.filter(w=>matchesCompiledQuery(w,compiledQuery));
 let usedFuzzy=false;
 let fuzzyRankMap=null;
 let relevanceMap=null;
 if(compiledQuery&&filteredBase.length){
  relevanceMap=new Map(filteredBase.map(w=>[String(w.id),scoreSearchRelevance(w,rawSearchText,compiledQuery)]));
 }
 if(compiledQuery&&!filteredBase.length){
  const fuzzyHits=fuzzyFallbackFilter(preQueryBase,rawSearchText);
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
  saleBtn.textContent=saleCount?'할인 중 ('+saleCount.toLocaleString()+')':'할인 중';
  saleBtn.classList.toggle('active',saleOnly);
  saleBtn.setAttribute('aria-pressed',String(saleOnly));
 }
 const exStoreBtn=$('#excludeStore');
 if(exStoreBtn){
  exStoreBtn.classList.toggle('active',excludeStoreOnly);
  exStoreBtn.setAttribute('aria-pressed',String(excludeStoreOnly));
 }
 list=saleOnly?preSaleList.filter(w=>w.discountPct>=1):preSaleList;
 boostScoreMap=new Map();
 if(softBoosts.length){
  const boostCtx={getMergedFlavor,bunkerTaste,getTasteBonus,userTasteProfile};
  for(const w of list){
   const bs=computeBoostScore(w,softBoosts,boostCtx);
   if(bs!==0)boostScoreMap.set(String(w.id),bs);
  }
 }
 const order=$('#sort').value;
 const hasSoftBoost=softBoosts.length>0;
 let bTarget=0,bHalfSpan=0;
 if(budgetVal&&String(budgetVal).includes('-')){
  const [loS,hiS]=String(budgetVal).split('-');
  const lo=Number(loS)||0,hi=Number(hiS)||0;
  if(hi>lo){bTarget=lo>0?(lo+hi)*0.5:hi*0.5;bHalfSpan=lo>0?(hi-lo)*0.5:hi*0.5}
 }
 const budgetBonus=w=>{
  if(!(bTarget>0&&bHalfSpan>0))return 0;
  const p=Number(w.price)||0;
  if(!(p>0))return 0;
  if(p<bTarget*0.45)return -10*(1-p/(bTarget*0.45));
  const d=Math.abs(p-bTarget)/bHalfSpan;
  const k=p>bTarget?2.1:1.05;
  return d>=1.5?0:9*Math.exp(-k*d*d);
 };
 list.sort((a,b)=>{
  const bA=hasSoftBoost?(boostScoreMap.get(String(a.id))||0):0;
  const bB=hasSoftBoost?(boostScoreMap.get(String(b.id))||0):0;
  if(order==='match'&&hasFlavorFilter){
   const sa=lastMatchMap.get(String(a.id))?.score||0;
   const sb=lastMatchMap.get(String(b.id))?.score||0;
   if(sb!==sa)return sb-sa;
  }
  if(order==='relevance'){
   if(usedFuzzy&&fuzzyRankMap){
    const ra=fuzzyRankMap.get(String(a.id))??99999;
    const rb=fuzzyRankMap.get(String(b.id))??99999;
    if(ra!==rb)return ra-rb;
   }else if(relevanceMap){
    const sa=relevanceMap.get(String(a.id))??0;
    const sb=relevanceMap.get(String(b.id))??0;
    if(sb!==sa)return sb-sa;
   }
   return (rec(b)+bB)-(rec(a)+bA);
  }
  if(usedFuzzy&&order==='recommend'&&fuzzyRankMap){
   const ra=fuzzyRankMap.get(String(a.id))??99999;
   const rb=fuzzyRankMap.get(String(b.id))??99999;
   if(ra!==rb)return ra-rb;
  }
  // When food/aroma recommendation boost is active, strongly separate matched vs mismatched items
  if(hasSoftBoost){
   const misA=bA<0, misB=bB<0;
   if(misA!==misB)return misA?1:-1;
   const hitA=bA>=60, hitB=bB>=60;
   if(hitA!==hitB)return hitB?1:-1;
  }
  if(order==='taste'&&userTasteProfile?.hasTasteSignals){
   const ba=getTasteBonus(a);
   const bb=getTasteBonus(b);
   if(bb.bonus!==ba.bonus)return bb.bonus-ba.bonus;
   if(bb.signalCount!==ba.signalCount)return bb.signalCount-ba.signalCount;
   return (rec(b)+bB)-(rec(a)+bA);
  }
  if(order==='price'){
   return (a.price||Infinity)-(b.price||Infinity);
  }
  if(order==='rating')return (ratingSortVal(b)+bB*0.08)-(ratingSortVal(a)+bA*0.08);
  if(order==='value')return ((value(b)??-999)+budgetBonus(b)+bB*0.85)-((value(a)??-999)+budgetBonus(a)+bA*0.85);
  return (rec(b)+budgetBonus(b)+bB)-(rec(a)+budgetBonus(a)+bA);
 });
 maxPage=Math.max(1,Math.ceil(list.length/pageSize));page=Math.max(0,Math.min(page,maxPage-1));
 const chDesc=tab==='all'?'보틀벙커 · 데일리샷 최저가 모음':tab==='official'?'보틀벙커에서 만나는 술':tab==='jamsil'?'보틀벙커 잠실점 픽업':tab==='dailyshot'?'데일리샷 전국픽업 · 택배':'데일리샷 특정 매장 직접 방문';
 const desc=isJournal?'내가 마신 술':isCellar?'내가 가진 술':isWishlist?'마셔보고 싶은 술':isAll?chDesc:((catMeta?catMeta.label+' · ':'')+chDesc);
 const ratedCount=list.filter(w=>w.rating>0).length;
 const loadTag=!dbLoadState.done?'<span class="sp-db-loading"><i class="sp-db-spinner"></i>셀러 불러오는 중 ('+dbLoadState.wave+'/'+dbLoadState.totalWaves+')</span> ':'';
 $('#count').innerHTML=loadTag+esc((usedFuzzy?'💡 오타 보정 · ':'')+list.length.toLocaleString()+'종'+(desc?' · '+desc:''));
 const dashEl=$('#cellarDashboard');
 if(dashEl){
  if(isJournal&&userTasteProfile?.hasTasteSignals){
   dashEl.innerHTML=renderTasteDashboard(userTasteProfile);
   dashEl.hidden=false;
  }else if(isCellar&&catAll.length>0){
   let totalBottles=0,totalValue=0;
   for(const w of catAll){
    const q=Number(cellarMap.get(String(w.id))?.qty||0);
    totalBottles+=q;
    if(w.price>0)totalValue+=Number(w.price)*q;
   }
   dashEl.innerHTML='<div class="cellar-summary-banner">'
    +'<span>🍾 지금 가지고 있는 술 <strong>'+catAll.length+'종 · 총 '+totalBottles+'병</strong>'+(totalValue>0?' <small>(추정 가치 약 '+totalValue.toLocaleString('ko-KR')+'원)</small>':'')+'</span>'
    +'<span class="csb-hint">술 상세에서 병 수를 조절하거나 시음 노트 저장 시 1병씩 차감할 수 있어요</span>'
   +'</div>';
   dashEl.hidden=false;
  }else if(isWishlist&&catAll.length>0){
   const saleWish=catAll.filter(w=>w.discountPct>=1);
   const dropWish=catAll.filter(w=>Boolean(priceDropBadge(w)));
   const bannerHtml=saleWish.length
    ?'<div class="wish-sale-banner"><span>✨ 담아둔 술 중 <strong>'+saleWish.length+'종</strong>이 할인 중'+(dropWish.length?' (그중 <strong class="is-drop">↘ '+dropWish.length+'종 최근 최저·특가</strong>)':'')+'이에요!</span><button type="button" id="wishSaleToggle" class="'+(saleOnly?'active':'')+'">'+(saleOnly?'모두 보기':'할인 중인 술만 보기')+'</button></div>'
    :'';
   const wishDashHtml=userTasteProfile?.hasTasteSignals&&userTasteProfile.totalNotes===0?renderTasteDashboard(userTasteProfile):'';
   if(bannerHtml||wishDashHtml){
    dashEl.innerHTML=bannerHtml+wishDashHtml;
    dashEl.hidden=false;
   }else{
    dashEl.hidden=true;dashEl.innerHTML='';
   }
  }else{
   dashEl.hidden=true;dashEl.innerHTML='';
  }
 }
 const condParts=[];
 for(const b of activeRecBoosts)condParts.push(b.badge||b.label);
 if(rawSearchText.trim())condParts.push('"'+rawSearchText.trim()+'"');
 if(budgetVal){
  const fmtWon=v=>v>=10000?(Number.isInteger(v/10000)?(v/10000)+'만':(v/10000).toFixed(1).replace(/\.0$/,'')+'만'):(Math.round(v/1000)+'천');
  const [lo,hi]=budgetVal.split('-').map(Number);
  if(lo&&hi)condParts.push('예산 '+fmtWon(lo)+'~'+fmtWon(hi)+' 원');
  else if(hi)condParts.push('예산 '+fmtWon(hi)+' 원 이하');
  else if(lo)condParts.push('예산 '+fmtWon(lo)+' 원 이상');
 }
 if(saleOnly)condParts.push('할인 중');
 const emptyActions=[];
 if(budgetVal)emptyActions.push('<button type="button" class="empty-act-btn" data-empty-action="clear-budget">예산 전체로 넓히기</button>');
 if(excludeStoreOnly)emptyActions.push('<button type="button" class="empty-act-btn" data-empty-action="include-store">매장 방문 상품 포함</button>');
 if(activeRecBoosts.length||rawSearchText.trim()||saleOnly||hasFlavorFilter){
  emptyActions.push('<button type="button" class="empty-act-btn is-primary" data-empty-action="reset-all">조건 초기화</button>');
 }
 const emptyHtml=!dbLoadState.done&&!data.length
  ?renderSkeletonGrid(12)
  :isJournal
   ?'<div class="empty-state"><strong>아직 평가한 술이 없어요</strong><p>카탈로그에서 술을 선택해 첫 시음 노트를 남겨보세요.</p></div>'
   :isCellar
    ?'<div class="empty-state"><strong>아직 등록된 보유 술이 없어요</strong><p>구매한 술의 상세 페이지에서 <b>🛒 구매했어요</b> 버튼을 눌러 내가 가진 술에 담아보세요.</p></div>'
    :isWishlist
    ?'<div class="empty-state"><strong>아직 찜한 술이 없어요</strong><p>마셔보고 싶은 술의 ♡ 버튼을 눌러 나만의 위시리스트를 모아보세요.</p></div>'
    :(!catAll.length&&catMeta
     ?'<div class="empty-state"><strong>'+catMeta.icon+' '+esc(catMeta.label)+' 리스트 준비 중</strong><p>추후 보틀벙커 '+esc(catMeta.label)+' 데이터가 추가되면 여기에서 바로 조회하고 평가할 수 있습니다.</p></div>'
     :'<div class="empty-state"><strong>조건에 맞는 술이 없어요</strong><p>'+(condParts.length?'선택하신 조건('+esc(condParts.join(' · '))+')에 해당하는 술을 찾지 못했어요.':'검색어나 필터 조건을 조금 넓혀보세요.')+'</p>'+(emptyActions.length?'<div class="empty-actions">'+emptyActions.join('')+'</div>':'')+'</div>');
 lastRenderCtx={catMeta,isJournal,hasFlavorFilter};
 const targetCount=Math.min(list.length,Math.max(pageSize,visibleCount));
 renderedCount=targetCount;
 $('#grid').innerHTML=list.slice(0,targetCount).map((w,i)=>renderCardHtml(w,i,lastRenderCtx)).join('')||emptyHtml;
 updateInfiniteFooter();
 for(const b of document.querySelectorAll('[data-tab]'))b.classList.toggle('active',b.dataset.tab===tab);
 renderRecentRail();
 if(!$('#detail')?.open)syncAppHistory({push:false});
}
 let renderJobId=0;
 function scheduleRender(immediate=false){
  const gridEl=$('#grid');
  const myId=++renderJobId;
  if(immediate){
   render();
   gridEl?.classList.remove('is-async-updating');
   return;
  }
  gridEl?.classList.add('is-async-updating');
  requestAnimationFrame(()=>{
   if(myId!==renderJobId)return;
   setTimeout(()=>{
    if(myId!==renderJobId)return;
    render();
    gridEl?.classList.remove('is-async-updating');
   },0);
  });
 }
 async function startProgressiveDbLoad(){
  try{
   // Wave 1: Fast core (stock + live prices + Bottle Bunker liquors ~1.5MB) -> first real cards fast
   dbLoadState.wave=1;
   scheduleRender(true);
   await Promise.all([
    loadScriptAsync('stock.js?v=20261218d'),
    loadScriptAsync('prices.js?v=20261207c'),
    loadScriptAsync('liquor_ratings.js?v=20261207c'),
    loadScriptAsync('liquor_taste.js?v=20261207c'),
    loadScriptAsync('liquor_catalog.js?v=20261207c'),
   ]);
   ingestCatalogItems(window.LIQUOR_CATALOG);
   prepareSearchIndex(data);
   profile();
   dbLoadState.wave=2;
   scheduleRender(true);
   checkPendingDeepLink();

   // Wave 2: Bottle Bunker wines + multi-channel offers + wine tastes
   await Promise.all([
    loadScriptAsync('catalog.js'),
    loadScriptAsync('offers.js?v=20261215j'),
    loadScriptAsync('taste.js?v=20261207c'),
   ]);
   refreshExistingHydration();
   ingestCatalogItems(window.CATALOG);
   prepareSearchIndex(data);
   profile();
   dbLoadState.wave=3;
   scheduleRender(true);
   checkPendingDeepLink();

   // Wave 3: Dailyshot full catalog + 11-profile full flavor index
   await Promise.all([
    loadScriptAsync('dailyshot_catalog.js?v=20261215j'),
    loadScriptAsync('flavor_index.js?v=20261215i'),
   ]);
   ingestCatalogItems(window.DAILYSHOT_CATALOG);
   prepareSearchIndex(data);
   profile();
   dbLoadState.done=true;
   scheduleRender(true);
   checkPendingDeepLink();
  }catch(err){
   console.error('[CellarNote async DB load]',err);
   dbLoadState.done=true;
   dbLoadState.error=true;
   showToast('일부 카탈로그 데이터를 불러오지 못했습니다. 새로고침해 주세요.',{type:'warn',duration:5000});
   scheduleRender(true);
  }
 }
 restoreInitialUrlState();
 profile();
 render();
 startProgressiveDbLoad();
let mobileMenuOpen=false;
function setMobileMenu(open){
 mobileMenuOpen=Boolean(open);
 const sb=$('#sidebar'),btn=$('#mobileMenuBtn');
 if(sb){
  if(mobileMenuOpen){
   const hdr=document.querySelector('header');
   const topPx=hdr?Math.max(56,Math.round(hdr.getBoundingClientRect().bottom+8)):110;
   sb.style.setProperty('--mobile-menu-top',`${topPx}px`);
  }
  sb.classList.toggle('is-open',mobileMenuOpen);
 }
 if(btn){
  btn.classList.toggle('is-open',mobileMenuOpen);
  btn.setAttribute('aria-expanded',String(mobileMenuOpen));
 }
}
$('#mobileMenuBtn')?.addEventListener('click',e=>{
 e.stopPropagation();
 closeSearchPopover();
 setMobileMenu(false);
 if(isPersonalCat(category)){
  category='all';
  syncKindBoostForCategory('all');
 }else{
  personalState.q='';
  category='journal';
 }
 page=0;visibleCount=pageSize;
 render();
 syncAppHistory({push:true});
 if(window.scrollY>120)window.scrollTo({top:0,behavior:'smooth'});
});
$('#sidebar').onclick=e=>{
 if(e.target.closest('[data-sb-recent-clear]')){
  clearRecentItems();
  return;
 }
 const recBtn=e.target.closest('[data-sb-recent-open]');
 if(recBtn){
  setMobileMenu(false);
  const w=byId.get(recBtn.dataset.sbRecentOpen);
  if(w)openWine(w);
  return;
 }
 const btn=e.target.closest('[data-cat]');
 if(!btn)return;
 const next=btn.dataset.cat;
 setMobileMenu(false);
 const hadSubKind=activeRecBoosts.some(b=>b.type==='kind'&&!String(b.id||'').endsWith(':all'));
 if(next===category&&!hadSubKind)return;
 if(isPersonalCat(next))personalState.q='';
 category=next;
 if(!isPersonalCat(next))syncKindBoostForCategory(next);
 page=0;visibleCount=pageSize;
 closeSearchPopover();
 render();
 syncAppHistory({push:true});
 if(window.scrollY>120)window.scrollTo({top:0,behavior:'smooth'});
};
$('#personalHub')?.addEventListener('click',e=>{
 const tabBtn=e.target.closest('[data-p-tab]');
 if(tabBtn){
  const next=tabBtn.dataset.pTab;
  if(next&&next!==category){
   personalState.q='';
   category=next;
   page=0;visibleCount=pageSize;
   render();
   syncAppHistory({push:true});
  }
  return;
 }
 const chipBtn=e.target.closest('[data-p-chip]');
 if(chipBtn){
  const v=chipBtn.dataset.pChip||'all';
  if(category==='cellar')personalState.cellarFilter=v;
  else if(category==='journal')personalState.journalFilter=v;
  else if(category==='wishlist')personalState.wishFilter=v;
  page=0;visibleCount=pageSize;
  render();
  return;
 }
 if(e.target.closest('[data-p-catalog]')){
  category='all';
  syncKindBoostForCategory('all');
  page=0;visibleCount=pageSize;
  render();
  syncAppHistory({push:true});
  return;
 }
 if(e.target.closest('#pSearchClear')){
  personalState.q='';
  const inp=$('#pSearchInput');
  if(inp){inp.value='';inp.focus();}
  page=0;visibleCount=pageSize;
  render();
 }
});
$('#personalHub')?.addEventListener('input',e=>{
 if(e.target?.id==='pSearchInput'){
  personalState.q=e.target.value;
  page=0;visibleCount=pageSize;
  render();
 }
});
$('#personalHub')?.addEventListener('change',e=>{
 if(e.target?.id==='pSortSelect'){
  const v=e.target.value;
  if(category==='cellar')personalState.cellarSort=v;
  else if(category==='journal')personalState.journalSort=v;
  else if(category==='wishlist')personalState.wishSort=v;
  page=0;visibleCount=pageSize;
  render();
 }
});
const searchOverlay=createSearchOverlay({
 dialogEl:$('#searchOverlay'),
 getPool:()=>{
  const isPersonal=isPersonalCat(category);
  const catAll=isPersonal?getCategoryPool(category):data.filter(w=>w.source!=='jamsil');
  const base=isPersonal?catAll:filterByChannel(catAll,tab);
  const isStoreOnly=w=>w.source==='dailyshot'&&w.pickupType==='store'&&!w.hasBothPickup;
  return excludeStoreOnly?base.filter(w=>!isStoreOnly(w)):base;
 },
 img,
 money,
 compileSearchQuery,
 matchesCompiledQuery,
 scoreSearchRelevance,
 safeGet,
 safeSet,
 getUserTasteProfile:()=>userTasteProfile,
 getActiveBoosts:()=>activeRecBoosts,
 onRemoveBoost:id=>removeRecBoost(id),
 onSelectQuery:q=>{
  $('#search').value=q;
  $('#search').dispatchEvent(new Event('input',{bubbles:true}));
  page=0;visibleCount=pageSize;
  render();
 },
 onSelectProduct:id=>{
  const w=byId.get(String(id));
  if(w)openWine(w);
 },
 onSelectBoost:boost=>{
  addRecBoost(boost);
  page=0;visibleCount=pageSize;
  render();
  const msg=boost.type==='kind'
   ?(boost.badge+' 종류만 모아볼게요 · 다른 조건도 함께 조합할 수 있어요')
   :(boost.label+'이 적용되었어요 · × 버튼으로 해제할 수 있어요');
  showToast(msg,{type:'info',duration:2800});
 },
});
$('#recBubbleBar')?.addEventListener('click',e=>{
 const rem=e.target.closest('[data-remove-boost]');
 if(rem){removeRecBoost(rem.dataset.removeBoost);return}
 if(e.target.closest('[data-add-boost]')){searchOverlay.open('');return}
 if(e.target.closest('[data-clear-boosts]')){clearRecBoosts();page=0;visibleCount=pageSize;render()}
});
$('#search').addEventListener('click',e=>{
 e.preventDefault();
 $('#search').blur();
 searchOverlay.open($('#search').value);
});
window.__CELLAR_OPEN_SEARCH__=()=>searchOverlay.open($('#search').value);
$('#searchPopover').onclick=e=>{
 const tile=e.target.closest('[data-pop-kind]');
 if(!tile)return;
 const kind=tile.dataset.popKind;
 $('#search').value='';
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
$('#cellarDashboard')?.addEventListener('click',e=>{
 if(e.target.closest('#wishSaleToggle')){saleOnly=!saleOnly;page=0;render()}
});
function handleCellarChange(id,nextQty){
 const prevQty=Number(cellarMap.get(String(id))?.qty||0);
 const savedQty=setCellarItemQty(id,nextQty);
 profile();
 render();
 if($('#detail').open&&active&&String(active.id)===String(id))detail(active);
 if(prevQty===0&&savedQty>0){
  showToast('🍾 내가 가진 술에 담았어요 (1병 보유)',{type:'info',duration:2200});
 }else if(savedQty===0&&prevQty>0){
  showToast('내가 가진 술에서 비워두었어요.',{type:'info',duration:2000});
 }else if(savedQty!==prevQty){
  showToast('🍾 보유 수량을 '+savedQty+'병으로 변경했어요.',{type:'info',duration:1800});
 }
 scheduleAutoDriveSync();
}
function handleWishToggle(id){
 const wObj=byId.get(String(id));
 const added=toggleWishlistItem(id,wObj?.price||0);
 profile();
 render();
 if($('#detail').open&&active&&String(active.id)===String(id))detail(active);
 const readyNow=added&&userTasteProfile?.readyForMatch&&userTasteProfile.totalNotes===0&&userTasteProfile.wishlistCount===3;
 showToast(readyNow?'찜 3종 달성! 이제 내 취향 일치도와 맞춤 추천이 켜졌어요.':added?'찜한 술에 담아두었어요.':'찜한 술에서 제거했어요.',{type:'info',duration:readyNow?3400:2000});
 scheduleAutoDriveSync();
}
function computeWishlistPriceAlerts(){
 const out=[];
 for(const id of wishlistSet){
  const w=byId.get(String(id));
  if(!w)continue;
  const curPrice=Number(w.price)||0;
  const savedPrice=getWishlistSavedPrice(id);
  const dropInfo=priceDropBadge(w);
  if(savedPrice>0&&curPrice>0&&curPrice<savedPrice){
   const diff=savedPrice-curPrice;
   const pct=Math.round((diff/savedPrice)*100);
   out.push({w,key:id+':'+curPrice,diff,label:'-'+diff.toLocaleString('ko-KR')+'원'+(pct>=3?' (-'+pct+'%)':''),sub:'찜했을 때 '+money(savedPrice)+' → '+money(curPrice)});
  }else if(dropInfo){
   out.push({w,key:id+':'+curPrice,diff:Number(w.regularPrice>curPrice?w.regularPrice-curPrice:100),label:dropInfo.label||'최근 최저가',sub:money(curPrice)+(w.discountPct>=1?' ('+w.discountPct+'% 할인)':'')});
  }
 }
 out.sort((a,b)=>b.diff-a.diff);
 return out;
}
function getSeenAlertSet(){
 try{
  const raw=safeGet('cellarnote-alerts-seen-v1','');
  const arr=raw?JSON.parse(raw):[];
  return new Set(Array.isArray(arr)?arr:[]);
 }catch{return new Set()}
}
function markAlertsSeen(alerts){
 const seen=getSeenAlertSet();
 for(const a of alerts)seen.add(a.key);
 safeSet('cellarnote-alerts-seen-v1',JSON.stringify([...seen].slice(-200)));
}
function updatePriceAlertBell(){
 const dot=$('#alertDot'),btn=$('#alertBtn');
 if(!dot||!btn)return;
 const alerts=computeWishlistPriceAlerts();
 const seen=getSeenAlertSet();
 const unread=alerts.filter(a=>!seen.has(a.key)).length;
 dot.hidden=unread===0;
 btn.setAttribute('aria-label',unread?`가격 알림 (${unread}건)`:'가격 알림');
}
function renderAlertPopover(){
 const pop=$('#alertPopover'),btn=$('#alertBtn');
 if(!pop||!btn)return;
 const alerts=computeWishlistPriceAlerts();
 if(alerts.length){
  markAlertsSeen(alerts);
  updatePriceAlertBell();
 }
 pop.innerHTML=
  '<div class="ap-head"><strong>가격 알림</strong><span>'+(alerts.length?alerts.length+'건':'')+'</span></div>'
  +(alerts.length
   ?'<div class="ap-list">'+alerts.slice(0,12).map(a=>
     '<button type="button" class="ap-item" data-alert-wine="'+esc(a.w.id)+'">'
      +'<span class="ap-thumb">'+img(a.w)+'</span>'
      +'<span class="ap-copy">'
       +'<b>'+esc(a.w.name)+'</b>'
       +'<small>'+esc(a.sub)+'</small>'
      +'</span>'
      +'<span class="ap-pill">'+esc(a.label)+'</span>'
     +'</button>'
    ).join('')+'</div>'
   :'<p class="ap-empty">찜한 술의 가격이 내려가거나 최저가가 되면 여기에 알려드려요.</p>');
}
$('#alertBtn')?.addEventListener('click',e=>{
 e.stopPropagation();
 const pop=$('#alertPopover'),btn=$('#alertBtn');
 if(!pop||!btn)return;
 const nextOpen=pop.hidden;
 pop.hidden=!nextOpen;
 btn.setAttribute('aria-expanded',String(nextOpen));
 if(nextOpen)renderAlertPopover();
});
$('#alertPopover')?.addEventListener('click',e=>{
 const item=e.target.closest('[data-alert-wine]');
 if(!item)return;
 const pop=$('#alertPopover'),btn=$('#alertBtn');
 if(pop)pop.hidden=true;
 if(btn)btn.setAttribute('aria-expanded','false');
 const w=byId.get(String(item.dataset.alertWine));
 if(w)openWine(w);
});
document.addEventListener('click',e=>{
 const pop=$('#alertPopover'),btn=$('#alertBtn');
 if(pop&&!pop.hidden&&!e.target.closest('#alertWrap')){
  pop.hidden=true;
  if(btn)btn.setAttribute('aria-expanded','false');
 }
});
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'){
  const pop=$('#alertPopover'),btn=$('#alertBtn');
  if(pop&&!pop.hidden){pop.hidden=true;if(btn)btn.setAttribute('aria-expanded','false');}
 }
});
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
 const emptyAct=e.target.closest('[data-empty-action]');
 if(emptyAct){
  const act=emptyAct.dataset.emptyAction;
  const resetBudget=()=>{
   const allBtn=document.querySelector('.sp-ps-all');
   if(allBtn){
    allBtn.click();
   }else{
    $('#budget').value='';
    $('#budget').dispatchEvent(new Event('input',{bubbles:true}));
    $('#budget').dispatchEvent(new Event('change',{bubbles:true}));
   }
  };
  if(act==='clear-budget'){
   resetBudget();
   page=0;visibleCount=pageSize;render();
  }else if(act==='include-store'){
   excludeStoreOnly=false;
   syncActivePricesForMode();
   page=0;visibleCount=pageSize;render();
  }else if(act==='reset-personal'){
   personalState.q='';
   personalState.cellarFilter='all';
   personalState.journalFilter='all';
   personalState.wishFilter='all';
   page=0;visibleCount=pageSize;render();
  }else if(act==='reset-all'){
   clearRecBoosts();
   $('#search').value='';
   $('#search').dispatchEvent(new Event('input',{bubbles:true}));
   resetBudget();
   saleOnly=false;
   page=0;visibleCount=pageSize;render();
  }
  return;
 }
 const cStep=e.target.closest('[data-cellar-step]');
 if(cStep){
  e.stopPropagation();
  const wid=cStep.dataset.cellarId;
  const delta=Number(cStep.dataset.cellarStep)||0;
  if(wid&&delta){
   const nextQty=adjustCellarItemQty(wid,delta);
   cellarMap=getCellarMap();
   scheduleAutoDriveSync();
   render();
   if(nextQty<=0)showToast('내가 가진 술에서 제거했어요.',{type:'info',duration:2200});
  }
  return;
 }
 const qTaste=e.target.closest('[data-quick-taste]');
 if(qTaste){
  e.stopPropagation();
  const w=byId.get(String(qTaste.dataset.quickTaste));
  if(w)openTastingPopup(w,null);
  return;
 }
 const eNote=e.target.closest('[data-edit-latest-note]');
 if(eNote){
  e.stopPropagation();
  const wid=String(eNote.dataset.editLatestNote);
  const w=byId.get(wid);
  const ents=historyMap.get(wid)||[];
  const latest=[...ents].sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')))[0]||null;
  if(w)openTastingPopup(w,latest);
  return;
 }
 const wBuy=e.target.closest('[data-wish-buy]');
 if(wBuy){
  e.stopPropagation();
  const wid=String(wBuy.dataset.wishBuy);
  adjustCellarItemQty(wid,1);
  cellarMap=getCellarMap();
  scheduleAutoDriveSync();
  render();
  showToast('🍾 내가 가진 술에 1병 담았어요!',{type:'info',duration:2400});
  return;
 }
 const wBtn=e.target.closest('[data-wish-toggle]');
 if(wBtn){e.stopPropagation();handleWishToggle(wBtn.dataset.wishToggle);return}
 const b=e.target.closest('[data-i]');
 if(b)openWine(list[Number(b.dataset.i)]);
};
$('#grid').onkeydown=e=>{
 if((e.key==='Enter'||e.key===' ')&&e.target.classList.contains('card')){
  e.preventDefault();
  openWine(list[Number(e.target.dataset.i)]);
 }
};
$('#sourceTabs').onclick=e=>{
 if(e.target.dataset.tab){
  tab=e.target.dataset.tab;
  const prevEx=excludeStoreOnly;
  if(tab==='dailyshot-store')excludeStoreOnly=false;
  if(prevEx!==excludeStoreOnly)syncActivePricesForMode();
  page=0;visibleCount=pageSize;render();syncAppHistory({push:true});
 }
};
$('.filters').oninput=e=>{
 if(e?.target?.id==='sort'&&e.target.value==='taste'&&(!userTasteProfile||!userTasteProfile.hasTasteSignals)){
  showToast('시음 노트를 남기거나 마음에 드는 술을 찜(♡)하면 내 취향순으로 정렬됩니다.',{type:'info',duration:3200});
 }
 page=0;visibleCount=pageSize;
 scheduleRender(false);
};
$('#saleOnly').onclick=()=>{saleOnly=!saleOnly;page=0;visibleCount=pageSize;render()};
$('#excludeStore')?.addEventListener('click',()=>{
 excludeStoreOnly=!excludeStoreOnly;
 if(excludeStoreOnly&&tab==='dailyshot-store')tab='all';
 syncActivePricesForMode();
 page=0;visibleCount=pageSize;
 render();
 if($('#detail')?.open&&active)detail(active,{fromHistory:true});
});
function openFlavorModal(){
 const allowSwitch=category==='all'||isPersonalCat(category)||category==='gin_vodka'||category==='rum_tequila'||category==='brandy_liqueur'||category==='etc';
 const initProf=currentFlavorProfile();
 if(!flavorFilters[initProf])flavorFilters[initProf]=createEmptyFlavorFilter(initProf);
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
$('#pager')?.addEventListener('click',e=>{
 if(e.target.closest('#infMoreBtn'))appendMoreCards();
});
// Floating Scroll-to-Top Button
const scrollTopBtn=document.createElement('button');
scrollTopBtn.type='button';
scrollTopBtn.id='scrollTopBtn';
scrollTopBtn.className='scroll-top-btn';
scrollTopBtn.setAttribute('aria-label','맨 위로 이동');
scrollTopBtn.title='맨 위로';
scrollTopBtn.innerHTML='<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 15V5M5.5 9.5L10 5l4.5 4.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
document.body.appendChild(scrollTopBtn);
scrollTopBtn.addEventListener('click',()=>window.scrollTo({top:0,behavior:'smooth'}));
const syncScrollTopBtn=()=>scrollTopBtn.classList.toggle('is-visible',window.scrollY>360);
window.addEventListener('scroll',syncScrollTopBtn,{passive:true});
syncScrollTopBtn();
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
const bunkerStores=[['2361','잠실점'],['2201','서울역점'],['2726','상무점'],['663','창원중앙점']];
async function loadStoreStock(host){
 const itemCd=host.dataset.itemCode;
 const states=await Promise.all(bunkerStores.map(async ([strCd])=>{
  try{
   const response=await fetch('https://www.bottlebunker.biz/apis/web/product/store/info',{
    method:'POST',signal:AbortSignal.timeout(6000),
    headers:{'Content-Type':'application/json','x-ssp-channel':'3','x-ssp-gateway-service-id':'BOTTLEBUNKER'},
    body:JSON.stringify({itemCd,strCd})
   });
   if(!response.ok)return;
   const result=await response.json();
   const store=result.data?.storeInfo;
   if(result.code==='S0000'&&String(store?.str_cd)===strCd)return store.out_of_stock;
  }catch{}
 }));
 if(!host.isConnected)return;
 const [status,,qty]=window.STOCK?.['official-'+itemCd]||[];
 const count=states.filter(flag=>flag==='N').length;
 const conflict=status==='out'||(Number.isFinite(qty)&&qty<count);
 host.replaceChildren();
 bunkerStores.forEach(([,name],i)=>{
  if(states[i]!=='N')return;
  const chip=document.createElement('span');
  chip.className='pc-store-chip'+(conflict?' is-warn':' is-in');
  chip.textContent=name+(conflict?' · 확인 필요':'');
  host.append(chip);
 });
 if(!count)host.textContent=states.every(flag=>flag==='Y')?'전 지점 품절':'지점 재고 미확인';
 else if(!conflict)host.classList.add('is-in');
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
function renderUniversalTasteProfile(w,personalNotes){
 const pid=profileKeyForItem(w);
 const prof=SHEET_PROFILES[pid]||SHEET_PROFILES.wine;
 const isLiq=w.itemTp==='LIQUOR';
 const t=!isLiq?bunkerTaste(w):null;
 const merged=getMergedFlavor(w,personalNotes,true);
 const officialMap=t?{'당도':t.sugar,'산도':t.acidity,'타닌':t.tannin,'바디':t.body}:{};
 const hasOfficialScores=Object.values(officialMap).some(v=>Number(v)>=1&&Number(v)<=5);
 const rows=(prof.tasteRows||[]).map(row=>{
  const offV=Number(officialMap[row.key]||0);
  const mV=Number(merged?.taste?.[row.key]?.val||0);
  const raw=offV>=1&&offV<=5?offV:mV;
  const score=raw>=1&&raw<=5?Math.round(raw):0;
  return {key:row.key,low:row.low||'낮음',high:row.high||'높음',desc:row.desc||'',score};
 });
 const validRows=rows.filter(r=>r.score>=1&&r.score<=5);
 const hasScores=validRows.length>0;
 const noteText=!isLiq?(w.notes||t?.note||''):'';
 if(!hasScores&&!noteText)return '';
 const titleText=hasOfficialScores?'보틀벙커 공식 맛 · 향 프로필':'맛 · 향 프로필';
 const subText=merged?.hasMine
  ?'내 시음 기록 반영'
  :hasOfficialScores
   ?'공식 데이터 · 1~5단계'
   :merged?.quality>=3
    ?'공식 데이터 기반'
    :merged?.quality>=2
     ?'품종 · 스타일 분석'
     :'주종 기본 팔레트';
 const meters=hasScores?'<div class="bb-meters">'+validRows.map(r=>{
  const dots=[1,2,3,4,5].map(i=>'<i class="bb-dot '+(i<=r.score?'on':'')+'"></i>').join('');
  return '<div class="bb-row"'+(r.desc?' title="'+esc(r.desc)+'"':'')+'><strong>'+esc(r.key)+'</strong><span class="bb-pole low">'+esc(r.low)+'</span><span class="bb-dots" aria-label="'+esc(r.key)+' '+r.score+'/5">'+dots+'</span><span class="bb-pole high">'+esc(r.high)+'</span><span class="bb-val">'+r.score+'/5</span></div>';
 }).join('')+'</div>':'';
 const sortedAromas=merged?.aromas?.size?[...merged.aromas.entries()].sort((a,b)=>b[1].intensity-a[1].intensity).slice(0,12):[];
 const aromaHtml=sortedAromas.length
  ?'<div class="bb-aroma-sub"><span class="bb-aroma-k">대표 향</span><div class="fl-detail-tags">'
    +sortedAromas.map(([name,info])=>'<span class="fl-dtag'+(info.intensity===3?' is-strong':'')+(info.mine?' is-mine':'')+'">'+esc(name)+' <i>'+intensityDots(info.intensity)+'</i></span>').join('')
   +'</div></div>'
  :'';
 const noteHtml=noteText?'<p class="bb-note">'+esc(noteText)+'</p>':'';
 if(!hasScores&&!aromaHtml&&!noteText)return '';
 return '<section class="bb-profile"><div class="bb-head"><strong>'+titleText+'</strong><small>'+subText+'</small></div>'+meters+aromaHtml+noteHtml+'</section>';
}
async function openWine(w,{fromHistory=false}={}){
 if(!w)return;
 recordRecentItem(w.id);
 detail(w,{fromHistory});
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
 const resolvedPair=resolveDrinkPairings(w,{getMergedFlavor,bunkerTaste,liquorProfile});
 const officialPairings=resolvedPair.items.map(x=>x.label);
 const mergedFlav=getMergedFlavor(w,null,true);
 const hintAromas=mergedFlav?.aromas?.size
  ?[...mergedFlav.aromas.entries()].sort((a,b)=>(b[1].intensity||0)-(a[1].intensity||0)).slice(0,4).map(([nm])=>nm)
  :[];
 $('#tastingDialogTitle').textContent=(editingNote?'시음 노트 수정':'시음 노트 작성')+' · '+w.name;
 const ownedQtyBefore=!editingNote?Number(cellarMap.get(String(w.id))?.qty||0):0;
 let deductCount=ownedQtyBefore>0?1:0;
 mountTastingSheet(host,{
  wine:w,
  nextNumber:notes.length+1,
  initialNote:editingNote,
  officialPairings,
  officialProfile:lp,
  hintAromas,
  onSubmit:async entry=>{
   const toDeduct=ownedQtyBefore>0?Math.max(0,Math.min(ownedQtyBefore,deductCount)):0;
   await save(entry);
   if(toDeduct>0)adjustCellarItemQty(w.id,-toDeduct);
   dlg.close();
   notes=await loadNotesSafe();
   profile();
   render();
   if($('#detail').open&&active===w)detail(w);
   showToast(toDeduct>0?'시음 기록을 저장하고 보유 수량을 '+toDeduct+'병 차감했어요.':'시음 기록이 저장되었습니다.',{type:'info',duration:2600});
   scheduleAutoDriveSync();
  },
  onCancel:()=>dlg.close()
 });
 if(ownedQtyBefore>0){
  const deductBar=document.createElement('div');
  deductBar.className='ts-cellar-deduct-bar';
  deductBar.innerHTML='<span class="ts-cd-label">🍾 내가 가진 <strong>'+ownedQtyBefore+'병</strong> 중</span>'
   +'<div class="ts-cd-stepper" role="group" aria-label="마신 병 수 조절">'
    +'<button type="button" class="dq-cs-btn" id="tsDeductDec" aria-label="마신 병 수 줄이기">−</button>'
    +'<strong class="ts-cd-val" id="tsDeductVal">1병</strong>'
    +'<button type="button" class="dq-cs-btn" id="tsDeductInc" aria-label="마신 병 수 늘리기">+</button>'
   +'</div>'
   +'<span class="ts-cd-suffix" id="tsDeductSuffix">마셨어요 <small>(남음 '+(ownedQtyBefore-1)+'병)</small></span>';
  const syncDeductUi=()=>{
   const valEl=deductBar.querySelector('#tsDeductVal');
   const sufEl=deductBar.querySelector('#tsDeductSuffix');
   const decBtn=deductBar.querySelector('#tsDeductDec');
   const incBtn=deductBar.querySelector('#tsDeductInc');
   if(valEl)valEl.textContent=deductCount+'병';
   if(sufEl){
    sufEl.innerHTML=deductCount>0
     ?'마셨어요 <small>(남음 '+(ownedQtyBefore-deductCount)+'병)</small>'
     :'<small>보유 수량 그대로 유지</small>';
   }
   if(decBtn)decBtn.disabled=deductCount<=0;
   if(incBtn)incBtn.disabled=deductCount>=ownedQtyBefore;
   deductBar.classList.toggle('is-zero',deductCount===0);
  };
  deductBar.addEventListener('click',e=>{
   if(e.target.closest('#tsDeductDec')&&deductCount>0){deductCount-=1;syncDeductUi()}
   else if(e.target.closest('#tsDeductInc')&&deductCount<ownedQtyBefore){deductCount+=1;syncDeductUi()}
  });
  syncDeductUi();
  host.prepend(deductBar);
 }
 if(!dlg.open)dlg.showModal();
 dlg.scrollTop=0;
 host.scrollTop=0;
}
$('#tastingDialog').onclose=()=>{$('#tastingHost').innerHTML=''};
function renderDetailPairingBox(w){
 const res=resolveDrinkPairings(w,{getMergedFlavor,bunkerTaste,liquorProfile});
 if(!res?.items?.length)return '';
 const badgeCls=res.source==='official'?'is-official':res.source==='extracted'?'is-extracted':'is-inferred';
 return '<section class="bb-taste pair-detail-box">'
  +'<div class="bb-head"><strong>어울리는 음식 · 페어링</strong><span class="pair-src-badge '+badgeCls+'">'+esc(res.sourceLabel)+'</span></div>'
  +'<div class="pair-chip-row">'
   +res.items.map(it=>it.foodKey
    ?'<button type="button" class="pair-chip is-clickable" data-pair-food="'+esc(it.foodKey)+'" title="'+esc(it.label)+'에 어울리는 술 더 보기"><span>'+it.icon+'</span><span>'+esc(it.label)+'</span><i aria-hidden="true">→</i></button>'
    :'<span class="pair-chip"><span>'+it.icon+'</span><span>'+esc(it.label)+'</span></span>'
   ).join('')
  +'</div>'
 +'</section>';
}
function renderExtractedFlavorBox(w,personalNotes){
 const merged=getMergedFlavor(w,personalNotes,true);
 if(!merged||!merged.aromas.size)return '';
 const sortedAromas=[...merged.aromas.entries()].sort((a,b)=>b[1].intensity-a[1].intensity);
 const srcLabel=merged.hasMine?'공식 · 커뮤니티 + 내 시음기록 태그':merged.quality>=3?'보틀벙커 · Vivino 공식 추출 향·강도':merged.quality>=2?'공식 설명 · 품종·스타일 분석 향·강도':'주종 전용 기본 맛·향 팔레트';
 return '<section class="bb-taste fl-detail-box">'
  +'<div class="bb-head"><strong>추출된 향 태그 · 강도</strong><span>'+esc(srcLabel)+'</span></div>'
  +'<div class="fl-detail-tags">'
   +sortedAromas.slice(0,14).map(([name,info])=>'<span class="fl-dtag'+(info.intensity===3?' is-strong':'')+(info.mine?' is-mine':'')+'">'+esc(name)+' <i>'+intensityDots(info.intensity)+'</i></span>').join('')
  +'</div>'
 +'</section>';
}
function findSimilarItems(w,limit=4){
 const targetProf=profileKeyForItem(w);
 const targetFlav=getMergedFlavor(w,null,true);
 const targetPrice=Number(w.price)||0;
 const targetNameNorm=String(w.name||'').replace(/\s+/g,'').toLowerCase();
 const profObj=SHEET_PROFILES[targetProf]||SHEET_PROFILES.wine;
 const axes=profObj.radarOrder||[];
 const tVec=axes.map(k=>Number(targetFlav?.taste?.[k]?.val||0));
 const tNorm=Math.hypot(...tVec);
 const tAromas=targetFlav?.aromas||new Map();
 const candidates=[];
 const seenNames=new Set([targetNameNorm]);
 const scanPool=(loMult,hiMult)=>{
  for(const x of data){
   if(x.id===w.id||x.source==='jamsil')continue;
   if(profileKeyForItem(x)!==targetProf)continue;
   const xp=Number(x.price)||0;
   if(targetPrice>0&&xp>0&&(xp<targetPrice*loMult||xp>targetPrice*hiMult))continue;
   const nm=String(x.name||'').replace(/\s+/g,'').toLowerCase();
   if(seenNames.has(nm))continue;
   const xf=getMergedFlavor(x,null,true);
   if(!xf)continue;
   let tasteSim=0.5;
   if(tNorm>0){
    const xVec=axes.map(k=>Number(xf.taste?.[k]?.val||0));
    const xNorm=Math.hypot(...xVec);
    if(xNorm>0){
     let dot=0;
     for(let i=0;i<axes.length;i++)dot+=tVec[i]*xVec[i];
     tasteSim=dot/(tNorm*xNorm);
    }
   }
   let aromaSim=0;
   if(tAromas.size&&xf.aromas?.size){
    let inter=0,uni=0;
    const allKeys=new Set([...tAromas.keys(),...xf.aromas.keys()]);
    for(const k of allKeys){
     const a=tAromas.get(k)?.intensity||0;
     const b=xf.aromas.get(k)?.intensity||0;
     inter+=Math.min(a,b);
     uni+=Math.max(a,b);
    }
    aromaSim=uni>0?inter/uni:0;
   }
   const priceSim=targetPrice>0&&xp>0?Math.max(0,1-Math.abs(xp-targetPrice)/Math.max(targetPrice,15000)):0.5;
   const inStockBonus=stock(x)[0]==='in'?10:0;
   const kindBonus=w.kind&&x.kind===w.kind?6:0;
   const ratingBonus=x.rating?Math.min(6,(Number(x.rating)-3.5)*4):0;
   const pct=Math.max(60,Math.min(99,Math.round(tasteSim*62+aromaSim*38)));
   const score=tasteSim*55+aromaSim*32+priceSim*10+inStockBonus+kindBonus+ratingBonus;
   candidates.push({item:x,score,pct});
   seenNames.add(nm);
  }
 };
 scanPool(0.65,1.4);
 if(candidates.length<limit)scanPool(0.45,1.8);
 candidates.sort((a,b)=>b.score-a.score);
 return candidates.slice(0,limit);
}
function renderSimilarSection(w){
 const sims=findSimilarItems(w,4);
 if(!sims.length)return '';
 return '<section class="sim-rec-box">'
  +'<div class="bb-head"><strong>비슷한 맛 · 비슷한 가격대 추천</strong><span>'+esc(w.kind||'같은 주종')+' · 맛·향 유사도 순</span></div>'
  +'<div class="sim-rec-grid">'
   +sims.map(({item,pct})=>{
    const vBadge=specialVolumeBadge(item);
    const vHtml=vBadge?'<span class="vol-pill is-'+vBadge.kind+'">'+esc(vBadge.label)+'</span>':'';
    const rHtml=item.rating?'<span class="sim-rating">'+renderRatingSourceIcon(item)+'★ '+Number(item.rating).toFixed(1)+'</span>':'';
    return '<button type="button" class="sim-card" data-sim-open="'+esc(item.id)+'">'
     +'<span class="sim-thumb">'+img(item)+'</span>'
     +'<span class="sim-body">'
      +'<span class="sim-top"><span class="sim-match">맛 '+pct+'% 유사</span>'+rHtml+'</span>'
      +'<span class="sim-title"><b>'+esc(item.name)+'</b>'+vHtml+'</span>'
      +'<span class="sim-price">'+money(item.price)+'</span>'
     +'</span>'
    +'</button>';
   }).join('')
  +'</div>'
 +'</section>';
}
let _valRankCacheLen=0,_valRankSorted=[];
function getValueTopPct(val){
 if(val==null||!Number.isFinite(val))return null;
 if(_valRankCacheLen!==data.length){
  const arr=[];
  for(const x of data){const v=value(x);if(v!=null&&Number.isFinite(v))arr.push(v)}
  arr.sort((a,b)=>a-b);
  _valRankSorted=arr;
  _valRankCacheLen=data.length;
 }
 const n=_valRankSorted.length;
 if(!n)return null;
 // Binary search upper bound for O(log N) percentile
 let lo=0,hi=n;
 while(lo<hi){const mid=(lo+hi)>>1;if(_valRankSorted[mid]<=val)lo=mid+1;else hi=mid}
 const pct=Math.max(0.1,Math.min(100,((n-lo+1)/n)*100));
 return pct;
}
function valueGradeFromScore(v){
 if(v==null)return null;
 const topPct=getValueTopPct(v);
 if(topPct==null)return null;
 const pctLabel=topPct<1?'상위 1%':('상위 '+Math.round(topPct)+'%');
 if(topPct<=2)return {grade:'S',label:'최상 가성비 · '+pctLabel,cls:'is-grade-s'};
 if(topPct<=15)return {grade:'A',label:'우수 가성비 · '+pctLabel,cls:'is-grade-a'};
 if(topPct<=55)return {grade:'B',label:'적정 가격대 · '+pctLabel,cls:'is-grade-b'};
 return {grade:'C',label:'가격대 있음',cls:'is-grade-c'};
}
function renderDetailRatingsStrip(w,sortedNotes){
 const items=[];
 const seenKeys=new Set();
 const AUTH={vivino:1,dailyshot:2,cellar:3};
 const NAMES={vivino:'Vivino',dailyshot:'데일리샷',cellar:'Cellar Notes'};
 if(Number(w.rating)>0){
  const k=ratingSourceKey(w);
  seenKeys.add(k);
  items.push({
   key:k,
   auth:AUTH[k]??9,
   name:NAMES[k]||'평점',
   score:Number(w.rating).toFixed(1),
   countText:Number(w.ratingCount)>0?Number(w.ratingCount).toLocaleString('ko-KR')+'건':'',
   url:w.ratingUrl||'',
   isMine:false,
  });
 }
 if(Number(w.other)>0&&!seenKeys.has('dailyshot')){
  seenKeys.add('dailyshot');
  items.push({
   key:'dailyshot',
   auth:AUTH.dailyshot,
   name:'데일리샷',
   score:Number(w.other).toFixed(1),
   countText:Number(w.otherCount)>0?Number(w.otherCount).toLocaleString('ko-KR')+'건':'',
   url:'',
   isMine:false,
  });
 }
 if(Array.isArray(sortedNotes)&&sortedNotes.length){
  const vals=sortedNotes.map(n=>Number(n.stars)).filter(v=>Number.isFinite(v)&&v>0);
  if(vals.length){
   const avg=vals.reduce((a,b)=>a+b,0)/vals.length;
   items.push({
    key:'cellar',
    auth:4,
    name:'내 평점',
    score:avg.toFixed(1),
    countText:vals.length+'회',
    url:'',
    isMine:true,
   });
  }
 }
 if(!items.length){
  return '<div class="detail-rating-strip"><span class="dr-pill is-empty">평점 미확인</span></div>';
 }
 items.sort((a,b)=>a.auth-b.auth);
 return '<div class="detail-rating-strip" aria-label="사이트별 평점">'
  +items.map(it=>{
   const meta=RATING_SOURCE_META[it.key]||RATING_SOURCE_META.cellar;
   const cls='dr-pill '+meta.cls+(it.isMine?' is-mine':'');
   const inner='<span class="dr-ico">'+meta.svg+'</span>'
    +'<span class="dr-name">'+esc(it.name)+'</span>'
    +'<strong class="dr-score">★ '+esc(it.score)+'</strong>'
    +(it.countText?'<span class="dr-cnt">'+esc(it.countText)+'</span>':'')
    +(it.url?'<span class="dr-ext" aria-hidden="true">↗</span>':'');
   return it.url
    ?'<a class="'+cls+'" href="'+esc(it.url)+'" target="_blank" rel="noopener" title="'+esc(it.name)+' 평점 보기">'+inner+'</a>'
    :'<span class="'+cls+'">'+inner+'</span>';
  }).join('')
 +'</div>';
}
function detail(w,{fromHistory=false}={}){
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
 const baseVal=value(w);
 const recBonus=Math.round(getTasteBonus(w).bonus);
 const hasTasteNotes=Boolean(userTasteProfile?.hasTasteSignals);
 const tasteGrade=(bonus,pct)=>{
  if(!hasTasteNotes)return null;
  if(bonus>=12||(pct!=null&&pct>=88))return {grade:'S',label:'취향 저격',cls:'is-grade-s'};
  if(bonus>=4||(pct!=null&&pct>=72))return {grade:'A',label:'잘 맞을 듯',cls:'is-grade-a'};
  if(bonus>=-4)return {grade:'B',label:'무난해요',cls:'is-grade-b'};
  return {grade:'C',label:'새로운 도전',cls:'is-grade-c'};
 };
 const matchPct=userTasteProfile?.readyForMatch?computeTasteMatch(w,userTasteProfile,sorted):null;
 const valG=valueGradeFromScore(baseVal);
 const tasteG=tasteGrade(recBonus,matchPct);
 const nonEmptyEntries=obj=>Object.entries(obj).filter(([,v])=>v!=null&&String(v).trim()!==''&&String(v).trim()!=='미확인');
 const basicFacts=nonEmptyEntries(isLiq
  ?{'주종':w.kind,'생산국':lp?.country||w.country,'증류소 · 양조장':lp?.dist,'알코올 도수':lp?.alc?lp.alc+'%':null,'용량':vol?vol+'ml':null,...(lp?.sake?{'정미보합률':lp.ricePr!=null?lp.ricePr+'%':null,'일본주도 (SMV)':lp.smv!=null?(lp.smv>0?'+'+lp.smv:String(lp.smv)):null}:{}),'재고 상태':scope(w)+' · '+stockLabels[stock(w)[0]]}
  :{'생산국':w.country,'생산지역':w.region,'생산자':w.producer,'품종':grapeDisplay,'빈티지':w.vintage,'알코올 도수':w.alc?String(w.alc).replace(/%?$/,'%'):null,...(vol&&vol!==stdVol?{'용량':vol+'ml'}:{}),'재고 상태':scope(w)+' · '+stockLabels[stock(w)[0]]});
 const offerRows=(Array.isArray(w.offers)&&w.offers.length)
  ?w.offers
  :(w.price>0?[[w.source==='dailyshot'?(w.pickupLabel||'데일리샷 픽업'):w.source==='jamsil'?'보틀벙커 잠실':'보틀벙커',w.price,w.basePrice||w.price,stock(w)[0],w.url||'',w.source]]:[]);
 const topOffers=offerRows.slice(0,3);
 const storeCodes=new Set();
 function storeStockHtml(o){
  if(isLiq||!['official','bottlebunker','jamsil'].includes(o[5]))return '';
  const code=itemCode({url:o[4]})||(w.source==='official'&&o[5]!=='jamsil'?itemCode(w):null);
  if(!code||!/^\d+$/.test(code)||storeCodes.has(code))return '';
  storeCodes.add(code);
  return '<div class="pc-stores" data-item-code="'+code+'" aria-live="polite">지점 재고 확인 중…</div>';
 }
 const maxOfferPrice=offerRows.reduce((m,o)=>Math.max(m,Number(o[1])||0),0);
 const saveDiff=offerRows.length>=2&&maxOfferPrice>w.price?maxOfferPrice-w.price:0;
 const priceCompareHtml=offerRows.length
  ?'<div class="price-compare-box">'
    +'<div class="pc-head">'
      +'<span class="pc-kicker">'+(offerRows.length>=2?'어디서 살까요':'구매처 안내')+'</span>'
      +(saveDiff>0?'<span class="pc-diff">-'+saveDiff.toLocaleString('ko-KR')+'원</span>':'')
    +'</div>'
    +'<ul class="pc-list">'
      +topOffers.map((o,idx)=>{
        const stCls=o[3]==='in'?'is-in':o[3]==='out'?'is-out':'';
        const href=o[4]?esc(o[4]):'#';
        return '<li class="pc-row'+(idx===0?' is-best':'')+'">'
          +'<a href="'+href+'" target="_blank" rel="noopener" title="'+esc(o[0])+' · '+(o[3]==='in'?'재고 있음':o[3]==='out'?'품절':'미확인')+'">'
            +'<span class="pc-rank">'+(idx+1)+'</span>'
            +'<span class="pc-channel">'+esc(o[0])+'</span>'
            +'<span class="pc-dot '+stCls+'" aria-hidden="true"></span>'
            +'<strong class="pc-price">'+money(o[1])+'</strong>'
            +'<span class="pc-go" aria-hidden="true">↗</span>'
          +'</a>'
          +storeStockHtml(o)
        +'</li>';
      }).join('')
    +'</ul>'
  +'</div>'
  :'';
 const equivPriceHtml=effPrice&&effPrice!==Number(w.price)?' <span class="detail-equiv-price">('+stdVol+'ml 환산 '+money(effPrice)+')</span>':'';
 const dropInfo=priceDropBadge(w);
 const detailDropHtml=dropInfo
  ?' <span class="detail-drop-badge'+(dropInfo.isRecent?' is-recent':'')+'" title="'+dropInfo.title+'">'+(dropInfo.isRecent?'<i aria-hidden="true">↘</i> ':'')+dropInfo.label+'</span>'
  :(offerRows.length>=2?' <span class="detail-low-tag">최저가 비교</span>':'');
 const detailPriceHtml=(w.discountPct>=1
  ?'<del class="detail-del">'+money(w.basePrice)+'</del> <strong>'+money(w.price)+'</strong> <span class="detail-dc-pill">'+w.discountPct+'% OFF'+(w.saleUntil?' · ~'+esc(w.saleUntil):'')+'</span>'+detailDropHtml
  :'<strong>'+money(w.price)+'</strong>'+detailDropHtml)+equivPriceHtml;
 const wideFactKeys=new Set(['품종','증류소 · 양조장']);
 const renderFactTiles=entries=>entries.map(([k,v])=>'<div class="fact-tile'+(wideFactKeys.has(k)?' is-wide':'')+'"><span class="fact-k">'+esc(k)+'</span><strong class="fact-v">'+esc(show(v))+'</strong></div>').join('');
 const renderGradeTile=(title,g,badgeText)=>g?'<div class="fact-tile fact-tile--grade '+g.cls+'"><span class="fact-k">'+esc(title)+'</span><span class="fact-grade-row"><em class="grade-badge '+g.cls+'">'+esc(badgeText??g.grade)+'</em><strong class="fact-v">'+esc(g.label)+'</strong></span></div>':'';
 const gradeTilesHtml=renderGradeTile('가성비',valG,baseVal!=null?String(baseVal):null)+renderGradeTile('취향 추천',tasteG);
 const factsHtml=(basicFacts.length||gradeTilesHtml)
  ?'<section class="facts-2layer">'
    +'<div class="facts-basic-box">'
     +'<div class="facts-sec-head"><strong>기본 정보</strong><span>한눈에 보는 핵심 스펙</span></div>'
     +'<div class="facts-grid">'+gradeTilesHtml+renderFactTiles(basicFacts)+'</div>'
    +'</div>'
   +'</section>'
  :'';
 const detailEnHtml=w.en?'<span class="detail-en">'+esc(w.en)+'</span>':'';
 const wished=wishlistSet.has(String(w.id));
 const ownedQty=Number(cellarMap.get(String(w.id))?.qty||0);
 const cellarActionHtml=ownedQty>0
  ?'<div class="dq-cellar-stepper" role="group" aria-label="보유 병 수 조절">'
    +'<span class="dq-cs-label">🍾 보유 중</span>'
    +'<button type="button" class="dq-cs-btn" id="detailCellarDec" aria-label="1병 줄이기">−</button>'
    +'<strong class="dq-cs-qty">'+ownedQty+'병</strong>'
    +'<button type="button" class="dq-cs-btn" id="detailCellarInc" aria-label="1병 늘리기">+</button>'
   +'</div>'
  :'<button type="button" class="dq-btn dq-cellar-btn" id="detailCellarAdd">🛒 구매했어요</button>';
 const matchBadgeHtml=matchPct!=null?'<span class="detail-match-badge'+(matchPct>=85?' is-high':'')+'">내 취향 '+matchPct+'% 일치</span>':'';
 const detailVolBadge=specialVolumeBadge(w);
 const detailVolBadgeHtml=detailVolBadge?'<span class="vol-pill is-'+detailVolBadge.kind+'" title="용량 '+detailVolBadge.vol+'ml">'+esc(detailVolBadge.label)+'</span>':'';
 const detailRatingsHtml=renderDetailRatingsStrip(w,sorted);
 $('#inside').innerHTML=
  '<div class="detail-hero">'
   +'<div class="mini">'+img(w)+'</div>'
   +'<div class="detail-title">'
    +'<small>'+esc(w.source==='dailyshot'?(w.pickupLabel||'데일리샷')+' · '+(w.kind||'주류'):isLiq?'보틀벙커 공식 · '+(w.kind||'주류'):w.source==='official'?'공식 카탈로그':'데일리샷 잠실점 등재')+'</small>'
    +'<h2>'+esc(w.name)+detailVolBadgeHtml+'</h2>'
    +'<div class="detail-sub">'+detailEnHtml+'<span class="detail-price">'+detailPriceHtml+'</span></div>'
    +detailRatingsHtml
    +'<div class="detail-quick-actions">'
     +'<button type="button" class="dq-btn'+(wished?' active-wish':'')+'" id="detailWishBtn">'+(wished?'♥ 찜됨':'♡ 찜하기')+'</button>'
     +cellarActionHtml
     +'<button type="button" class="dq-btn dq-share-btn" id="detailShareBtn" title="이 술 링크 공유">🔗 공유</button>'
     +matchBadgeHtml
    +'</div>'
    +(!offerRows.length&&w.url?'<p class="detail-links"><a target="_blank" rel="noopener" href="'+esc(w.url)+'">상품 보기 ↗</a></p>':'')
   +'</div>'
   +priceCompareHtml
  +'</div>'
  +'<section class="ts-journal-top'+(sorted.length?'':' is-empty')+'">'
   +'<div class="ts-journal-head">'
    +'<div class="ts-jh-copy"><h3>'+(sorted.length?'시음 기록 · '+sorted.length+'회':'아직 기록이 없어요')+'</h3>'+(sorted.length?'':'<p class="ts-empty-hint">별점과 향·맛을 간단히 기록해 두세요.</p>')+'</div>'
    +'<button type="button" class="ts-open-btn" id="openComposer">+ 시음 노트 쓰기</button>'
   +'</div>'
   +(sorted.length?'<div class="ts-saved-list" id="savedList">'+sorted.map(renderSavedNote).join('')+'</div>':'')
  +'</section>'
  +renderUniversalTasteProfile(w,sorted)
  +(isLiq?renderLiquorProfile(w):'')
  +renderDetailPairingBox(w)
  +renderSimilarSection(w)
  +factsHtml;
 $('#inside').querySelectorAll('.pc-stores').forEach(loadStoreStock);
 if(!wasOpen){
  $('#detail').showModal();
  if(!fromHistory)syncAppHistory({push:true,modal:'detail',wine:String(w.id)});
 }else if(prevId!==w.id&&!fromHistory){
  syncAppHistory({push:false,modal:'detail',wine:String(w.id)});
 }
 if(!wasOpen||prevId!==w.id){$('#inside').scrollTop=0;$('#detail').scrollTop=0}
 $('#inside').onclick=e=>{
  const pairBtn=e.target.closest('[data-pair-food]');
  if(pairBtn){
   const boost=findFoodBoostByKey(pairBtn.dataset.pairFood);
   if(boost){
    $('#detail').close();
    addRecBoost(boost);
    page=0;visibleCount=pageSize;
    render();
    window.scrollTo({top:0,behavior:'smooth'});
    showToast(boost.badge+'에 잘 어울리는 술을 모았어요',{type:'info',duration:2600});
   }
   return;
  }
  const simBtn=e.target.closest('[data-sim-open]');
  if(simBtn){
   const target=byId.get(simBtn.dataset.simOpen);
   if(target)openWine(target);
   return;
  }
  const dsLink=e.target.closest('a[href^="https://dailyshot.co/"]');
  if(dsLink&&/Android/i.test(navigator.userAgent||'')){
   e.preventDefault();
   const rawUrl=dsLink.getAttribute('href');
   try{
    const u=new URL(rawUrl);
    const intentUrl='intent://'+u.host+u.pathname+u.search
     +'#Intent;scheme=https;package=shaker.bar.com;S.browser_fallback_url='+encodeURIComponent(rawUrl)+';end';
    location.href=intentUrl;
   }catch{
    window.open(rawUrl,'_blank','noopener');
   }
  }
 };
 $('#detailWishBtn').onclick=()=>handleWishToggle(w.id);
 $('#detailCellarAdd')?.addEventListener('click',()=>handleCellarChange(w.id,1));
 $('#detailCellarDec')?.addEventListener('click',()=>handleCellarChange(w.id,ownedQty-1));
 $('#detailCellarInc')?.addEventListener('click',()=>handleCellarChange(w.id,ownedQty+1));
 $('#detailShareBtn').onclick=async()=>{
  const shareUrl=new URL(location.href);
  shareUrl.search='';
  shareUrl.searchParams.set('wine',String(w.id));
  const urlStr=shareUrl.toString();
  const priceText=w.price?money(w.price):'';
  const shareText=[w.name,priceText,w.rating?'★'+Number(w.rating).toFixed(1):''].filter(Boolean).join(' · ');
  try{
   if(navigator.share){
    await navigator.share({title:w.name+' · Cellar Notes',text:shareText,url:urlStr});
    return;
   }
  }catch(err){
   if(err?.name==='AbortError')return;
  }
  try{
   if(navigator.clipboard&&navigator.clipboard.writeText){
    await navigator.clipboard.writeText(urlStr);
    showToast('🔗 링크를 복사했어요 · 친구에게 바로 공유해 보세요',{type:'info',duration:2500});
    return;
   }
  }catch{}
  const ta=document.createElement('textarea');
  ta.value=urlStr;ta.style.position='fixed';ta.style.opacity='0';
  document.body.appendChild(ta);ta.select();
  try{document.execCommand('copy');showToast('🔗 링크를 복사했어요 · 친구에게 바로 공유해 보세요',{type:'info',duration:2500})}
  catch{showToast('주소창의 링크를 복사해 공유해 주세요.',{type:'warn',duration:2600})}
  finally{ta.remove()}
 };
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
function cloudDisplayName(user){
 if(!user)return '';
 const full=user.user_metadata?.full_name||user.user_metadata?.name||'';
 if(full){
  const short=full.trim().slice(0,10);
  return full.trim().length>10?short+'…':short;
 }
 const email=String(user.email||'');
 const id=email.split('@')[0]||'';
 return id.length>12?id.slice(0,12)+'…':(id||'로그인됨');
}
function updateSyncHeaderBtn(stateText=''){
 const btn=$('#syncOpen');
 if(!btn)return;
 if(stateText){
  btn.textContent=stateText;
  btn.classList.add('is-synced');
  btn.classList.remove('is-expired');
  return;
 }
 if(isSupabaseSignedIn()){
  btn.textContent='● '+cloudDisplayName(getSupabaseUser());
  btn.classList.add('is-synced');
  btn.classList.remove('is-expired');
 }else if(isDriveConnected()){
  btn.textContent='☁️ 동기화됨';
  btn.classList.add('is-synced');
  btn.classList.remove('is-expired');
 }else if(wasDriveLinked()){
  btn.textContent='☁️ 재연결';
  btn.classList.remove('is-synced');
  btn.classList.add('is-expired');
 }else{
  btn.textContent='로그인';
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
 const sbOn=isSupabaseSignedIn();
 const gdOn=isDriveConnected();
 if(!sbOn&&!gdOn){updateSyncHeaderBtn();return}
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
  let anyChanged=false,pulledSum=0,deletedSum=0;
  if(sbOn){
   const sbRes=await syncSupabaseCloud({silent:true});
   if(sbRes?.changed){
    anyChanged=true;
    pulledSum+=sbRes.pulled||0;
    deletedSum+=sbRes.deleted||0;
   }
  }
  if(gdOn){
   const res=await syncGoogleDrive(getSavedClientId(),()=>{},{silent:true});
   if(res?.changed){
    anyChanged=true;
    pulledSum+=res.pulled||0;
    deletedSum+=res.deleted||0;
   }
   if(res?.conflicts>0)notifySyncConflicts(res);
  }
  lastBgSyncAt=Date.now();
  if(anyChanged){
   notes=await loadNotesSafe();
   profile();render();
   if($('#detail').open&&active&&!$('#tastingDialog').open)detail(active);
   if(notifyIfPulled&&(pulledSum>0||deletedSum>0)){
    const bits=[];
    if(pulledSum)bits.push('받음 '+pulledSum+'건');
    if(deletedSum)bits.push('삭제 '+deletedSum+'건');
    showToast('☁️ 다른 기기 변경사항 반영 ('+bits.join(' · ')+')',{type:'info',duration:3200});
   }
  }
 }catch(err){
  if(reason==='save'||reason==='signin'){
   showToast('클라우드 자동 동기화 지연 · '+friendlyError(err),{type:'warn',duration:4500});
  }
 }finally{
  autoSyncBusy=false;
  updateSyncHeaderBtn();
  if($('#sync')?.open){updateCloudUi();updateDriveUi();}
  if(pendingSaveResync){
   pendingSaveResync=false;
   scheduleAutoDriveSync();
  }
 }
}
function scheduleAutoDriveSync(){
 if((!isSupabaseSignedIn()&&!isDriveConnected())||typeof navigator!=='undefined'&&navigator.onLine===false)return;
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
function updateCloudUi(){
 const meta=$('#cloudMeta'),signInBtn=$('#cloudSignInBtn'),syncNowBtn=$('#cloudSyncNowBtn'),signOutBtn=$('#cloudSignOutBtn'),delBtn=$('#cloudDeleteBtn');
 const user=getSupabaseUser();
 const signedIn=isSupabaseSignedIn();
 if(signInBtn)signInBtn.hidden=signedIn;
 if(syncNowBtn)syncNowBtn.hidden=!signedIn;
 if(signOutBtn)signOutBtn.hidden=!signedIn;
 if(delBtn)delBtn.hidden=!signedIn;
 if(meta){
  if(signedIn){
   const last=getLastCloudSync();
   const formatted=last?new Date(last).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'}):'동기화 대기 중';
   meta.textContent='● 로그인 유지 중 · '+(user?.email||cloudDisplayName(user))+' · 마지막 '+formatted;
   meta.hidden=false;
  }else{
   meta.hidden=true;
  }
 }
 updateSyncHeaderBtn();
}
updateCloudUi();
updateSyncHeaderBtn();
for(const t of document.querySelectorAll('[data-sync-tab]')){
 t.onclick=()=>{
  const mode=t.dataset.syncTab;
  for(const b of document.querySelectorAll('[data-sync-tab]')){const on=b.dataset.syncTab===mode;b.classList.toggle('active',on);b.setAttribute('aria-selected',String(on))}
  const cloudP=$('#syncPanelCloud');
  if(cloudP)cloudP.hidden=mode!=='cloud';
  $('#syncPanelGdrive').hidden=mode!=='gdrive';
  $('#syncPanelBackup').hidden=mode!=='backup';
  $('#syncPanelS3').hidden=mode!=='s3';
  $('#syncStatus').textContent='';
 };
}
$('#cloudSignInBtn')?.addEventListener('click',async()=>{
 const btn=$('#cloudSignInBtn');
 btn.disabled=true;
 $('#syncStatus').textContent='Google 로그인 페이지로 이동 중…';
 try{
  await signInWithGoogle();
 }catch(err){
  $('#syncStatus').textContent='로그인 시작 실패 · '+friendlyError(err);
  btn.disabled=false;
 }
});
$('#cloudSyncNowBtn')?.addEventListener('click',async()=>{
 const btn=$('#cloudSyncNowBtn');
 btn.disabled=true;
 $('#syncStatus').textContent='클라우드 동기화 중…';
 try{
  const res=await syncSupabaseCloud({silent:false});
  lastBgSyncAt=Date.now();
  notes=await loadNotesSafe();
  profile();render();
  if($('#detail').open&&active&&!$('#tastingDialog').open)detail(active);
  updateCloudUi();
  $('#syncStatus').textContent=res?.message||'클라우드 동기화 완료';
 }catch(err){
  $('#syncStatus').textContent='동기화 실패 · '+friendlyError(err);
 }finally{
  btn.disabled=false;
 }
});
$('#cloudSignOutBtn')?.addEventListener('click',async()=>{
 try{
  await signOutSupabase();
  updateCloudUi();
  $('#syncStatus').textContent='로그아웃되었습니다. (이 기기의 기록은 그대로 유지됩니다.)';
 }catch(err){
  $('#syncStatus').textContent='로그아웃 실패 · '+friendlyError(err);
 }
});
$('#cloudDeleteBtn')?.addEventListener('click',async()=>{
 if(!confirm('클라우드 서버에 저장된 내 시음 노트·찜·보유 술 데이터를 모두 삭제하고 로그아웃할까요?\n(현재 기기의 로컬 기록은 유지됩니다.)'))return;
 const btn=$('#cloudDeleteBtn');
 btn.disabled=true;
 $('#syncStatus').textContent='클라우드 데이터 삭제 중…';
 try{
  await deleteSupabaseCloudData();
  updateCloudUi();
  $('#syncStatus').textContent='클라우드 데이터를 삭제하고 로그아웃했습니다.';
 }catch(err){
  $('#syncStatus').textContent='삭제 실패 · '+friendlyError(err);
 }finally{
  btn.disabled=false;
 }
});
initSupabaseAuth(async(user,event)=>{
 updateCloudUi();
 if(user){
  if(event==='SIGNED_IN'){
   showToast('✅ Google 로그인 완료 · 클라우드 자동 동기화가 활성화되었습니다.',{type:'info',duration:3400});
  }
  await runBackgroundDriveSync({reason:event==='SIGNED_IN'?'signin':'resume',notifyIfPulled:true});
 }
});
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
$('#syncOpen').onclick=()=>{updateCloudUi();updateDriveUi();$('#syncStatus').textContent='';$('#sync').showModal()};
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
// ─── Quick 3-Bottle Sommelier ("오늘 뭐 마시지?") ───
const SOM_BUDGETS=[
 {id:'all',label:'전체 예산',range:''},
 {id:'u20',label:'2만 원 이하',range:'0-20000'},
 {id:'20_40',label:'2~4만 원',range:'20000-40000'},
 {id:'40_80',label:'4~8만 원',range:'40000-80000'},
 {id:'80p',label:'8만 원 이상',range:'80000-'},
];
const SOM_MOODS=[
 {id:'meat',icon:'🥩',label:'고기 · 스테이크',foodKeys:['steak','pork_belly'],kinds:['레드와인'],desc:'풍부한 바디와 구조감으로 육즙을 잡아주는 조합'},
 {id:'seafood',icon:'🍣',label:'회 · 해산물',foodKeys:['sashimi','oyster'],kinds:['화이트와인','스파클링와인','사케'],desc:'상큼한 산도와 깔끔한 미네랄이 살아있는 조합'},
 {id:'pasta',icon:'🧀',label:'치즈 · 파스타',foodKeys:['cheese','tomato_pasta','cream_pasta'],kinds:['레드와인','화이트와인','스파클링와인'],desc:'부드럽고 조화로운 밸런스로 식사를 살려주는 조합'},
 {id:'casual',icon:'🍗',label:'치킨 · 야식',foodKeys:['chicken','pizza'],kinds:['스파클링와인','맥주','화이트와인','레드와인'],desc:'기름기를 산뜻하게 씻어내는 청량한 조합'},
 {id:'sweet',icon:'🍰',label:'달달 · 디저트',foodKeys:['cake','fruit'],kinds:['디저트와인','스파클링와인','화이트와인','리큐르'],desc:'기분 좋은 당도와 화사한 과실향이 매력적인 조합'},
 {id:'whisky',icon:'🥃',label:'혼술 · 위스키',foodKeys:['chocolate','nuts'],kinds:['싱글몰트위스키','블렌디드위스키','버번위스키','위스키'],desc:'천천히 음미하기 좋은 깊은 향과 여운의 한 잔'},
];
let somState={budget:'20_40',mood:'meat',offset:0};
function buildSommelierReason(w,moodObj){
 const parts=[];
 const matchPct=userTasteProfile?.readyForMatch?computeTasteMatch(w,userTasteProfile,historyMap.get(String(w.id))||null):null;
 if(matchPct!=null&&matchPct>=80)parts.push('내 취향 '+matchPct+'% 일치');
 const valG=valueGradeFromScore(value(w));
 if(valG&&(valG.grade==='S'||valG.grade==='A'))parts.push(valG.grade==='S'?'최상 가성비(S)':'우수 가성비(A)');
 const drop=priceDropBadge(w);
 if(drop)parts.push(drop.shortLabel);
 const flav=getMergedFlavor(w,null,true);
 if(flav?.aromas?.size){
  const topA=[...flav.aromas.entries()].sort((a,b)=>(b[1]?.intensity||0)-(a[1]?.intensity||0)).slice(0,2).map(([nm])=>nm);
  if(topA.length)parts.push(topA.join('·')+' 향');
 }
 if(parts.length<2&&moodObj)parts.push(moodObj.label+' 추천');
 return parts.slice(0,3).join(' · ');
}
function pickSommelierBottles(budgetId,moodId,offset=0){
 const bObj=SOM_BUDGETS.find(x=>x.id===budgetId)||SOM_BUDGETS[0];
 const mObj=SOM_MOODS.find(x=>x.id===moodId)||SOM_MOODS[0];
 const isStoreOnlyItem=w=>w.source==='dailyshot'&&w.pickupType==='store'&&!w.hasBothPickup;
 const foodBoosts=(mObj.foodKeys||[]).map(k=>findFoodBoostByKey(k)).filter(Boolean);
 const boostCtx={getMergedFlavor,bunkerTaste,getTasteBonus,userTasteProfile};
 const kindSet=new Set(mObj.kinds||[]);
 const basePool=data.filter(w=>{
  if(w.source==='jamsil')return false;
  if(excludeStoreOnly&&isStoreOnlyItem(w))return false;
  if(bObj.range&&!matchesBudget(w.price,bObj.range))return false;
  return true;
 });
 const inStockPool=basePool.filter(w=>stock(w)[0]==='in');
 const pool=inStockPool.length>=6?inStockPool:basePool;
 if(!pool.length)return {picks:[],total:0,bObj,mObj};
 const scored=[];
 for(const w of pool){
  let s=rec(w);
  let foodScore=0;
  if(foodBoosts.length){
   for(const fb of foodBoosts){
    const bs=computeBoostScore(w,[fb],boostCtx);
    if(bs>foodScore)foodScore=bs;
   }
  }
  const kindHit=kindSet.has(w.kind);
  if(kindHit)s+=45;
  else if(foodScore<60)s-=60;
  s+=foodScore*0.95;
  if(mObj.id==='whisky'&&itemCategory(w)==='whisky')s+=50;
  if(mObj.id==='sweet'){
   const sug=Number(getMergedFlavor(w,null,true)?.taste?.['당도']?.val||0);
   if(sug>=3.5)s+=35;
  }
  if(w.rating>=4.0)s+=10;
  scored.push({w,s});
 }
 scored.sort((a,b)=>b.s-a.s);
 // Deduplicate by normalized name & pick diverse top candidates (up to 18)
 const uniqueTop=[];
 const seenNames=new Set();
 for(const item of scored){
  const nm=String(item.w.name||'').replace(/\s+/g,'').toLowerCase();
  if(seenNames.has(nm))continue;
  seenNames.add(nm);
  uniqueTop.push(item.w);
  if(uniqueTop.length>=18)break;
 }
 const pageCount=Math.max(1,Math.ceil(uniqueTop.length/3));
 const safeOff=((offset%pageCount)+pageCount)%pageCount;
 const picks=uniqueTop.slice(safeOff*3,safeOff*3+3);
 if(picks.length<3&&uniqueTop.length>=3){
  for(const x of uniqueTop){
   if(picks.length>=3)break;
   if(!picks.includes(x))picks.push(x);
  }
 }
 return {picks,total:uniqueTop.length,bObj,mObj,pageIdx:safeOff+1,pageCount};
}
function renderSommelierModal(){
 const host=$('#sommelierHost');
 if(!host)return;
 const {picks,total,bObj,mObj,pageIdx,pageCount}=pickSommelierBottles(somState.budget,somState.mood,somState.offset);
 const budgetChips=SOM_BUDGETS.map(b=>'<button type="button" class="som-chip'+(somState.budget===b.id?' is-on':'')+'" data-som-budget="'+b.id+'">'+esc(b.label)+'</button>').join('');
 const moodChips=SOM_MOODS.map(m=>'<button type="button" class="som-chip'+(somState.mood===m.id?' is-on':'')+'" data-som-mood="'+m.id+'"><span>'+m.icon+'</span><span>'+esc(m.label)+'</span></button>').join('');
 const cardsHtml=picks.length
  ?picks.map((w,idx)=>{
    const vBadge=specialVolumeBadge(w);
    const vHtml=vBadge?'<span class="vol-pill is-'+vBadge.kind+'">'+esc(vBadge.label)+'</span>':'';
    const rHtml=w.rating?'<span class="som-rating">'+renderRatingSourceIcon(w)+'★ '+Number(w.rating).toFixed(1)+'</span>':'';
    const dcHtml=w.discountPct>=1?'<span class="dc-badge">-'+w.discountPct+'%</span>':'';
    const reason=buildSommelierReason(w,mObj);
    return '<button type="button" class="som-card" data-som-open="'+esc(w.id)+'">'
     +'<span class="som-rank">추천 '+(idx+1)+'</span>'
     +'<span class="som-thumb">'+img(w)+'</span>'
     +'<span class="som-info">'
      +'<span class="som-meta"><span class="som-kind">'+esc(w.kind||'주류')+'</span>'+rHtml+'</span>'
      +'<strong class="som-name">'+esc(w.name)+vHtml+'</strong>'
      +'<span class="som-price">'+dcHtml+'<b>'+money(w.price)+'</b>'+(w.discountPct>=1?'<del>'+money(w.basePrice)+'</del>':'')+'</span>'
      +'<span class="som-reason">💡 '+esc(reason)+'</span>'
     +'</span>'
     +'<span class="som-arrow" aria-hidden="true">→</span>'
    +'</button>';
   }).join('')
  :'<div class="som-empty"><strong>선택하신 예산과 조건에 맞는 재고 상품이 아직 없어요</strong><p>예산 범위를 조금 넓히거나 다른 분위기를 골라보세요.</p></div>';
 host.innerHTML=
  '<div class="som-step"><span class="som-step-label">1. 오늘의 예산</span><div class="som-chips">'+budgetChips+'</div></div>'
  +'<div class="som-step"><span class="som-step-label">2. 오늘의 자리 · 음식</span><div class="som-chips">'+moodChips+'</div></div>'
  +'<div class="som-result-head">'
   +'<div><strong>'+mObj.icon+' '+esc(mObj.label)+' · '+esc(bObj.label)+' 추천</strong><small>'+esc(mObj.desc)+'</small></div>'
   +(total>3?'<button type="button" class="som-reroll-btn" id="somRerollBtn">🔄 다른 3병 ('+pageIdx+'/'+pageCount+')</button>':'')
  +'</div>'
  +'<div class="som-cards">'+cardsHtml+'</div>';
}
$('#sommelierBtn')?.addEventListener('click',()=>{
 const curB=$('#budget')?.value||'';
 if(curB==='0-20000')somState.budget='u20';
 else if(curB==='20000-30000'||curB==='30000-50000')somState.budget='20_40';
 else if(curB==='50000-100000')somState.budget='40_80';
 else if(curB==='100000-')somState.budget='80p';
 somState.offset=0;
 renderSommelierModal();
 const dlg=$('#sommelierDialog');
 if(dlg&&!dlg.open)dlg.showModal();
});
$('#sommelierHost')?.addEventListener('click',e=>{
 const bBtn=e.target.closest('[data-som-budget]');
 if(bBtn){somState.budget=bBtn.dataset.somBudget;somState.offset=0;renderSommelierModal();return}
 const mBtn=e.target.closest('[data-som-mood]');
 if(mBtn){somState.mood=mBtn.dataset.somMood;somState.offset=0;renderSommelierModal();return}
 if(e.target.closest('#somRerollBtn')){somState.offset+=1;renderSommelierModal();return}
 const openBtn=e.target.closest('[data-som-open]');
 if(openBtn){
  const w=byId.get(openBtn.dataset.somOpen);
  if(w){
   $('#sommelierDialog')?.close();
   openWine(w);
  }
 }
});
// ─── Browser Back Button (History API) Guard for Modals & State ───
const MODAL_DIALOG_IDS=['searchOverlay','detail','tastingDialog','flavorDialog','sync','shareDialog','sommelierDialog'];
for(const mid of MODAL_DIALOG_IDS){
 const dlg=document.getElementById(mid);
 if(!dlg)continue;
 // Push history entry whenever a secondary modal opens via showModal
 const origShowModal=dlg.showModal.bind(dlg);
 dlg.showModal=()=>{
  const alreadyOpen=dlg.open;
  origShowModal();
  if(!alreadyOpen&&mid!=='detail'&&!isRestoringPopState){
   syncAppHistory({push:true,modal:mid,wine:$('#detail')?.open&&active?String(active.id):''});
  }
 };
 let downOnBackdrop=false;
 const isOutsideDialog=e=>{
  if(e.target!==dlg)return false;
  const r=dlg.getBoundingClientRect();
  if(!r.width||!r.height)return false;
  return e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom;
 };
 dlg.addEventListener('pointerdown',e=>{downOnBackdrop=isOutsideDialog(e)});
 dlg.addEventListener('click',e=>{
  if(!dlg.open)return;
  if(downOnBackdrop&&isOutsideDialog(e))dlg.close();
  downOnBackdrop=false;
 });
 dlg.addEventListener('close',()=>{
  if(isRestoringPopState)return;
  if(history.state?.cn&&history.state?.modal===mid){
   isRestoringPopState=true;
   history.back();
   setTimeout(()=>{isRestoringPopState=false},80);
  }else if(mid==='detail'){
   syncAppHistory({push:false,modal:'',wine:''});
  }
 });
}
window.addEventListener('popstate',e=>{
 isRestoringPopState=true;
 try{
  const st=e.state||{};
  const targetModal=st.modal||'';
  const targetWineId=st.wine||(new URLSearchParams(location.search).get('wine')||'');
  // Close any open secondary modals that don't match targetModal
  for(const mid of ['shareDialog','tastingDialog','flavorDialog','sync','searchOverlay','sommelierDialog']){
   const dlg=document.getElementById(mid);
   if(dlg?.open&&targetModal!==mid)dlg.close();
  }
  const detailDlg=$('#detail');
  if(targetWineId){
   const w=byId.get(String(targetWineId));
   if(w&&(!detailDlg?.open||String(active?.id)!==String(w.id))){
    detail(w,{fromHistory:true});
   }
  }else if(detailDlg?.open){
   detailDlg.close();
  }
  // Restore main filter/category/tab state if present
  let needRender=false;
  if(st.cat&&st.cat!==category){category=st.cat;syncKindBoostForCategory(category);needRender=true}
  if(st.tab&&st.tab!==tab){tab=st.tab;needRender=true}
  if(st.q!==undefined&&$('#search')&&$('#search').value!==st.q){$('#search').value=st.q;needRender=true}
  if(st.budget!==undefined&&$('#budget')&&$('#budget').value!==st.budget){
   $('#budget').value=st.budget;
   $('#budget').dispatchEvent(new Event('change',{bubbles:true}));
   needRender=true;
  }
  if(st.sort&&$('#sort')&&$('#sort').value!==st.sort){$('#sort').value=st.sort;needRender=true}
  if(st.sale!==undefined&&Boolean(st.sale)!==saleOnly){saleOnly=Boolean(st.sale);needRender=true}
  if(st.nostore!==undefined&&Boolean(st.nostore)!==excludeStoreOnly){excludeStoreOnly=Boolean(st.nostore);syncActivePricesForMode();needRender=true}
  if(needRender){
   visibleCount=pageSize;
   render();
  }
 }finally{
  setTimeout(()=>{isRestoringPopState=false},50);
 }
});
if(location.protocol==='https:'&&'serviceWorker' in navigator){navigator.serviceWorker.register('./sw.js').catch(()=>{})}
