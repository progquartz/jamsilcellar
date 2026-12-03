import {all,save,syncEntries} from './storage.js';
const $=s=>document.querySelector(s), esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const data=window.CATALOG, money=n=>n>0?Number(n).toLocaleString('ko-KR')+'원':'가격 미확인';
const show=x=>x==null||x===''||Array.isArray(x)&&!x.length?'미확인':typeof x==='object'?JSON.stringify(x):String(x);
const byId=new Map(data.map(w=>[String(w.id),w]));
let notes=await all(),tab='official',page=0,list=[],active,historyMap,preferences;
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
function render(){
 const query=$('#search').value.trim().toLowerCase(),cap=Number($('#budget').value),type=$('#type').value;
 const base=tab==='journal'?data.filter(w=>historyMap.has(String(w.id))):data.filter(w=>w.source===tab);
 const kinds=[...new Set(base.map(w=>w.kind).filter(Boolean))].sort();
 $('#type').innerHTML='<option value="">전체 종류</option>'+kinds.map(k=>'<option>'+esc(k)+'</option>').join('');$('#type').value=kinds.includes(type)?type:'';
 const inventory=$('#stock').value;
 list=base.filter(w=>(!inventory||stock(w)[0]===inventory)&&(!$('#type').value||w.kind===$('#type').value)&&(!cap||w.price>0&&w.price<=cap)&&[w.name,w.en,w.grapes,w.producer].join(' ').toLowerCase().includes(query));
 const order=$('#sort').value;list.sort((a,b)=>order==='price'?(a.price||Infinity)-(b.price||Infinity):order==='rating'?(b.rating||0)-(a.rating||0):order==='value'?(value(b)??-999)-(value(a)??-999):rec(b)-rec(a));
 const max=Math.max(1,Math.ceil(list.length/24));page=Math.min(page,max-1);
 $('#count').textContent=list.length.toLocaleString()+'종 · 비비노 평점 확인 '+list.filter(w=>w.rating>0).length.toLocaleString()+'종 · '+(tab==='official'?'전 지점 공식 카탈로그 · 공식 표시가':tab==='jamsil'?'데일리샷 잠실점 등재 · 잠실점 재고':'시음한 상품');
 $('#summary').textContent=(stockDates[tab]?'재고 조회 '+new Date(stockDates[tab]).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',month:'long',day:'numeric',hour:'2-digit',minute:'2-digit'})+' 기준 · ':'')+'시음한 와인 '+historyMap.size+'종 · 시음 기록 '+notes.length+'건';
 $('#grid').innerHTML=list.slice(page*24,page*24+24).map((w,i)=>'<button class="card" data-i="'+i+'"><span class="photo">'+img(w)+'</span><span class="body"><small>'+esc(w.kind||'와인')+' · '+(w.rating?'★ '+esc(w.rating):'비비노 미확인')+'</small><b>'+esc(w.name)+'</b><strong>'+money(w.price)+'</strong><small>'+(historyMap.has(String(w.id))?'시음함 · ':'')+esc(scope(w))+' '+stockLabels[stock(w)[0]]+' · 가성비 '+(value(w)??'—')+'</small></span></button>').join('')||'조건에 맞는 와인이 없어요.';
 $('#pager').innerHTML='<button id="prev" '+(!page?'disabled':'')+'>이전</button><span>'+(page+1)+' / '+max+'</span><button id="next" '+(page+1>=max?'disabled':'')+'>다음</button>';
 for(const b of document.querySelectorAll('[data-tab]'))b.classList.toggle('active',b.dataset.tab===tab)
}
profile();render();
$('#grid').onclick=e=>{const b=e.target.closest('[data-i]');if(b)openWine(list[page*24+Number(b.dataset.i)])};
document.querySelector('nav').onclick=e=>{if(e.target.dataset.tab){if(tab==='journal'&&e.target.dataset.tab!=='journal')$('#stock').value='in';tab=e.target.dataset.tab;if(tab==='journal')$('#stock').value='';page=0;$('#type').value='';render()}};
$('.filters').oninput=()=>{page=0;render()};$('#pager').onclick=e=>{if(!['prev','next'].includes(e.target.id))return;page+=e.target.id==='next'?1:-1;render();$('#count').scrollIntoView()};
const sensory=['당도','산도','타닌','바디','여운'];
function field(label,key,val='',type='text',attr=''){return '<label>'+label+'<input name="'+key+'" type="'+type+'" value="'+esc(val)+'" '+attr+'></label>'}
function select(label,key,items,selected){return '<label>'+label+'<select name="'+key+'">'+items.map(v=>'<option '+(String(v)===String(selected)?'selected':'')+'>'+esc(v)+'</option>').join('')+'</select></label>'}
async function openWine(w){
 detail(w);
 if(w.detailsChecked||!['localhost','127.0.0.1'].includes(location.hostname))return;
 try{const res=await fetch('/wine-detail?id='+encodeURIComponent(w.id));if(!res.ok)return;const extra=await res.json();if(w.ratingSource==='Vivino'){
 for(const key of ['rating','ratingCount','ratingDate','ratingScope','ratingSource','ratingUrl']) delete extra[key];
 }
 Object.assign(w,extra,{detailsChecked:true});
 if(active===w&&$('#detail').open&&!$('#taste').closest('details').open)detail(w);
 }catch{/* Offline catalog stays available */}
}
function radar(n){
 if(sensory.some(k=>!(Number(n[k])>=1&&Number(n[k])<=5)))return '';
 const coord=(i,r)=>[100+r*Math.sin(2*Math.PI*i/5),96-r*Math.cos(2*Math.PI*i/5)];
 const polygon=vals=>vals.map((v,i)=>coord(i,v).join(',')).join(' ');
 return '<svg width="205" height="195" viewBox="0 0 200 190" role="img" aria-label="시음 오각형">'+[12,24,36,48,60].map(r=>'<polygon fill="none" stroke="#c7cabe" points="'+polygon(sensory.map(()=>r))+'"/>').join('')+'<polygon fill="#943f5133" stroke="#943f51" points="'+polygon(sensory.map(k=>12*Number(n[k])))+'"/>'+sensory.map((k,i)=>{const [x,y]=coord(i,80);return '<text x="'+x+'" y="'+y+'" text-anchor="middle" font-size="12">'+k+'</text>'}).join('')+'</svg>';
}
function detail(w){
 active=w;const entries=historyMap.get(String(w.id))||[];
 const facts={'보틀벙커 재고':scope(w)+' · '+stockLabels[stock(w)[0]],'재고 확인 시각':checkedTime(w),'생산국':w.country,'생산지역':w.region,'생산자':w.producer,'품종 · 비율':w.grapes,'빈티지':w.vintage,'비비노':w.rating ? Number(w.rating).toFixed(1)+' / 5'+(w.ratingCount?' · '+Number(w.ratingCount).toLocaleString()+'건':''):'동일 상품 평점 미확인','평점 출처':w.ratingSource,'평점 기준':w.ratingScope,'평점 기준일':w.ratingDate,'조회 결과':w.vivinoStatus,'데일리샷평점':w.other>0?w.other+' / 5 ('+(w.otherCount||0)+'건)':null,'DB 노트':w.notes,'가성비 지수':value(w),'취향 추천 지수':Math.round(rec(w))};
 $('#inside').innerHTML='<div class="mini">'+img(w)+'</div><small>'+esc(w.source==='official'?'공식 카탈로그':'데일리샷 잠실점 등재')+'</small><h2>'+esc(w.name)+'</h2><p>'+esc(w.en)+' · '+money(w.price)+'</p><div class="facts">'+Object.entries(facts).map(([k,v])=>'<div><small>'+k+'</small><br>'+esc(show(v))+'</div>').join('')+'</div><p><a target="_blank" rel="noopener" href="'+esc(w.url)+'">'+(w.url.includes('/search?')?'보틀벙커에서 이름 검색':'보틀벙커 상품 보기')+' ↗</a> '+(w.ratingUrl?'<a target="_blank" rel="noopener" href="'+esc(w.ratingUrl)+'">평점 출처 ↗</a>':'')+'</p><details><summary>지표 계산 방식</summary>15,000원 3.5점, 28,000원 4.0점, 35,000원 4.3점을 기준으로 선형 보간합니다. 가성비 100이 기준선이며 비비노 0.1점 차이가 지수 10입니다. 추천에는 직접 평가한 종류·생산국·품종의 선호도가 반영됩니다. 평점 또는 가격 미확인 상품의 추천 시작값은 85입니다.</details><h3>'+ (entries.length?'시음함 · '+entries.length+'회':'아직 시음하지 않음')+'</h3>'+entries.slice().sort((a,b)=>b.date.localeCompare(a.date)).map(n=>'<article><b>'+esc(n.date)+' · ★ '+esc(n.stars)+' · No. '+esc(n.number)+'</b><p>'+Object.entries(n).filter(([k,v])=>labels[k]&&v).map(([k,v])=>esc(labels[k])+' '+esc(v)).join(' · ')+'</p>'+radar(n)+'<p class="note">'+esc(n.memo)+'</p>'+(String(n.photo||'').startsWith('data:image/jpeg;base64,')?'<img src="'+esc(n.photo)+'" alt="시음 사진">':'')+'</article>').join('')+'<details><summary>시음 기록 추가</summary><form id="taste"><div class="fields">'+field('시음일','date',new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10),'date','required')+field('시음 순번','number',notes.length+1,'number','min="1" required')+select('나의 평점','stars',[1,2,3,4,5],4)+field('와인 이름','name',w.name)+field('타입','kind',w.kind)+select('양조 방식','method',['미확인','내추럴','컨벤셔널'],'미확인')+field('품종','grapes',w.grapes)+field('산지','region',w.region||w.country)+field('빈티지','vintage',w.vintage)+field('알코올 (%)','alc',w.alc)+field('구입가 (원)','price',w.price,'number','min="0"')+field('시음 장소','where')+field('함께한 사람','with')+field('페어링 음식','pairing')+'</div><label>색상<input type="color" name="color" value="#882e44"></label>'+field('느낀 향 (쉼표로 구분)','aromas','','text','placeholder="레몬, 배, 복숭아, 흰 꽃…"')+'<div class="fields">'+sensory.map(k=>select(k+' (낮음 1 ~ 높음 5)',k,['미기록',1,2,3,4,5],'미기록')).join('')+'</div><label>시음 노트<textarea name="memo" rows="3"></textarea></label><label>시음 사진<input type="file" accept="image/*" name="photo"></label><button>시음함으로 저장</button><p role="status" id="message"></p></form></details>';
 if(!$('#detail').open)$('#detail').showModal();$('#taste').onsubmit=add;
}
const labels={name:'이름',kind:'타입',method:'양조',grapes:'품종',region:'산지',vintage:'빈티지',alc:'도수',price:'구입가',where:'장소',with:'동반',pairing:'음식',color:'색',aromas:'향',...Object.fromEntries(sensory.map(k=>[k,k]))};
async function add(e){e.preventDefault();const f=e.target,b=f.querySelector('button');b.disabled=true;try{const n=Object.fromEntries(new FormData(f));const file=n.photo;delete n.photo;if(file.size){const bitmap=await createImageBitmap(file);const scale=Math.min(1,1200/Math.max(bitmap.width,bitmap.height));const c=document.createElement('canvas');c.width=Math.max(1,Math.round(bitmap.width*scale));c.height=Math.max(1,Math.round(bitmap.height*scale));c.getContext('2d').drawImage(bitmap,0,0,c.width,c.height);bitmap.close();n.photo=c.toDataURL('image/jpeg',.82)}n.id=crypto.randomUUID();n.wine=String(active.id);await save(n);notes=await all();profile();render();detail(active)}catch(err){$('#message').textContent='저장 실패 · '+err.message;b.disabled=false}}
for(const b of document.querySelectorAll('.close'))b.onclick=()=>b.closest('dialog').close();
$('#syncOpen').onclick=()=>$('#sync').showModal();$('#sync').onclose=()=>{for(const k of ['accessKeyId','secretAccessKey','sessionToken'])$('#cloud').elements[k].value=''};
$('#cloud').onsubmit=async e=>{e.preventDefault();const b=e.target.querySelector('button');b.disabled=true;const status=t=>$('#syncStatus').textContent=t;status('연결 중…');try{status(await syncEntries(Object.fromEntries(new FormData(e.target)),status))}catch(err){status('동기화 실패 · '+err.message)}finally{notes=await all();profile();render();b.disabled=false}};
