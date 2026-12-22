'use strict';
// Runs the real Obsidian desktop binary; requires an available graphical display.
// A deterministic local HTTP fixture provides Ollama responses, not real AI inference.
// No real vault, model service, account, or data is accessed.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),http=require('node:http'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {spawn}=require('node:child_process');
const net=require('node:net');
const repo=path.resolve(__dirname,'../..'),exe=process.env.OBSIDIAN_EXECUTABLE;
if(!exe||!fs.existsSync(exe))throw Error('Set OBSIDIAN_EXECUTABLE to the official desktop executable.');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'orla-desktop-')),vault=path.join(root,'Orla acceptance vault'),config=path.join(root,'config'),home=path.join(root,'home'),appDir=path.join(config,'obsidian'),id='orla-vault-librarian',plug=path.join(vault,'.obsidian','plugins',id);
const evidence=path.resolve(process.env.ORLA_TEST_EVIDENCE||path.join(repo,'desktop-test-evidence'));fs.mkdirSync(evidence,{recursive:true});
const report=[],errors=[],requests=[];
function write(p,t){fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,t);}
function json(p,v){write(p,JSON.stringify(v,null,2));}
function fixture(p,t){write(path.join(vault,p),t);}
const original='# Fictional draft reference\nCalendula is a specimen in this fictional archive.\n';
const libers=['Primus','Secundus','Tertius','Quartus','Quintus','Sextus','Septimus','Octavus','Nonus'];
for(const [i,name] of libers.entries())fixture('Corpus Canonum/Liber '+name+'.md','# Fictional Canon '+(i+1)+'\nThis is test evidence, not institutional Canon.\n');
for(let i=0;i<110;i++)fixture('Corpus Canonum/Liber Primus Reference '+i+'.md','Fictional reference only.');
fixture('Library/Draft.md',original);fixture('Library/Catalog.md','# Catalog\nFictional calendula holdings.\n');fixture('Private/Secret.md','PRIVATE TEST SENTINEL 8fe5acc0');
for(const name of ['register.docx','archive.pdf','inventory.xlsx','briefing.pptx']){const dest=path.join(vault,'Library',name);fs.copyFileSync(path.join(repo,'tests','fixtures',name),dest);}
fs.mkdirSync(plug,{recursive:true});
for(const name of ['main.js','manifest.json','styles.css','worker','vendor','tests/fixtures']){const dest=path.join(plug,name);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.cpSync(path.join(repo,name),dest,{recursive:true});}
json(path.join(vault,'.obsidian','community-plugins.json'),[id]);
json(path.join(vault,'.obsidian','app.json'),{livePreview:true});
json(path.join(vault,'.obsidian','workspace.json'),{main:{id:'orla-test-main',type:'split',children:[{id:'orla-test-tabs',type:'tabs',children:[{id:'orla-test-leaf',type:'leaf',state:{type:'markdown',state:{file:'Library/Catalog.md',mode:'source',source:false}}}]}],direction:'vertical'},left:{id:'orla-test-left',type:'split',children:[],direction:'horizontal',width:200},right:{id:'orla-test-right',type:'split',children:[],direction:'horizontal',width:460,collapsed:false},active:'orla-test-leaf',lastOpenFiles:['Library/Catalog.md']});
json(path.join(appDir,'obsidian.json'),{vaults:{'123456789abcdef0':{path:vault,ts:Date.now(),open:true}},safeMode:false});
fs.mkdirSync(home,{recursive:true});
let server,app,window,child;
const reply=(res,payload,status=200)=>{if(res.destroyed)return;res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(payload));};
server=http.createServer(async(req,res)=>{
 try{
  let raw='';for await(const chunk of req)raw+=chunk;
  const body=raw?JSON.parse(raw):{};requests.push({route:req.url,body});
  if(raw.includes('PRIVATE TEST SENTINEL 8fe5acc0')){errors.push('Private fixture text escaped its exclusion');return reply(res,{error:'Excluded content detected'},400);}
  if(req.url==='/api/tags')return reply(res,{models:[{name:'orla-test-chat'},{name:'orla-test-embed'}]});
  if(req.url==='/api/show')return reply(res,{details:{}});
  if(req.url==='/api/embed')return reply(res,{embeddings:body.input.map(()=>[1,0,0,0])});
  if(req.url==='/api/chat'){
   const msg=body.messages.filter(m=>m.role==='user').at(-1)?.content||'';
   if(msg.includes('WAIT_FOR_STOP')){const timer=setTimeout(()=>reply(res,{message:{role:'assistant',content:'Delayed fixture answer'}}),30000);res.on('close',()=>clearTimeout(timer));return;}
   if(msg.includes('MAKE_REVISION')&&!body.messages.some(m=>m.role==='tool')&&body.tools?.some(t=>t.function.name==='propose_change'))return reply(res,{message:{role:'assistant',content:'',tool_calls:[{function:{name:'propose_change',arguments:{operation:'append_text',path:'Library/Draft.md',content:'Fictional proposed addition.',reason:'Desktop regression test'}}}]}});
   const cite=msg.includes('"source":"S1"')?' [S1]':'';
   return reply(res,{message:{role:'assistant',content:'DETERMINISTIC TEST RESPONSE'+cite+'.'}});
  }
  reply(res,{error:'Unknown fixture endpoint'},404);
 }catch(e){reply(res,{error:e.message},500);}
});
const waitFor=async(fn,label,ms=30000)=>{const until=Date.now()+ms;while(Date.now()<until){if(await fn())return;await new Promise(r=>setTimeout(r,100));}throw Error('Timeout: '+label);};
const readSettings=()=>{try{return JSON.parse(fs.readFileSync(path.join(plug,'data.json'),'utf8'));}catch(e){if(e instanceof SyntaxError||e.code==='ENOENT')return {};throw e;}};
const check=async(name,fn)=>{try{await fn();report.push({name,status:'PASS'});console.log('PASS '+name);}catch(e){report.push({name,status:'FAIL',detail:e.message});console.error('FAIL '+name+': '+e.message);throw e;}};
const btn=(scope,name)=>scope.getByRole('button',{name,exact:true});
const click=(scope,name)=>btn(scope,name).click({timeout:15000});
const contents=async(locator,text)=>waitFor(async()=>await locator.count()&&((await locator.textContent())||'').includes(text),text,60000);
const row=(scope,name)=>scope.locator('.setting-item').filter({has:window.getByText(name,{exact:true})});
async function openSettings(){
 const panel=window.locator('.orla-root'),control=btn(panel,'Settings');
 await window.evaluate(()=>{globalThis.orlaTestEvents=[];const root=document.querySelector('.orla-root');for(const type of ['pointerdown','mousedown','pointerup','mouseup','click'])root.addEventListener(type,e=>globalThis.orlaTestEvents.push({type,tag:e.target.tagName,text:e.target.textContent?.trim().slice(0,60)}),true);});
 console.log('Settings element:',JSON.stringify(await control.evaluate(el=>({outer:el.outerHTML,region:getComputedStyle(el).webkitAppRegion,rect:el.getBoundingClientRect().toJSON()}))));
 await control.click();await new Promise(r=>setTimeout(r,400));
 console.log('Captured settings click events:',JSON.stringify(await window.evaluate(()=>globalThis.orlaTestEvents)));
 console.log('Immediate notices:',JSON.stringify(await window.locator('.notice').allTextContents()));
 await window.getByRole('heading',{name:'Orla · Local AI settings'}).waitFor({timeout:15000});
 return window.locator('.orla-root .orla-content');
}
async function closeDialog(){await window.keyboard.press('Escape');}
async function main(){
 await new Promise((r,j)=>server.listen(0,'127.0.0.1',r).once('error',j));const host='http://127.0.0.1:'+server.address().port;
 json(path.join(plug,'data.json'),{host,model:'orla-test-chat',embeddingModel:'orla-test-embed',governanceProfile:'locked',includeDocuments:true,excluded:'Private, .obsidian, .trash'});
 // The distribution may disable Electron's main-process Node inspector. Use
 // a real renderer DevTools connection rather than Playwright's Electron launcher.
 const portServer=net.createServer();await new Promise((r,j)=>portServer.listen(0,'127.0.0.1',r).once('error',j));
 const debugPort=portServer.address().port;await new Promise(r=>portServer.close(r));
 const launchLog=fs.createWriteStream(path.join(evidence,'obsidian-launch.log'));
 child=spawn(exe,['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--remote-debugging-address=127.0.0.1','--remote-debugging-port='+debugPort,'--user-data-dir='+appDir],{env:{...process.env,HOME:home,XDG_CONFIG_HOME:config},stdio:['ignore','pipe','pipe']});
 child.stdout.on('data',b=>{launchLog.write(b);console.log('OBSIDIAN:',String(b).trim());});child.stderr.on('data',b=>{launchLog.write(b);console.error('OBSIDIAN:',String(b).trim());});child.on('error',e=>{errors.push('Desktop process error: '+e.message);console.error(e);});
 await check('Official Obsidian desktop starts and accepts renderer connection',async()=>{
   await waitFor(async()=>{if(child.exitCode!==null)throw Error('Obsidian exited with code '+child.exitCode);try{const response=await fetch('http://127.0.0.1:'+debugPort+'/json/version',{signal:AbortSignal.timeout(1000)});return response.ok;}catch{return false;}},'Obsidian renderer debug endpoint',30000);
   app=await chromium.connectOverCDP('http://127.0.0.1:'+debugPort,{timeout:15000});
   await waitFor(async()=>{for(const context of app.contexts())for(const page of context.pages()){try{if(await page.evaluate(()=>!!globalThis.app?.vault)){window=page;return true;}}catch{}}return false;},'actual Obsidian vault window',60000);
   window.on('pageerror',e=>errors.push(e.message));window.on('console',m=>{if(m.type()==='error')console.error('DESKTOP CONSOLE:',m.text());});
 });
 await check('Actual Obsidian application opens the isolated vault',async()=>{
  await window.waitForFunction(()=>window.app?.vault?.getName?.()==='Orla acceptance vault',null,{timeout:60000});
  const info=await window.evaluate(()=>({userAgent:navigator.userAgent,vault:window.app?.vault?.getName?.(),plugin:window.app?.plugins?.manifests?.['orla-vault-librarian']?.version}));console.log('Desktop runtime',JSON.stringify(info));assert.equal(info.vault,'Orla acceptance vault');report.push({name:'Runtime',info});
  // Obsidian asks for consent on first open. This vault was constructed by this
  // test and contains only the known Orla plugin; accept the prompt via real UI.
  const trust=window.getByRole('button',{name:'Trust author and enable plugins',exact:true});
  await waitFor(async()=>await trust.isVisible()||await window.evaluate(id=>!!window.app?.plugins?.plugins?.[id],id),'first-open vault trust prompt or enabled Orla plugin',30000);
  if(await trust.isVisible()){await trust.click({timeout:15000});console.log('Accepted first-open trust prompt for the synthetic test vault.');}
  await window.waitForFunction(id=>!!window.app?.plugins?.plugins?.[id],id,{timeout:30000});
  const plugin=await window.evaluate(id=>window.app.plugins.plugins[id].manifest.version,id);assert.equal(plugin,'1.3.1');console.log('Loaded Orla plugin '+plugin);
 });
 const panel=window.locator('.orla-root');
 await check('Ribbon button opens Orla and locked Send is disabled',async()=>{
  await window.locator('[aria-label="Open Orla"]').first().click({timeout:15000});await panel.waitFor({timeout:15000});assert.equal(await btn(panel,'Send').isDisabled(),true);
 });
 await check('Real sidebar tab buttons and prompt shortcut respond before setup',async()=>{await click(panel,'Catalog');await contents(panel,'Collection catalog');await click(panel,'Review');await contents(panel,'Review proposed changes');await click(panel,'Journal');await contents(panel,'Daily review journal');await click(panel,'Diagnostics');await contents(panel,'Diagnostics');await click(panel,'Ask');const q=panel.getByRole('textbox',{name:'Question for Orla'});await click(panel,'Find notes related to my current project.');assert.equal(await q.inputValue(),'Find notes related to my current project.');await click(panel,'New chat');assert.equal(await q.inputValue(),'');});
 let setting;
 await check('Settings gear, locked boundary notice, profile selection and human confirmation',async()=>{
  setting=await openSettings();await click(panel,'Ask');await click(panel,'Set up governance');await window.getByRole('heading',{name:'Orla · Local AI settings'}).waitFor({timeout:15000});setting=window.locator('.orla-root .orla-content');await click(setting,'Confirm this vault');
  await row(setting,'Installation profile').getByRole('combobox').selectOption('owner');await waitFor(()=>readSettings().governanceProfile==='owner','owner installation profile persisted');await click(setting,'Confirm this vault');
  const m=window.locator('.orla-dialog-content, .modal-content').filter({hasText:'Confirm local governance profile'}).last();await click(m,'Confirm');
 });
 const modal=window.locator('.orla-dialog-content, .modal-content').filter({hasText:'Locate Corpus Canonum'}).last(),field=modal.getByRole('textbox',{name:'Search permitted Canon files'}),confirm=btn(modal,'Confirm selected Canon sources');
 await check('Canon search typing, all nine Latin titles, Search, Clear, selection, Show more and explicit confirmation',async()=>{
  await field.waitFor({timeout:15000});await waitFor(async()=>await confirm.isEnabled(),'initial Canon scan');
  await modal.getByRole('button',{name:/Show more/}).click();assert.equal(await modal.locator('.orla-canon-row').count(),119);
  for(const name of libers){await field.fill('');await field.pressSequentially('Liber '+name,{delay:30});assert.equal(await field.inputValue(),'Liber '+name);await click(modal,'Search');await waitFor(async()=>await confirm.isEnabled(),'Canon search '+name);await modal.getByText('Corpus Canonum/Liber '+name+'.md',{exact:true}).waitFor();}
  const cb=modal.locator('.orla-canon-row').filter({hasText:'Corpus Canonum/Liber Nonus.md'}).locator('input');await cb.uncheck();await cb.check();
  await click(modal,'Clear');assert.equal(await field.inputValue(),'');await waitFor(async()=>await confirm.isEnabled(),'clear search');
  await confirm.click();await modal.waitFor({state:'hidden'});await waitFor(()=>JSON.stringify(readSettings()).includes('Liber Nonus.md'),'confirmed Canon files persisted');
 });
 await check('Canon discovery cancel, status check, model discovery and use buttons',async()=>{
  await click(setting,'Find Canon sources');await click(modal,'Cancel');await click(setting,'Find Canon sources');await click(window.locator('dialog.orla-dialog[open]').last(),'Close');await click(setting,'Check Canon sources');await contents(setting.getByLabel('Canon verification status'),'All designated Canon sources available.');console.log('Document extraction status:',JSON.stringify(await window.evaluate(id=>{const i=window.app.plugins.plugins[id].index;return {workerPath:i.workerPath,documentIssues:i.documentIssues,coverage:i.coverage};},id)));
  await click(setting,'Refresh models');await setting.locator('.orla-actions').filter({hasText:'orla-test-chat'}).getByRole('button',{name:'Use for chat'}).click();
  await click(setting,'Refresh models');await setting.locator('.orla-actions').filter({hasText:'orla-test-embed'}).getByRole('button',{name:'Use for embeddings'}).click();
  const targets=row(setting,'Draft/reference review targets').locator('textarea');await targets.fill('Library/Draft.md');await targets.press('Tab');const toggle=row(setting,'Enable revision review journal').locator('.checkbox-container');await toggle.click();
  await waitFor(()=>readSettings().allowProposals===true,'review journal toggle');
  await click(panel,'Ask');
 });
 await check('Ask model test, role, all prompts, Send, citation, source link, New chat and Enter',async()=>{
  await click(panel,'Test Ollama');await btn(panel,'Connected').waitFor();
  await panel.locator('select').selectOption('archivist');
  const q=panel.getByRole('textbox',{name:'Question for Orla'});
  for(const prompt of ['Find notes related to my current project.','Audit the vault for missing metadata and unresolved links.','Identify duplicate notes and recommend archival actions.','Propose an organization plan for the current folder.']){await click(panel,prompt);assert.equal(await q.inputValue(),prompt);}
  await q.fill('Fictional Canon calendula');await click(panel,'Send');await contents(panel,'DETERMINISTIC TEST RESPONSE');
  await click(panel,'[S1]');await panel.locator('summary').filter({hasText:'Retrieved sources'}).click();await panel.locator('.orla-source button').first().click();
  await click(panel,'New chat');await q.pressSequentially('Fictional Canon',{delay:20});await q.press('Enter');await contents(panel,'DETERMINISTIC TEST RESPONSE');
 });
 await check('Background vault modifications do not steal input focus; new query can proceed',async()=>{
  await click(panel,'New chat');const q=panel.getByRole('textbox',{name:'Question for Orla'});await q.click();await q.pressSequentially('Fictional');
  fs.appendFileSync(path.join(vault,'Library/Catalog.md'),'\nBackground change.\n');await contents(panel,'Vault changed');await q.pressSequentially(' Canon');assert.equal(await q.inputValue(),'Fictional Canon');await click(panel,'Send');await contents(panel,'DETERMINISTIC TEST RESPONSE');
 });
 await check('Stop current operation',async()=>{
  await click(panel,'New chat');await panel.getByRole('textbox',{name:'Question for Orla'}).fill('WAIT_FOR_STOP');await click(panel,'Send');await waitFor(()=>requests.some(r=>r.route==='/api/chat'&&JSON.stringify(r.body).includes('WAIT_FOR_STOP')),'delayed fixture request');await click(panel,'Stop current operation');await btn(panel,'Send').waitFor();await waitFor(async()=>await btn(panel,'Send').isEnabled(),'stopped operation');
 });
 await check('Catalog tab, search, Markdown and Office source links, audit and semantic index',async()=>{
  await click(panel,'Catalog');const q=panel.getByRole('searchbox',{name:'Search vault sources'});await q.fill('calendula');await click(panel,'Search');await panel.locator('.orla-source button').first().click();await q.fill('LX-407');await q.press('Enter');
  const doc=panel.locator('.orla-source button').filter({hasText:'register.docx'}).first();await doc.click();const m=window.locator('.orla-dialog-content, .modal-content').filter({hasText:'Document source'}).last();await click(m,'Open source file');await closeDialog();
  await click(panel,'Run collection audit');await contents(panel,'Latest completed audit');await panel.locator('.orla-report-section summary').filter({hasText:'Metadata gaps'}).click();const auditLink=panel.locator('.orla-report-section button').first();if(await auditLink.isVisible())await auditLink.click();
  await click(panel,'Build semantic index');await waitFor(async()=>await btn(panel,'Build semantic index').isEnabled(),'semantic index');
 });
 await check('Review tab, staged proposal shortcut, cancel, reject, confirm; journal refresh and both links',async()=>{
  await click(panel,'Review');await click(panel,'Ask');await click(panel,'New chat');const q=panel.getByRole('textbox',{name:'Question for Orla'});await q.fill('MAKE_REVISION fictional draft');await click(panel,'Send');await click(panel,'Review 1 proposed change(s)');await click(panel,'Record revision…');let m=window.locator('.orla-dialog-content, .modal-content').filter({hasText:'Record proposed revision?'}).last();await click(m,'Cancel');await click(panel,'Reject');
  await click(panel,'Ask');await click(panel,'New chat');await q.fill('MAKE_REVISION fictional draft');await click(panel,'Send');await click(panel,'Review 1 proposed change(s)');await click(panel,'Record revision…');await click(m,'Record proposal');await contents(panel,'No pending revisions');assert.equal(fs.readFileSync(path.join(vault,'Library/Draft.md'),'utf8'),original);
  await click(panel,'Journal');await click(panel,'Refresh');await panel.locator('button').filter({hasText:'Orla Records/Daily/'}).click();await panel.locator('button').filter({hasText:'Orla Records/Proposals/'}).click();
 });
 await check('Diagnostics tab, software checks, Copy report, Save report, full fixture-backend diagnostic',async()=>{
  await click(panel,'Diagnostics');await click(panel,'Software checks only');const reportEl=panel.getByLabel('Complete diagnostic report');await contents(reportEl,'State: COMPLETED');assert.match(await reportEl.textContent(),/FAIL 0/);await click(panel,'Copy report');await contents(window.locator('body'),'Diagnostic report copied');await click(panel,'Save report in vault');await waitFor(()=>fs.existsSync(path.join(vault,'Orla Records','Diagnostics'))&&fs.readdirSync(path.join(vault,'Orla Records','Diagnostics')).length===1,'explicit report save');await click(panel,'Run full diagnostic');await contents(reportEl,'State: COMPLETED');assert.match(await reportEl.textContent(),/Live checks: Enabled/);
 });
 await check('Settings reset locks access',async()=>{setting=await openSettings();await click(setting,'Reset');await click(panel,'Ask');assert.equal(await btn(panel,'Send').isDisabled(),true);});
 assert.equal(errors.length,0,errors.join('\n'));assert.equal(fs.readFileSync(path.join(vault,'Library/Draft.md'),'utf8'),original);
}
main().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{
 if(window)try{await window.screenshot({path:path.join(evidence,'desktop-final.png')});if(process.exitCode)console.log('Final test window text:',(await window.locator('body').innerText()).slice(0,3500));}catch{}
 json(path.join(evidence,'desktop-results.json'),{status:process.exitCode?'FAIL':'PASS',report,errors,requestCount:requests.length,backend:'deterministic HTTP fixture, not Ollama inference'});
 try{await app?.close();}catch{} if(child?.exitCode===null){child.kill('SIGTERM');await new Promise(r=>setTimeout(r,1000));if(child.exitCode===null)child.kill('SIGKILL');} server.closeAllConnections?.();server.close();fs.rmSync(root,{recursive:true,force:true});
});
