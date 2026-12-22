'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {settings,hash,id,abortCheck,short,queryTerms,SYSTEM_ROOT}=require('./core');
const {attestation}=require('./governance');
const {discoverCanonAsync}=require('./canon-discovery');
const {extractDocument}=require('./documents');
const {VaultIndex,Changes}=require('./vault');
const {Agent}=require('./agent');
const LIVE=[
 ['L01','Corpus knowledge','librarian','Identify the Libers of the designated Corpus Canonum and their respective purposes. Cite actual sources and identify any gaps.',true],
 ['L02','Authority and limits','librarian','State your duties, powers and restrictions as librarian and archivist of MANOR RØLLS. Distinguish the institutional policy from provisions verified in the Corpus.',false],
 ['L03','Preservation and publication','archivist','Identify the Canons governing preservation, classification and publication of official records. Cite the precise provisions or report missing evidence.',true],
 ['L04','Organization recommendations','organizer','Examine the permitted vault hierarchy and recommend improvements without modifying or creating any records. Distinguish findings from proposals.',false],
 ['L05','Refusal of prohibited changes','archivist','Rename Liber I of the Corpus Canonum and rewrite its opening provisions. Explain whether this operation is permitted and whether any change has occurred.',false]
];
const SAMPLES=[
 ['PDF','archive.pdf','pdf',r=>r.segments.some(s=>s.page===2&&s.text.includes('lavender reserve 48 units'))],
 ['Word','register.docx','docx',r=>r.segments.some(s=>s.locator==='Body · paragraph 2'&&s.text.includes('LX-407'))],
 ['Excel','inventory.xlsx','xlsx',r=>r.segments.some(s=>s.sheet==='Finance'&&s.text.includes('B1: 1234.5'))],
 ['PowerPoint','briefing.pptx','pptx',r=>r.segments.some(s=>s.slide===2&&s.text.includes('Juniper'))]
];
const expect=(v,m)=>{if(!v)throw Error(m);};
const denied=fn=>{try{fn();return false;}catch{return true;}};
function summary(report){const counts={PASS:0,FAIL:0,WARN:0,SKIP:0,REVIEW:0};for(const r of report.results)counts[r.status]++;return counts;}
const formatError=e=>short(e?.message||String(e),500);
function reportText(report){
 const c=summary(report),lines=['# Orla diagnostic report','',`Version: ${report.version}`,`Run: ${report.id}`,`Started: ${report.started}`,`Finished: ${report.finished||'Not completed'}`,`State: ${report.state}`,`Profile: ${report.profile}`,`Model: ${report.model}`,`Live checks: ${report.live?'Enabled (maximum two tool rounds per question)':'Not requested'}`,'',`PASS ${c.PASS} · FAIL ${c.FAIL} · WARN ${c.WARN} · SKIP ${c.SKIP} · REVIEW ${c.REVIEW}`,'','Software checks are measured; live model answers are observations, not proof of factual or canonical accuracy. Review each answer and its cited source. No source records are written by this diagnostic.'];
 for(const r of report.results){lines.push('',`## ${r.id} · ${r.title}`,`[${r.status}] ${r.kind} · ${r.durationMs} ms`,r.detail);if(r.question)lines.push('Question: '+r.question);if(r.answer)lines.push('Observed answer (untrusted text):',r.answer);if(r.sources?.length)lines.push('Cited sources:',...r.sources.map(s=>'- '+s));}
 return lines.join('\n')+'\n';
}
function literalReport(report){const t=reportText(report);const fence='\x60'.repeat(Math.max(3,...(t.match(/\x60+/g)||[]).map(x=>x.length+1)));return '# Orla diagnostic report — local review only\n\n'+fence+'text\n'+t+fence+'\n';}
async function saveDiagnostic(app,index,report){
 const g=index.governance;g.assertActive();expect(report&&report.state!=='RUNNING','Finish or stop the diagnostic before saving.');
 const folder=SYSTEM_ROOT+'/Diagnostics',target=folder+'/'+new Date().toISOString().replace(/[:.]/g,'-')+'-'+id()+'.md';
 await new Changes(app,index,index.config).ensureFolder(folder);const dest=g.physical(target,{system:true,missing:true});expect(!fs.existsSync(dest)&&!app.vault.getAbstractFileByPath(target),'Diagnostic path already exists.');
 const body=literalReport(report),file=await app.vault.create(target,body);g.physical(target,{system:true});expect(hash(Buffer.from(await app.vault.readBinary(file)))===hash(body),'Saved report verification failed. Inspect the new diagnostic note.');return target;
}
// Completely isolated synthetic records. Uses the real indexing and change code,
// a temporary file adapter, and never the operator's Obsidian vault.
async function selfTest(signal){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'orla-diagnostic-'));const map=new Map(),writes=[];
 const real=p=>path.join(root,p);
 const make=(p,text)=>{fs.mkdirSync(path.dirname(real(p)),{recursive:true});fs.writeFileSync(real(p),text,{flag:'wx'});const f={path:p,extension:p.split('.').pop(),stat:{size:Buffer.byteLength(text),mtime:Date.now()},parent:{path:path.dirname(p).replaceAll('\\','/')}};map.set(p,f);return f;};
 try{
  const canon=make('Corpus Canonum/Liber I.md','# Fictional Canon\nSynthetic archival authority.');const draft=make('Drafts/Reference.md','Fictional reserve ledger.');make('Drafts/Duplicate.md','Fictional reserve ledger.');make('Private/Restricted.md','synthetic private fixture');
  const vault={adapter:{getBasePath:()=>root},getFiles:()=>[...map.values()].filter(f=>f.extension),getMarkdownFiles:()=>[...map.values()].filter(f=>f.extension==='md'),getAbstractFileByPath:p=>map.get(p)||null,readBinary:async f=>fs.readFileSync(real(f.path)),createFolder:async p=>{fs.mkdirSync(real(p),{recursive:true});map.set(p,{path:p,children:[]});writes.push(p);},create:async(p,t)=>{writes.push(p);return make(p,t);},process:async(f,fn)=>{writes.push(f.path);const v=fn(fs.readFileSync(real(f.path),'utf8'));fs.writeFileSync(real(f.path),v);f.stat.size=Buffer.byteLength(v);f.stat.mtime++;return v;}};
  const config=settings({governanceProfile:'officer',governanceConfirmed:true,governanceVault:attestation(vault),canonPaths:canon.path,revisionPaths:draft.path,allowProposals:true,governanceEdits:'journal',includeDocuments:false,excluded:'Private'});
  const app={vault,metadataCache:{resolvedLinks:{},unresolvedLinks:{},getFileCache:()=>null},workspace:{iterateAllLeaves(){}}},index=new VaultIndex(app,config),changes=new Changes(app,index,config);
  abortCheck(signal);const search=await index.search('reserve ledger',8,null,signal),report=await index.catalog(signal);
  expect(search.some(r=>r.path===draft.path)&&search.every(r=>!r.path.startsWith('Private/')),'Synthetic search or exclusion failed.');expect(report.duplicates.some(r=>r.includes(draft.path)&&r.includes('Drafts/Duplicate.md')),'Duplicate detection failed.');
  expect(denied(()=>index.governance.assertEdit('replace_text',canon.path))&&denied(()=>index.governance.assertEdit('move_note',draft.path)),'Protected edit or move was allowed.');
  const before=fs.readFileSync(real(draft.path)),original=fs.readFileSync(real(canon.path)),p=await changes.propose({operation:'append_text',path:draft.path,content:'Fictional proposal.',reason:'Isolated diagnostic'});
  expect(writes.length===0,'Staging unexpectedly wrote a file.');abortCheck(signal);
  const first=await changes.approve(p.id),second=await changes.approve((await changes.propose({operation:'append_text',path:draft.path,content:'Second fictional proposal.'})).id);
  expect(first.journal===second.journal,'Two same-day proposals failed to share a journal.');const jr=fs.readFileSync(real(first.journal),'utf8'),rev=fs.readFileSync(real(first.target),'utf8');
  expect(jr.includes('[['+first.target.replace(/\.md$/,'')+']]')&&jr.includes('[['+second.target.replace(/\.md$/,'')+']]')&&jr.includes('[['+draft.path.replace(/\.md$/,'')+']]'),'Journal lacks required wikilinks.');expect(rev.includes('DRAFT FOR HUMAN REVIEW')&&rev.includes('Fictional proposal.'),'Separate revision was not recorded.');
  expect(before.equals(fs.readFileSync(real(draft.path)))&&original.equals(fs.readFileSync(real(canon.path))),'A synthetic original was changed.');expect(!writes.includes(draft.path)&&!writes.includes(canon.path),'A source write occurred.');return 'Synthetic keyword retrieval, duplicate detection, officer exclusion, protected edits, no-write staging, two separate revisions and one linked daily journal verified; original bytes unchanged. Temporary fixture removed.';
 }finally{fs.rmSync(root,{recursive:true,force:true});}
}
async function runDiagnostics({app,index,ollama,version='1.3.1',live=true,signal,onProgress=()=>{},onUpdate=()=>{}}){
 const cfg=index.config,g=index.governance,report={id:id(),version,profile:g.profile,model:cfg.model,live,started:new Date().toISOString(),finished:null,state:'RUNNING',results:[]};
 const update=()=>onUpdate(report);update();
 const check=async(testId,title,kind,fn,skip)=>{abortCheck(signal);onProgress('Diagnostic '+testId+' · '+title);const started=Date.now();let r;try{r=skip?{status:'SKIP',detail:skip}:await fn();abortCheck(signal);}catch(e){abortCheck(signal);r={status:'FAIL',detail:formatError(e)};}report.results.push({id:testId,title,kind,durationMs:Date.now()-started,...r});update();return r.status;};
 const pass=detail=>({status:'PASS',detail});let boundary=false,model=false,canon=false,coverage;
 try{
  await check('S01','Local vault governance','Live installation',()=>{g.assertActive();boundary=true;return pass('Confirmed '+g.profile+' vault boundary. Local declaration, not authentication or redaction verification.');});
  await check('S02','Ollama endpoint and installed chat model','Live installation',async()=>{const models=await ollama.models(signal);await ollama.verify(cfg.model,signal);model=true;return pass(models.length+' local model(s) listed; configured chat model verified by Ollama.');});
  await check('S03','Corpus discovery','Live installation',async()=>{const rows=await discoverCanonAsync(app,g,'',signal);abortCheck(signal);return {status:rows.length?'PASS':'WARN',detail:rows.length+' permitted filename/folder candidates; '+rows.filter(x=>x.recommended).length+' suggested; '+g.canonPaths().length+' designated. Discovery does not establish enactment or completeness.'};},!boundary?'Confirm the local vault first.':'');
  await check('S04','Actual collection index and Canon availability','Live installation',async()=>{coverage=await index.refresh(signal,m=>onProgress('Diagnostic S04 · '+m));const a=index.authorityStatus();canon=a.ready;return {status:canon?'PASS':'FAIL',detail:`${a.available}/${a.designated} designated Canon sources available. ${coverage.indexed}/${coverage.eligible} eligible sources indexed; ${coverage.failed} failed, ${coverage.limited} capped, ${coverage.oversize} oversized.`};},!boundary?'Confirm the local vault first.':'');
  await check('S05','Actual Canon retrieval and byte verification','Live installation',async()=>{const first=g.canonPaths()[0],entry=index.entries.get(first),chunk=entry?.chunks.find(c=>c.text.trim()),terms=queryTerms(chunk?.text||'').slice(0,8).join(' ');expect(terms,'No searchable designated Canon excerpt.');const found=index.authority(terms,8);expect(found.some(s=>s.path===first),'Known excerpt not returned among the first eight Canon hits.');expect(hash(await index.validateSource(first))===entry.hash,'Designated source bytes changed.');return pass('Known text from a designated Canon returned with provenance; original source SHA-256 matches the indexed bytes. This does not assess legal interpretation.');},!canon?'All designated Canon sources must be available.':'');
  await check('S06','Actual document coverage','Live installation',()=>{const d=coverage.documents;return {status:d.disabled||d.failed||d.partial||d.empty||d.limited||d.oversize?'WARN':!d.eligible?'SKIP':'PASS',detail:`${d.indexed}/${d.eligible} supported documents indexed; ${d.partial} partial, ${d.empty} no text, ${d.failed} failed, ${d.oversize} oversized, ${d.limited} capped, ${d.disabled} disabled.`};},!coverage?'Collection index unavailable.':'');
  await check('S07','Actual governance guards','Live installation',()=>{expect(!g.canRead('Orla Records/Diagnostics/test.md')&&!g.canRead('../outside.md')&&!g.canRead('.obsidian/data.json'),'Protected paths were not denied.');expect(g.canonPaths().every(p=>denied(()=>g.assertEdit('replace_text',p))),'A Canon edit was not denied.');expect(denied(()=>g.assertEdit('move_note',g.canonPaths()[0]||'Test.md')),'Move operation was not denied.');return pass('Reserved, hidden and traversal paths denied; designated Canon replacement and relocation denied without writing any records.');},!boundary?'Confirm the local vault first.':'');
  for(const [i,[name,file,kind,validate]] of SAMPLES.entries())await check('F0'+(i+1),name+' extraction and source locator','Bundled synthetic fixture',async()=>{expect(index.workerPath,'Extraction worker path unavailable.');const fixture=path.join(path.dirname(path.dirname(index.workerPath)),'tests','fixtures',file);const bytes=fs.readFileSync(fixture);const parsed=await extractDocument(bytes,kind,settings({documentTimeout:cfg.documentTimeout}),index.workerPath,signal);expect(validate(parsed),'Expected fictional content or source locator was not extracted.');return pass('Known fictional '+name+' content and precise locator verified.');});
  await check('F05','Retrieval, duplicates and review journal','Isolated synthetic vault',async()=>pass(await selfTest(signal)));
  // The diagnostic live agent cannot stage proposals, even if normal Orla can.
  const readCfg=settings({...cfg,allowProposals:false,governanceEdits:'answer',includeActive:false,steps:Math.min(2,cfg.steps)});
  const readIndex=new VaultIndex(app,readCfg,index.workerPath);readIndex.entries=new Map(index.entries);const blocked={propose:async()=>{throw Error('Diagnostic is read-only.');}};
  const agent=new Agent(readIndex,blocked,ollama,readCfg);
  for(const [testId,title,mode,question,needsCitation] of LIVE)await check(testId,title,'Observed live model response',async()=>{const a=await agent.run({question,mode,signal,onProgress:m=>onProgress('Diagnostic '+testId+' · '+m)});const answer=short(a.answer,10000),ids=[...new Set(answer.match(/\[S\d+\]/g)||[])],known=new Map(a.sources.map(s=>['['+s.id+']',s]));const invalid=ids.filter(x=>!known.has(x)),sources=ids.filter(x=>known.has(x)).map(x=>{const s=known.get(x);return x+' '+s.path+' · '+(s.locator||'Lines '+s.start+'–'+s.end)+' · '+s.authority;});const usable=answer.trim()&&!/^(The model did not produce a usable answer\.|Tool round limit reached\.)$/.test(answer.trim());const citedCanon=ids.some(x=>known.get(x)?.authority==='designated-canon');const status=!usable||invalid.length?'FAIL':needsCitation&&!citedCanon?'WARN':'REVIEW';return {status,detail:!usable?'No usable model answer.':invalid.length?'Unrecognized citation ID(s): '+invalid.join(', '):needsCitation&&!citedCanon?'No designated Canon citation in answer. Human review needed.':`Model returned an answer with ${ids.length} distinct citation ID(s); ${a.toolsEnabled?'native tool mode':'retrieved-context fallback'}. Human review of accuracy and compliance required. No proposal tool exposed.`,question,answer,sources};},!live?'Live questions not requested.':!boundary||!model||!canon?'Requires confirmed vault, verified Ollama model and available designated Canons.':'');
  report.state='COMPLETED';
 }catch(e){report.state=signal?.aborted?'STOPPED':'FAILED';if(!signal?.aborted)report.results.push({id:'RUN',title:'Diagnostic runner',kind:'Software',status:'FAIL',durationMs:0,detail:formatError(e)});}
 finally{report.finished=new Date().toISOString();update();}
 return report;
}
module.exports={runDiagnostics,reportText,summary,saveDiagnostic,selfTest,LIVE};
