'use strict';
const crypto = require('node:crypto');
const SYSTEM_ROOT = 'Orla Records';
const defaults = Object.freeze({host:'http://127.0.0.1:11434',model:'qwen2.5:3b',embeddingModel:'nomic-embed-text',scope:'',excluded:'Private, .obsidian, .trash',semantic:false,includeActive:true,maxNotes:5000,maxFileKB:256,maxIndexMB:48,maxSemanticChunks:1200,context:8192,steps:6,timeout:180,staleDays:365,allowProposals:true,includeDocuments:true,maxDocumentFiles:300,maxDocumentMB:25,maxDocumentTextKB:512,maxDocumentUnits:2000,documentTimeout:90});
const int = (v,min,max,fallback) => Number.isFinite(Number(v)) ? Math.min(max,Math.max(min,Math.floor(Number(v)))) : fallback;
function settings(raw={}){const s={...defaults,...raw}; for(const [k,min,max] of [['maxNotes',1,20000],['maxFileKB',8,1024],['maxIndexMB',4,128],['maxSemanticChunks',20,5000],['context',4096,32768],['steps',1,12],['timeout',15,600],['staleDays',1,3650],['maxDocumentFiles',1,5000],['maxDocumentMB',1,100],['maxDocumentTextKB',32,2048],['maxDocumentUnits',1,10000],['documentTimeout',5,300]])s[k]=int(s[k],min,max,defaults[k]);return s;}
function pathOf(value,{markdown=false,empty=false}={}){
 if(typeof value!=='string')throw Error('Path must be text.');
 const p=value.trim().replace(/\\/g,'/');
 if(!p&&empty)return '';
 if(!p||p.startsWith('/')||p.endsWith('/')||p.length>700||/[\x00-\x1f<>:"|?*]/.test(p))throw Error('Use a relative vault path.');
 const parts=p.split('/'); if(parts.some(x=>!x||x==='.'||x==='..'||x.startsWith('.')||/[. ]$/.test(x)||/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(x)))throw Error('Hidden, traversal, or invalid paths are not allowed.');
 if(markdown&&!/\.md$/i.test(p))throw Error('Only Markdown (.md) notes may be changed.');
 return p;
}
function under(path,root){return !root||path.toLowerCase()===root.toLowerCase()||path.toLowerCase().startsWith(root.toLowerCase()+'/');}
function isAllowed(path,s){try{path=pathOf(path);const root=pathOf(s.scope||'',{empty:true});if(!under(path,root)||under(path,SYSTEM_ROOT))return false;for(const raw of String(s.excluded||'').split(/[,\n]/)){const ex=raw.trim().replace(/\\/g,'/').replace(/\/+$/,'');if(ex&&under(path,ex))return false;}return true;}catch{return false;}}
const hash = s=>crypto.createHash('sha256').update(s).digest('hex');
const id = ()=>crypto.randomUUID();
const short = (v,n=1000)=>String(v??'').slice(0,n);
const STOP=new Set('a an and are as at be been but by can could did do does for from had has have how i in is it its me my of on or our please so than that the their them there these they this those to was we were what when where which who will with would you your about tell find show note notes vault'.split(' '));
function tokens(s){return String(s).normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu)||[];}
function queryTerms(q){const all=tokens(q);const filtered=all.filter(x=>!STOP.has(x));return [...new Set(filtered.length?filtered:all)].slice(0,24);}
function chunkText(text,max=1400){if(!text)return [{start:1,end:1,text:''}];const lines=text.split(/\r?\n/),chunks=[];let buf='',start=1;function push(end){if(buf)chunks.push({start,end,text:buf});buf='';}for(let i=0;i<lines.length;i++){let line=lines[i];if(line.length>max){push(i);for(let j=0;j<line.length;j+=max)chunks.push({start:i+1,end:i+1,text:line.slice(j,j+max)});start=i+2;continue;}if(buf&&buf.length+line.length+1>max){push(i);start=i+1;}if(!buf)start=i+1;buf+=(buf?'\n':'')+line;}push(lines.length);return chunks.length?chunks:[{start:1,end:1,text:''}];}
function frequencies(text){const map=new Map();for(const t of tokens(text)) map.set(t,(map.get(t)||0)+1);return map;}
function rankChunks(chunks,query,limit=8){const terms=queryTerms(query);if(!terms.length)return [];const dfs=new Map(terms.map(t=>[t,0]));for(const c of chunks)for(const t of terms)if(c.freq.has(t)||c.titleFreq.has(t))dfs.set(t,dfs.get(t)+1);const avg=chunks.reduce((n,c)=>n+c.length,0)/Math.max(chunks.length,1)||1;const phrase=String(query).trim().toLowerCase();const scored=[];for(const c of chunks){let score=0;for(const t of terms){const tf=c.freq.get(t)||0;const title=c.titleFreq.get(t)||0;const weight=Math.log(1+(chunks.length-dfs.get(t)+0.5)/(dfs.get(t)+0.5));score+=weight*((tf*2.2)/(tf+1.2*(0.25+0.75*c.length/avg))+2.4*Math.min(title,1));}if(score&&phrase.length>3&&c.text.toLowerCase().includes(phrase))score+=3;if(score>0)scored.push({...c,score});}return scored.sort((a,b)=>b.score-a.score||a.path.localeCompare(b.path)||a.start-b.start).slice(0,limit);}
function cosine(a,b){if(!a||!b||a.length!==b.length||!a.length)return -1;let d=0,x=0,y=0;for(let i=0;i<a.length;i++){d+=a[i]*b[i];x+=a[i]*a[i];y+=b[i]*b[i];}return x&&y?d/Math.sqrt(x*y):-1;}
function publicChunk(c){return {path:c.path,start:c.start,end:c.end,text:c.text,...(c.kind?{kind:c.kind,locator:c.locator,unit:c.unit,page:c.page,slide:c.slide,sheet:c.sheet,range:c.range}: {})};}
function lineRead(text,start=1,count=70){const lines=text.split(/\r?\n/);const n=int(start,1,Math.max(1,lines.length),1),len=int(count,1,150,70);let part=lines.slice(n-1,n-1+len).join('\n');if(part.length>5500)part=part.slice(0,5500)+'\n[excerpt truncated]';return {start:n,end:Math.min(lines.length,n+len-1),text:part,totalLines:lines.length};}
function validateModelName(value){const model=String(value||'').trim();if(!model||model.length>200||! /^[a-z\d][a-z\d._:/-]*$/i.test(model)||/(?:^|[:/.-])cloud(?:$|[:/.-])/i.test(model))throw Error('Choose an installed, local Ollama model (cloud model names are blocked).');return model;}
function isRemoteModel(info={}){return !!(info.remote_host||info.remote_model||info.remoteHost||info.remoteModel||info.details?.remote_host||info.details?.remote_model||info.model_info?.['general.remote_host']||info.model_info?.['general.remote_model']);}
function canonicalHost(value){let u;try{u=new URL(String(value));}catch{throw Error('Enter a valid loopback Ollama URL.');}if(u.protocol!=='http:'||!['127.0.0.1','localhost','[::1]'].includes(u.hostname)||u.username||u.password||u.search||u.hash||u.pathname!=='/')throw Error('Only a loopback HTTP Ollama server is permitted.');return `http://${u.hostname==='localhost'?'127.0.0.1':u.hostname}:${u.port||'11434'}`;}
function duplicateGroups(entries){const groups=new Map();for(const e of entries){if(!e.text.trim())continue;const k=hash(e.text.replace(/\r\n/g,'\n').trim());if(!groups.has(k))groups.set(k,[]);groups.get(k).push(e.path);}return [...groups.values()].filter(g=>g.length>1);}
function abortCheck(signal){if(signal?.aborted)throw Error('Stopped by user.');}
module.exports={SYSTEM_ROOT,defaults,settings,int,pathOf,under,isAllowed,hash,id,short,tokens,queryTerms,chunkText,frequencies,rankChunks,cosine,publicChunk,lineRead,validateModelName,isRemoteModel,canonicalHost,duplicateGroups,abortCheck};
