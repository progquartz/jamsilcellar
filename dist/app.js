import {all,save,remove,syncEntries} from './storage.js';
import {DEFAULT_GOOGLE_CLIENT_ID,disconnectDrive,getSavedClientId,isDriveConnected,syncGoogleDrive} from './gdrive.js';
import {mountTastingSheet,renderSavedNote} from './tasting-sheet.js';
const $=s=>document.querySelector(s), esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const data=window.CATALOG, money=n=>n>0?Number(n).toLocaleString('ko-KR')+'원':'가격 미확인';
const show=x=>x==null||x===''||Array.isArray(x)&&!x.length?'미확인':typeof x==='object'?JSON.stringify(x):String(x);
const byId=new Map(data.map(w=>[String(w.id),w]));
const CATEGORIES=[
 {id:'wine',label:'와인',icon:'🍷'},
 {id:'whisky',label:'위스키',icon:'🥃'},
 {id:'spirits',label:'스피릿 · 진 · 럼',icon:'🍸'},
 {id:'sake',label:'사케 · 전통주',icon:'🍶'},
 {id:'beer',label:'맥주 · 사이더',icon:'🍺'},
 {id:'etc',label:'기타 주류',icon:'🥂'},
];
function itemCategory(w){return w.category||'wine'}
const PAGE_SIZE_KEY='cellarnote-page-size', VALID_SIZES=[12,24,48,96,200];
let pageSize=Number(localStorage.getItem(PAGE_SIZE_KEY));
if(!VALID_SIZES.includes(pageSize))pageSize=24;
$('#pageSize').value=String(pageSize);
let notes=await all(),category='wine',tab='official',page=0,maxPage=1,list=[],active,historyMap,preferences;
function profile(){
 historyMap=new Map();preferences=new Map();
 for(const n of notes){const w=byId.get(n.wine);if(!w)continue;const arr=historyMap.get(n.wine)||[];arr.push(n);historyMap.set(n.wine,arr);
 for(const key of traits(w)){const [s,c]=preferences.get(key)||[0,0];preferences.set(key,[s+(Number(n.stars)-3),c+1])}}
}
function traits(w){return ['kind','country','grapes'].filter(k=>w[k]&&show(w[k])!=='미확인').map(k=>k+'='+show(w[k]))}
function expected(price){if(price<=15000)return 3.5;if(price<=28000)return 3.5+(price-15000)*.5/13000;return Math.min(5,4+(price-28000)*.3/7000)}
function value(w){return w.rating>0&&w.price>0?Math.round(100+100*(Number(w.rating)-expected(w.price))):null}
function rec(w){const keys=traits(w);let signal=0;for(const k of keys){const [s,c]=preferences.get(k)||[0,0];signal+=s/(c+3)}return (value(w)??85)+25*signal/Math.max(1,keys.length)}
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
 for(const w of data){
  if(w.source==='official'||itemCategory(w)!=='wine'){
   const c=itemCategory(w);
   counts.set(c,(counts.get(c)||0)+1);
  }
 }
 $('#sidebar').innerHTML=
  '<div class="sb-group">'
   +'<div class="sb-title">MY CELLAR</div>'
   +'<button type="button" class="sb-item '+(category==='journal'?'active':'')+'" data-cat="journal">'
    +'<span class="sb-name"><span>📝</span>평가한 술 리스트</span>'
    +'<span class="sb-badge">'+historyMap.size+'</span>'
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
 const query=$('#search').value.trim().toLowerCase(),cap=Number($('#budget').value),type=$('#type').value;
 const isJournal=category==='journal';
 const catMeta=CATEGORIES.find(c=>c.id===category);
 const catAll=isJournal?data.filter(w=>historyMap.has(String(w.id))):data.filter(w=>itemCategory(w)===category);
 const hasMultipleSources=!isJournal&&catAll.some(w=>w.source==='official')&&catAll.some(w=>w.source==='jamsil');
 $('#sourceTabs').hidden=!hasMultipleSources;
 const base=isJournal?catAll:hasMultipleSources?catAll.filter(w=>w.source===tab):catAll;
 const kinds=[...new Set(base.map(w=>w.kind).filter(Boolean))].sort();
 $('#type').innerHTML='<option value="">전체 종류</option>'+kinds.map(k=>'<option>'+esc(k)+'</option>').join('');$('#type').value=kinds.includes(type)?type:'';
 const inventory=$('#stock').value;
 list=base.filter(w=>(!inventory||stock(w)[0]===inventory)&&(!$('#type').value||w.kind===$('#type').value)&&(!cap||w.price>0&&w.price<=cap)&&[w.name,w.en,w.grapes,w.producer].join(' ').toLowerCase().includes(query));
 const order=$('#sort').value;list.sort((a,b)=>order==='price'?(a.price||Infinity)-(b.price||Infinity):order==='rating'?(b.rating||0)-(a.rating||0):order==='value'?(value(b)??-999)-(value(a)??-999):rec(b)-rec(a));
 maxPage=Math.max(1,Math.ceil(list.length/pageSize));page=Math.max(0,Math.min(page,maxPage-1));
 const desc=isJournal?'평가한 술 리스트':hasMultipleSources?(tab==='official'?'전 지점 공식 카탈로그 · 공식 표시가':'데일리샷 잠실점 등재 · 잠실점 재고'):(catMeta?catMeta.label+' 카탈로그':'');
 const ratedCount=list.filter(w=>w.rating>0).length;
 $('#count').textContent=list.length.toLocaleString()+'종'+(ratedCount?' · 평점 확인 '+ratedCount.toLocaleString()+'종':'')+(desc?' · '+desc:'');
 const refDate=stockDates[hasMultipleSources?tab:'official'];
 $('#summary').textContent=(refDate?'재고 조회 '+new Date(refDate).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',month:'long',day:'numeric',hour:'2-digit',minute:'2-digit'})+' 기준 · ':'')+'평가한 술 '+historyMap.size+'종 · 기록 '+notes.length+'건';
 const emptyHtml=isJournal
  ?'<div class="empty-state"><strong>아직 평가한 술이 없어요</strong><p>왼쪽에서 와인을 선택해 첫 시음 노트를 남겨보세요.</p></div>'
  :(!catAll.length&&catMeta
   ?'<div class="empty-state"><strong>'+catMeta.icon+' '+esc(catMeta.label)+' 리스트 준비 중</strong><p>추후 보틀벙커 '+esc(catMeta.label)+' 데이터가 추가되면 여기에서 바로 조회하고 평가할 수 있습니다.</p></div>'
   :'<div class="empty-state"><strong>조건에 맞는 상품이 없어요</strong><p>검색어나 필터 조건을 변경해 보세요.</p></div>');
 $('#grid').innerHTML=list.slice(page*pageSize,page*pageSize+pageSize).map((w,i)=>'<button class="card" data-i="'+i+'"><span class="photo">'+img(w)+'</span><span class="body"><small>'+esc(w.kind||catMeta?.label||'주류')+' · '+(w.rating?'★ '+esc(w.rating):'비비노 미확인')+'</small><b>'+esc(w.name)+'</b><strong>'+money(w.price)+'</strong><small>'+(historyMap.has(String(w.id))?'평가함 · ':'')+esc(scope(w))+' '+stockLabels[stock(w)[0]]+' · 가성비 '+(value(w)??'—')+'</small></span></button>').join('')||emptyHtml;
 const pHtml=pagerHtml(page,maxPage);
 $('#pagerTop').innerHTML=pHtml;
 $('#pager').innerHTML=pHtml;
 for(const b of document.querySelectorAll('[data-tab]'))b.classList.toggle('active',b.dataset.tab===tab)
}
profile();render();
$('#sidebar').onclick=e=>{
 const btn=e.target.closest('[data-cat]');
 if(!btn)return;
 const next=btn.dataset.cat;
 if(next===category)return;
 if(category==='journal'&&next!=='journal')$('#stock').value='in';
 category=next;
 if(category==='journal')$('#stock').value='';
 page=0;$('#type').value='';
 render();
};
$('#grid').onclick=e=>{const b=e.target.closest('[data-i]');if(b)openWine(list[page*pageSize+Number(b.dataset.i)])};
$('#sourceTabs').onclick=e=>{if(e.target.dataset.tab){tab=e.target.dataset.tab;page=0;$('#type').value='';render()}};
$('.filters').oninput=()=>{page=0;render()};
$('#pageSize').onchange=e=>{
 const next=Number(e.target.value);
 if(!VALID_SIZES.includes(next))return;
 const firstIdx=page*pageSize;
 pageSize=next;
 localStorage.setItem(PAGE_SIZE_KEY,String(pageSize));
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
function bunkerTaste(w){
 if(w.bunkerTaste)return w.bunkerTaste;
 const code=itemCode(w);
 const raw=code&&window.TASTE?.[code];
 if(!raw)return null;
 return {
  sugar:raw[0]||null,
  acidity:raw[1]||null,
  tannin:raw[2]||null,
  body:raw[3]||null,
  pairings:raw[4]||'',
  note:raw[5]||'',
 };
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
 if((w.tasteFetched||bunkerTaste(w))||!code||!['localhost','127.0.0.1'].includes(location.hostname))return;
 w.tasteFetched=true;
 try{
  const res=await fetch('/wine-detail?id='+encodeURIComponent(w.id)+'&item_cd='+encodeURIComponent(code));
  if(!res.ok)return;
  const extra=await res.json();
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
 const officialPairings=(t?.pairings||'').split(',').map(s=>s.trim()).filter(Boolean);
 $('#tastingDialogTitle').textContent=(editingNote?'시음 노트 수정':'시음 노트 작성')+' · '+w.name;
 mountTastingSheet(host,{
  wine:w,
  nextNumber:notes.length+1,
  initialNote:editingNote,
  officialPairings,
  onSubmit:async entry=>{
   await save(entry);
   dlg.close();
   notes=await all();
   profile();
   render();
   if($('#detail').open&&active===w)detail(w);
  },
  onCancel:()=>dlg.close()
 });
 if(!dlg.open)dlg.showModal();
 dlg.scrollTop=0;
}
$('#tastingDialog').onclose=()=>{$('#tastingHost').innerHTML=''};
function detail(w){
 active=w;const entries=historyMap.get(String(w.id))||[];
 const sorted=entries.slice().sort((a,b)=>b.date.localeCompare(a.date));
 const facts={'보틀벙커 재고':scope(w)+' · '+stockLabels[stock(w)[0]],'재고 확인 시각':checkedTime(w),'생산국':w.country,'생산지역':w.region,'생산자':w.producer,'품종 · 비율':w.grapes,'빈티지':w.vintage,'비비노':w.rating ? Number(w.rating).toFixed(1)+' / 5'+(w.ratingCount?' · '+Number(w.ratingCount).toLocaleString()+'건':''):'동일 상품 평점 미확인','평점 출처':w.ratingSource,'평점 기준':w.ratingScope,'평점 기준일':w.ratingDate,'조회 결과':w.vivinoStatus,'데일리샷평점':w.other>0?w.other+' / 5 ('+(w.otherCount||0)+'건)':null,'가성비 지수':value(w),'취향 추천 지수':Math.round(rec(w))};
 $('#inside').innerHTML=
  '<div class="detail-hero">'
   +'<div class="mini">'+img(w)+'</div>'
   +'<div class="detail-title">'
    +'<small>'+esc(w.source==='official'?'공식 카탈로그':'데일리샷 잠실점 등재')+'</small>'
    +'<h2>'+esc(w.name)+'</h2>'
    +'<p class="detail-sub">'+esc(w.en)+' · <strong>'+money(w.price)+'</strong></p>'
    +'<p class="detail-links"><a target="_blank" rel="noopener" href="'+esc(w.url)+'">'+(w.url.includes('/search?')?'보틀벙커에서 이름 검색':'보틀벙커 상품 보기')+' ↗</a> '+(w.ratingUrl?'<a target="_blank" rel="noopener" href="'+esc(w.ratingUrl)+'">평점 출처 ↗</a>':'')+'</p>'
   +'</div>'
  +'</div>'
  +'<section class="ts-journal-top">'
   +'<div class="ts-journal-head"><h3>'+(sorted.length?'나의 시음 기록 · '+sorted.length+'회':'아직 시음하지 않음')+'</h3><button type="button" class="ts-open-btn" id="openComposer">+ 시음 노트 작성</button></div>'
   +(sorted.length?'<div class="ts-saved-list" id="savedList">'+sorted.map(renderSavedNote).join('')+'</div>':'<p class="ts-empty-hint">버튼을 눌러 별점·향·맛을 클릭으로 간편하게 기록해 보세요.</p>')
  +'</section>'
  +renderBunkerTaste(w)
  +'<div class="facts">'+Object.entries(facts).map(([k,v])=>'<div><small>'+k+'</small><br>'+esc(show(v))+'</div>').join('')+'</div>'
  +'<details><summary>지표 계산 방식</summary>15,000원 3.5점, 28,000원 4.0점, 35,000원 4.3점을 기준으로 선형 보간합니다. 가성비 100이 기준선이며 비비노 0.1점 차이가 지수 10입니다. 추천에는 직접 평가한 종류·생산국·품종의 선호도가 반영됩니다. 평점 또는 가격 미확인 상품의 추천 시작값은 85입니다.</details>';
 if(!$('#detail').open)$('#detail').showModal();
 $('#openComposer').onclick=()=>openTastingPopup(w,null);
 const savedList=$('#savedList');
 if(savedList){
  savedList.onclick=async e=>{
   const editBtn=e.target.closest('[data-edit-note]');
   if(editBtn){const target=sorted.find(x=>x.id===editBtn.dataset.editNote);if(target)openTastingPopup(w,target);return}
   const delBtn=e.target.closest('[data-delete-note]');
   if(delBtn){if(!confirm('이 시음 기록을 삭제할까요?'))return;await remove(delBtn.dataset.deleteNote);notes=await all();profile();render();detail(w)}
  };
 }
}
for(const b of document.querySelectorAll('.close'))b.onclick=()=>b.closest('dialog').close();
function updateDriveUi(){
 const field=$('#gdriveClientField'),inp=$('#gdriveForm').elements.clientId,disc=$('#gdriveDisconnect');
 if(DEFAULT_GOOGLE_CLIENT_ID){field.hidden=true;inp.required=false;inp.value=DEFAULT_GOOGLE_CLIENT_ID}
 else{field.hidden=false;inp.required=true;if(!inp.value)inp.value=getSavedClientId()}
 disc.hidden=!isDriveConnected();
}
for(const t of document.querySelectorAll('[data-sync-tab]')){
 t.onclick=()=>{
  const mode=t.dataset.syncTab;
  for(const b of document.querySelectorAll('[data-sync-tab]')){const on=b.dataset.syncTab===mode;b.classList.toggle('active',on);b.setAttribute('aria-selected',String(on))}
  $('#syncPanelGdrive').hidden=mode!=='gdrive';
  $('#syncPanelS3').hidden=mode!=='s3';
  $('#syncStatus').textContent='';
 };
}
$('#syncOpen').onclick=()=>{updateDriveUi();$('#syncStatus').textContent='';$('#sync').showModal()};
$('#sync').onclose=()=>{for(const k of ['accessKeyId','secretAccessKey','sessionToken'])$('#cloud').elements[k].value=''};
$('#gdriveDisconnect').onclick=()=>{disconnectDrive();updateDriveUi();$('#syncStatus').textContent='Google 드라이브 연결을 해제했습니다.'};
$('#gdriveForm').onsubmit=async e=>{
 e.preventDefault();
 const b=$('#gdriveSyncBtn');b.disabled=true;
 const status=t=>$('#syncStatus').textContent=t;
 status('연결 준비 중…');
 try{status(await syncGoogleDrive(e.target.elements.clientId.value,status))}
 catch(err){status('동기화 실패 · '+err.message)}
 finally{notes=await all();profile();render();updateDriveUi();b.disabled=false}
};
$('#cloud').onsubmit=async e=>{e.preventDefault();const b=e.target.querySelector('button');b.disabled=true;const status=t=>$('#syncStatus').textContent=t;status('연결 중…');try{status(await syncEntries(Object.fromEntries(new FormData(e.target)),status))}catch(err){status('동기화 실패 · '+err.message)}finally{notes=await all();profile();render();b.disabled=false}};
if(location.protocol==='https:'&&'serviceWorker' in navigator){navigator.serviceWorker.register('./sw.js').catch(()=>{})}
