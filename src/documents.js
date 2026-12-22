'use strict';
const {Worker}=require('node:worker_threads');
const {spawn}=require('node:child_process');
const {abortCheck}=require('./core');
const DOCUMENTS=new Set(['pdf','docx','xlsx','pptx']);
const documentKind=f=>DOCUMENTS.has(String(f?.extension||'').toLowerCase())?String(f.extension).toLowerCase():null;
// Electron renderer V8 does not expose Node's worker-thread platform. Use
// the same bounded parser in a separate, non-shell Node-mode child process.
function extractWithChild(bytes,kind,limits,workerPath,timeout,signal){
 abortCheck(signal);
 return new Promise((resolve,reject)=>{
  let child,timer,done=false,total=0;const output=[];
  const finish=(err,result)=>{if(done)return;done=true;clearTimeout(timer);signal?.removeEventListener('abort',stop);if(child&&child.exitCode===null)child.kill();err?reject(err):resolve(result);};
  const stop=()=>finish(Error('Stopped by user.'));
  try{
   const env={...process.env,ELECTRON_RUN_AS_NODE:'1'};delete env.NODE_OPTIONS;
   child=spawn(process.execPath,['--max-old-space-size=256',workerPath,'--orla-stdin',kind,String(limits.maxTextBytes),String(limits.maxUnits)],{env,shell:false,windowsHide:true,stdio:['pipe','pipe','ignore']});
   const cap=limits.maxTextBytes*8+limits.maxUnits*1024+65536;
   child.stdout.on('data',chunk=>{total+=chunk.length;if(total>cap){finish(Error('Document parser exceeded output limit.'));return;}output.push(chunk);});
   child.once('error',e=>finish(e));
   child.once('close',code=>{if(done)return;if(code!==0){finish(Error('Local document parser stopped ('+code+').'));return;}try{const m=JSON.parse(Buffer.concat(output).toString('utf8'));m?.ok?finish(null,m.result):finish(Error(m?.error||'Document extraction failed.'));}catch{finish(Error('Local document parser returned an invalid response.'));}});
   child.stdin.on('error',e=>finish(e));
   timer=setTimeout(()=>finish(Error('Document extraction timed out.')),timeout*1000);
   signal?.addEventListener('abort',stop,{once:true});if(signal?.aborted){stop();return;}
   child.stdin.end(bytes);
  }catch(e){finish(e);}
 });
}
function extractDocument(data,kind,config,workerPath,signal){abortCheck(signal);if(!DOCUMENTS.has(kind))return Promise.reject(Error('Unsupported document format.'));if(!workerPath)return Promise.reject(Error('Document extraction worker not found. Reinstall the complete plugin folder.'));const bytes=Buffer.from(data);if(bytes.length>config.maxDocumentMB*1024*1024)return Promise.reject(Error('Document exceeds the configured binary size limit.'));const limits={maxTextBytes:config.maxDocumentTextKB*1024,maxUnits:config.maxDocumentUnits};if(process.versions.electron)return extractWithChild(bytes,kind,limits,workerPath,config.documentTimeout,signal);return new Promise((resolve,reject)=>{let worker,timer,done=false;const finish=(err,value)=>{if(done)return;done=true;clearTimeout(timer);signal?.removeEventListener('abort',stop);if(worker)worker.terminate().catch(()=>{});err?reject(err):resolve(value);};const stop=()=>finish(Error('Stopped by user.'));try{worker=new Worker(workerPath,{workerData:{data:bytes,kind,limits},resourceLimits:{maxOldGenerationSizeMb:256,maxYoungGenerationSizeMb:48}});worker.once('message',m=>m?.ok?finish(null,m.result):finish(Error(m?.error||'Document extraction failed.')));worker.once('error',e=>finish(e));worker.once('exit',code=>finish(Error(`Document worker stopped (${code}).`)));timer=setTimeout(()=>finish(Error('Document extraction timed out.')),config.documentTimeout*1000);signal?.addEventListener('abort',stop,{once:true});if(signal?.aborted)stop();}catch(e){finish(e);}});}
function location(s){return s.locator||`Lines ${s.start}–${s.end}`;}
module.exports={DOCUMENTS,documentKind,extractDocument,extractWithChild,location};
