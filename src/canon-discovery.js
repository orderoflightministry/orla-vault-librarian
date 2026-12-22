'use strict';
// Name-based discovery only. It neither reads document content nor grants authority.
// Every designation must come from an explicit human confirmation.
const fs=require('node:fs');
const {parsePaths}=require('./governance');
const {documentKind}=require('./documents');
const norm=s=>String(s).normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const corpus=/\bcorpus canonum\b/;
const latin=['primus','secundus','tertius','quartus','quintus','sextus','septimus','octavus','nonus','decimus'];
const roman=['i','ii','iii','iv','v','vi','vii','viii','ix','x'];
const ordinals=new Map();for(let i=0;i<latin.length;i++){for(const v of [latin[i],latin[i].replaceAll('u','v'),roman[i],String(i+1)])ordinals.set(v,i+1);}
const liberPattern='\\bliber ('+[...ordinals.keys()].sort((a,b)=>b.length-a.length).join('|')+')\\b';
const liber=new RegExp(liberPattern);
const liberOrder=s=>ordinals.get(liber.exec(s)?.[1])||null;
const aliases=s=>norm(s).replace(new RegExp(liberPattern,'g'),(_,n)=>'liber '+ordinals.get(n));
const commentary=/\b(?:wiki|commentary|commentaries|draft|drafts|template|templates|forms|form|index|indexes|register|registers|summary|summaries|notes|guide|guides|copy|copies|backup|backups|superseded|obsolete|extract|excerpts|translation|translations|reference|references|corpus administrationis)\b/;
function classifyCanon(p){
 const parts=p.split('/'),file=norm(parts.pop().replace(/\.[^.]+$/,'')),folders=parts.map(norm),joined=[...folders,file].join(' ');
 const named=corpus.test(file),inCorpus=folders.some(s=>corpus.test(s)),isLiber=liber.test(file),inLiber=folders.some(s=>liber.test(s));
 if(!named&&!inCorpus&&!isLiber&&!inLiber)return null;
 const caution=commentary.test(joined),order=liberOrder(file)||folders.map(liberOrder).find(Boolean)||null;
 return {path:p,order,recommended:!caution,reason:caution?'Possible reference, draft, copy or Wiki material — inspect before selecting':named?'Corpus Canonum in filename':isLiber?'Liber title or number in filename':inCorpus?'Within a Corpus Canonum folder':'Within a named or numbered Liber folder'};
}
function supported(f){return f&&typeof f.path==='string'&&(/\.md$/i.test(f.path)||!!documentKind(f));}
function candidateFile(g,f){
 if(!supported(f)||!g.canRead(f.path))return false;
 try{const resolved=g.physical(f.path);const st=fs.statSync(resolved);return st.isFile()&&st.nlink===1;}catch{return false;}
}
function queryMatches(p,query){
 const q=norm(query);if(!q)return true;
 const raw=norm(p),canonical=aliases(p),words=q.split(' ').filter(Boolean);
 // Full Liber labels, such as Liber Primus, Liber I and Liber 1, are equivalent.
 // Compare the canonical ordinal as a complete token, not a substring.
 if(liber.test(q)){const required=[...q.matchAll(new RegExp(liberPattern,'g'))].map(m=>ordinals.get(m[1]));const available=[...raw.matchAll(new RegExp(liberPattern,'g'))].map(m=>ordinals.get(m[1]));const rest=q.replace(new RegExp(liberPattern,'g'),' ').trim().split(/\s+/).filter(Boolean);return required.every(n=>available.includes(n))&&rest.every(w=>canonical.includes(w));}
 return words.every(w=>raw.includes(w));
}
function matchCandidate(g,f,query){
 if(!supported(f))return null;
 const match=classifyCanon(f.path),prior=g.canon.has(f.path);
 if(query&&!queryMatches(f.path,query))return null;
 if(!query&&!match&&!prior)return null;
 if(!candidateFile(g,f))return null;
 return {...match,path:f.path,recommended:match?.recommended===true,reason:match?.reason||'Existing designation or manual filename search',designated:prior};
}
function sortCandidates(items){return items.sort((a,b)=>Number(b.designated)-Number(a.designated)||Number(b.recommended)-Number(a.recommended)||(a.order??99)-(b.order??99)||a.path.localeCompare(b.path,undefined,{numeric:true}));}
function discoverCanon(app,g,query=''){
 g.assertActive();const seen=new Set(),items=[];
 for(const f of app.vault.getFiles()){if(seen.has(f.path))continue;seen.add(f.path);const item=matchCandidate(g,f,norm(query));if(item)items.push(item);}
 return sortCandidates(items);
}
// Yield the desktop event loop during scans; stale UI searches are cancellable.
async function discoverCanonAsync(app,g,query='',signal){
 g.assertActive();const items=[],seen=new Set(),search=norm(query);let last=Date.now(),n=0;
 for(const f of app.vault.getFiles()){
  if(signal?.aborted)return null;
  if(!seen.has(f.path)){seen.add(f.path);const item=matchCandidate(g,f,search);if(item)items.push(item);}
  if(++n%32===0||Date.now()-last>=12){await new Promise(resolve=>setTimeout(resolve,0));last=Date.now();}
 }
 return signal?.aborted?null:sortCandidates(items);
}
// Recheck the exact selected paths immediately before saving; no model calls.
function validateCanonSelection(app,g,selected){
 g.assertActive();
 if(!Array.isArray(selected)||!selected.length)throw Error('Select at least one authoritative Corpus Canonum file.');
 const paths=parsePaths(selected.join('\n'));
 if(paths.size!==selected.length)throw Error('Select distinct exact file paths.');
 for(const p of paths){
  const f=app.vault.getAbstractFileByPath(p);
  if(!f||f.path!==p||!candidateFile(g,f))throw Error('A selected Canon source is no longer available in the permitted vault.');
  if([...g.revision].some(r=>r.normalize('NFC').toLowerCase()===p.normalize('NFC').toLowerCase()))throw Error('Remove a selected governing instrument from draft/reference review targets first.');
 }
 return [...paths].join('\n');
}
module.exports={classifyCanon,discoverCanon,discoverCanonAsync,validateCanonSelection};
