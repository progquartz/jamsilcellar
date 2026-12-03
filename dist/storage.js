import { AwsClient } from './vendor/aws4fetch.mjs';
const connection = new Promise((resolve,reject)=>{
 const req=indexedDB.open('cellar-notes-v1',1);
 req.onupgradeneeded=()=>req.result.createObjectStore('entries',{keyPath:'id'});
 req.onsuccess=()=>resolve(req.result);
 req.onerror=()=>reject(req.error);
});
export async function all(){const db=await connection;return new Promise((resolve,reject)=>{const r=db.transaction('entries').objectStore('entries').getAll();r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
export async function save(entry){const db=await connection;return new Promise((resolve,reject)=>{const tx=db.transaction('entries','readwrite');tx.objectStore('entries').add(entry);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error)})}
export async function syncEntries(config,progress){
 const {endpoint,bucket,region,prefix,accessKeyId,secretAccessKey,sessionToken}=config;
 const base=new URL(endpoint);
 if(base.protocol!=='https:'||base.username||base.password||base.search||base.hash)throw Error('HTTPS 엔드포인트 주소를 확인하세요.');
 if(!/^[a-z0-9][a-z0-9.-]+$/.test(bucket)||!/^[-a-zA-Z0-9_/]+$/.test(prefix))throw Error('버킷 또는 폴더 이름을 확인하세요.');
 const folder=prefix.replace(/^\/+|\/+$/g,'')+'/entries/';
 const root=base.href.replace(/\/$/,'')+'/'+bucket+'/';
 const client=new AwsClient({accessKeyId,secretAccessKey,sessionToken:sessionToken||undefined,region,service:'s3'});
 async function request(url,opts){const res=await client.fetch(url,opts);if(!res.ok)throw Error('S3 응답 '+res.status+' · 주소, 권한, CORS 설정을 확인하세요.');return res}
 const local=new Map((await all()).map(x=>[x.id,x]));
 const keys=new Set();let token='';
 do{const url=new URL(root);url.searchParams.set('list-type','2');url.searchParams.set('prefix',folder);if(token)url.searchParams.set('continuation-token',token);
 const xml=new DOMParser().parseFromString(await (await request(url)).text(),'application/xml');
 if(xml.querySelector('parsererror')||!xml.querySelector('ListBucketResult'))throw Error('S3 목록 응답을 읽을 수 없습니다.');
 for(const el of xml.querySelectorAll('Contents > Key')){const key=el.textContent;if(key.startsWith(folder)&&/^[a-f0-9-]{36}\.json$/.test(key.slice(folder.length)))keys.add(key.slice(folder.length,-5))}
 token=xml.querySelector('NextContinuationToken')?.textContent||'';
 }while(token);
 let pulled=0,pushed=0;
 for(const id of keys){if(local.has(id))continue;const entry=await(await request(root+folder+id+'.json')).json();if(entry.id!==id||typeof entry.wine!=='string'||typeof entry.date!=='string'||!entry.wine)throw Error('시음 기록 형식을 확인하세요.');await save(entry);pulled++;progress('받은 기록 '+pulled+'건')}
 for(const [id,entry] of local){if(keys.has(id))continue;await request(root+folder+id+'.json',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(entry)});pushed++;progress('보낸 기록 '+pushed+'건')}
 return '동기화 완료 · 받은 기록 '+pulled+'건 / 보낸 기록 '+pushed+'건';
}
