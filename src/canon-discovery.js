'use strict';
// Name-based discovery only. It neither reads document content nor grants authority.
// Every designation must come from an explicit human confirmation.
const fs=require('node:fs');
const {parsePaths}=require('./governance');
const {documentKind}=require('./documents');
const norm=s=>String(s).normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const corpus=/\bcorpus canonum\b/;
const liber=/\bliber (?:i{1,3}|iv|v(?:i{1,3})?|ix|x|[1-9]|10)\b/;
const commentary=/\b(?:wiki|commentary|commentaries|draft|drafts|template|templates|forms|form|index|indexes|register|registers|summary|summaries|notes|guide|guides|copy|copies|backup|backups|superseded|obsolete|extract|excerpts|translation|translations|reference|references|corpus administrationis)\b/;
function classifyCanon(p){
 const parts=p.split('/'),file=norm(parts.pop().replace(/\.[^.]+$/,'')),folders=parts.map(norm),joined=[...folders,file].join(' ');
 const named=corpus.test(file),inCorpus=folders.some(s=>corpus.test(s)),isLiber=liber.test(file),inLiber=folders.some(s=>liber.test(s));
 if(!named&&!inCorpus&&!isLiber&&!inLiber)return null;
 const caution=commentary.test(joined);
 return {path:p,recommended:!caution,reason:caution?'Possible reference, draft, copy or Wiki material — inspect before selecting':named?'Corpus Canonum in filename':isLiber?'Liber number in filename':inCorpus?'Within a Corpus Canonum folder':'Within a numbered Liber folder'};
}
function supported(f){return f&&typeof f.path==='string'&&(/\.md$/i.test(f.path)||!!documentKind(f));}
function candidateFile(g,f){
 if(!supported(f)||!g.canRead(f.path))return false;
 try{const resolved=g.physical(f.path);const st=fs.statSync(resolved);return st.isFile()&&st.nlink===1;}catch{return false;}
}
function discoverCanon(app,g,query=''){
 g.assertActive();
 const search=norm(query),words=search.split(' ').filter(Boolean),items=[],seen=new Set();
 for(const f of app.vault.getFiles()){
  if(!supported(f)||seen.has(f.path))continue;
  const match=classifyCanon(f.path),prior=g.canon.has(f.path);
  if(words.length&&!words.every(w=>norm(f.path).includes(w)))continue;
  if(!words.length&&!match&&!prior)continue;
  if(!candidateFile(g,f))continue;
  seen.add(f.path);
  items.push({...match,path:f.path,recommended:match?.recommended===true,reason:match?.reason||'Existing designation or manual filename search',designated:prior});
 }
 return items.sort((a,b)=>Number(b.designated)-Number(a.designated)||Number(b.recommended)-Number(a.recommended)||a.path.localeCompare(b.path,undefined,{numeric:true}));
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
module.exports={classifyCanon,discoverCanon,validateCanonSelection};
