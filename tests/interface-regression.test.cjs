'use strict';
// UI contract tests with an Obsidian API/DOM test double. Not desktop acceptance tests.
const test=require('node:test'),assert=require('node:assert/strict'),Module=require('node:module'),fs=require('node:fs'),path=require('node:path');
const {fixture}=require('./fixture.cjs');
const descendants=e=>[e,...e.children.flatMap(descendants)];
class Element{
 constructor(tag='div',text=''){this.tag=tag;this.textContent=text||'';this.children=[];this.events={};this.attributes={};this.value='';this.disabled=false;this.checked=false;this.open=false;}
 createEl(tag,opts={}){const x=new Element(tag,opts.text);this.children.push(x);return x;}
 addClass(){} setAttribute(k,v){this.attributes[k]=v;} focus(){this.focused=true;} empty(){this.children=[];} addEventListener(k,f){(this.events[k]??=[]).push(f);} appendChild(x){this.children.push(x);}
 async fire(event,e={}){for(const fn of this.events[event]||[])await fn(e);}
 async click(){assert.equal(this.disabled,false,'unexpected disabled control '+this.textContent);await this.fire('click',{});}
 async enter(value){this.value=value;await this.fire('input');}
}
const textOf=e=>[e.textContent,...e.children.map(textOf)].join('');
const find=(root,tag,text)=>{const x=descendants(root).find(e=>e.tag===tag&&textOf(e)===text);assert.ok(x,'Missing '+tag+' '+text);return x;};
const byAttr=(root,key,value)=>{const x=descendants(root).find(e=>e.attributes[key]===value);assert.ok(x,'Missing '+key+'='+value);return x;};
const contains=(root,t)=>descendants(root).some(e=>e.textContent.includes(t));
const click=(root,t)=>find(root,'button',t).click();
async function setup(t,config={}){
 const f=fixture(config),notices=[],events={},opened=[],writes=[],modals=[],commands=[],leaves=[],settingsOpened=[];let viewCtor,settingsTab;
 t.after(()=>fs.rmSync(f.root,{recursive:true,force:true}));
 class Modal{constructor(app){this.app=app;this.contentEl=new Element();}open(){modals.push(this);this.onOpen();}close(){this.onClose?.();}}
 class Plugin{constructor(){this.app=f.app;this.manifest={id:'orla-vault-librarian',version:'1.3.1',dir:path.resolve(__dirname,'..')};}async loadData(){return f.config;}async saveData(c){writes.push(c);}registerView(_,ctor){viewCtor=ctor;}addRibbonIcon(_,__,cb){this.ribbon=cb;}addCommand(c){commands.push(c);}addSettingTab(tab){settingsTab=tab;}registerEvent(){}}
 class ItemView{constructor(leaf){this.leaf=leaf;this.containerEl=new Element();this.containerEl.createEl('div');this.contentEl=this.containerEl.createEl('div');}}
 class Notice{constructor(text){notices.push(text);}}
 class PluginSettingTab{constructor(app,plugin){this.app=app;this.plugin=plugin;this.containerEl=new Element();}}
 class Setting{
  constructor(root){this.row=root.createEl('div');}
  setName(n){this.row.createEl('label',{text:n});return this;}setDesc(d){this.row.createEl('p',{text:d});return this;}
  addButton(fn){const b=this.row.createEl('button');const c={setButtonText(v){b.textContent=v;return c;},onClick(cb){b.addEventListener('click',cb);return c;}};fn(c);return this;}
  input(fn,tag){const input=this.row.createEl(tag);const c={inputEl:input,setValue(v){input.value=v;return c;},getValue(){return input.value;},addOption(v,label){const opt=input.createEl('option',{text:label});opt.value=v;return c;},onChange(cb){input.addEventListener('change',()=>cb(input.value));return c;}};fn(c);return this;}
  addText(fn){return this.input(fn,'input');}addTextArea(fn){return this.input(fn,'textarea');}addDropdown(fn){return this.input(fn,'select');}addToggle(fn){return this.input(fn,'input');}
 }
 f.app.vault.on=(event,cb)=>{events[event]=cb;return event;};f.app.workspace.on=()=>{};f.app.workspace.getActiveFile=()=>null;f.app.workspace.getLeavesOfType=()=>leaves;f.app.workspace.getLeaf=()=>({openFile:async file=>opened.push(file.path)});
 f.app.setting={open:()=>settingsOpened.push('open'),openTabById:id=>settingsOpened.push(id)};
 const orig=Module._load;let Orla;
 try{Module._load=function(id,...args){return id==='obsidian'?{Plugin,ItemView,PluginSettingTab,Modal,Setting,Notice,setIcon(){}}:orig.call(this,id,...args);};delete require.cache[require.resolve('../main.js')];Orla=require('../main.js');}finally{Module._load=orig;}
 const previousDocument=global.document;global.document={createTextNode:value=>new Element('#text',value)};t.after(()=>{global.document=previousDocument;});
 const p=new Orla();await p.onload();const v=viewCtor({});leaves.push({view:v});await v.onOpen();
 p.ollama.models=async()=>['test-model'];p.ollama.verify=async()=>{};p.ollama.embed=async input=>input.map(()=>[1,0,0]);
 return {f,p,v,root:v.contentEl,notices,events,opened,writes,modals,commands,settingsTab,settingsOpened};
}
test('background vault writes cannot replace tabs or composer; rename out of scope revokes stale output',async t=>{
 const {f,p,v,root,events}=await setup(t);
 const question=byAttr(root,'aria-label','Question for Orla'),ask=find(root,'button','Ask'),send=find(root,'button','Send');
 await question.enter('What is the Canon?');question.focus();
 const r=p.index.revision;events.modify({path:'.obsidian/plugins/orla-vault-librarian/data.json'});events.modify({path:'Private/Secret.md'});
 assert.equal(p.index.revision,r);assert.equal(find(root,'button','Ask'),ask);assert.equal(byAttr(root,'aria-label','Question for Orla'),question);
 events.modify(f.files.get('Library/Plan.md'));assert.equal(p.index.revision,r+1);assert.equal(question.value,'What is the Canon?');assert.equal(find(root,'button','Send'),send);assert.equal(byAttr(root,'aria-label','Question for Orla'),question);
 v.messages=[{role:'assistant',content:'Stale source text'}];v.render();
 const liveSend=find(root,'button','Send'),liveQuestion=byAttr(root,'aria-label','Question for Orla');
 events.rename({path:'Private/Moved.md'},'Library/Plan.md');assert.equal(p.index.revision,r+2);assert.equal(contains(root,'Stale source text'),false);assert.equal(find(root,'button','Send'),liveSend);assert.equal(byAttr(root,'aria-label','Question for Orla'),liveQuestion);
 await click(root,'Catalog');const search=byAttr(root,'aria-label','Search vault sources');await search.enter('calendula');events.modify(f.files.get('Library/Act.md'));assert.equal(byAttr(root,'aria-label','Search vault sources'),search);assert.equal(search.value,'calendula');
 await click(root,'Search');assert.ok(contains(root,'Library/Plan.md'));const resultSearch=byAttr(root,'aria-label','Search vault sources');events.modify(f.files.get('Library/Plan.md'));assert.equal(contains(root,'Library/Plan.md'),false);assert.equal(byAttr(root,'aria-label','Search vault sources'),resultSearch);
});
test('Ask controls, suggestions, model test, citation, role, new chat, stop and error feedback',async t=>{
 const {p,v,root,notices,opened,modals}=await setup(t);let calls=[];
 p.agent.run=async options=>{calls.push(options);return {answer:'Fictional answer [S1]',sources:[{id:'S1',path:'Library/Act.md',start:1,end:2,text:'The charter'}],proposed:[]};};
 await byAttr(root,'aria-label','Settings').click();assert.ok(descendants(root).some(e=>e.textContent==='Orla · Local AI settings'));await click(root,'Ask');
 await click(root,'Test Ollama');assert.ok(contains(root,'Connected'));
 for(const prompt of ['Find notes related to my current project.','Audit the vault for missing metadata and unresolved links.','Identify duplicate notes and recommend archival actions.','Propose an organization plan for the current folder.']){await click(root,prompt);assert.equal(byAttr(root,'aria-label','Question for Orla').value,prompt);}
 const role=descendants(root).find(e=>e.tag==='select');role.value='archivist';await role.fire('change');
 await click(root,'Send');assert.equal(calls.length,1);assert.equal(calls[0].mode,'archivist');assert.ok(contains(root,'Fictional answer'));
 await click(root,'[S1]');assert.equal(opened.at(-1),'Library/Act.md');
 const link=descendants(root).find(e=>e.tag==='button'&&e.textContent.startsWith('S1 ·'));await link.click();assert.equal(opened.at(-1),'Library/Act.md');
 await click(root,'New chat');assert.equal(v.messages.length,0);
 const input=byAttr(root,'aria-label','Question for Orla');await input.enter('Keyboard question');let stopped=false,prevented=false;await input.fire('keydown',{key:'Enter',stopPropagation(){stopped=true;},preventDefault(){prevented=true;}});await new Promise(r=>setImmediate(r));assert.ok(stopped&&prevented);assert.equal(calls.length,2);
 await click(root,'New chat');p.agent.run=async()=>{throw Error('Fictional backend error');};await byAttr(root,'aria-label','Question for Orla').enter('error');await click(root,'Send');assert.ok(notices.includes('Fictional backend error'));assert.equal(v.busy,false);
 await click(root,'New chat');p.agent.run=({signal})=>new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(Error('Stopped by test'))));await byAttr(root,'aria-label','Question for Orla').enter('stop');const pending=click(root,'Send');await new Promise(r=>setImmediate(r));await click(root,'Stop current operation');await pending;assert.equal(v.busy,false);assert.ok(notices.includes('Stopped by test'));
});
test('Catalog, review, cancel, reject, record, journal links preserve original bytes',async t=>{
 const {f,p,v,root,modals,opened}=await setup(t);const original=fs.readFileSync(path.join(f.root,'Library/Plan.md'));
 await click(root,'Catalog');await byAttr(root,'aria-label','Search vault sources').enter('calendula');await click(root,'Search');const result=descendants(root).find(e=>e.tag==='button'&&e.textContent.startsWith('Library/Plan.md ·'));assert.ok(result);await result.click();assert.equal(opened.at(-1),'Library/Plan.md');
 await click(root,'Run collection audit');assert.ok(v.report);await click(root,'Build semantic index');assert.ok(v.report);assert.ok(p.index.vectors.size);
 await p.changes.propose({operation:'append_text',path:'Library/Plan.md',content:'Fictional revision'});v.render();await click(root,'Review (1)');await click(root,'Record revision…');await click(modals.at(-1).contentEl,'Cancel');assert.equal(p.changes.pending.size,1);
 await click(root,'Reject');assert.equal(p.changes.pending.size,0);
 await p.changes.propose({operation:'append_text',path:'Library/Plan.md',content:'Fictional revision'});v.render();await click(root,'Record revision…');await click(modals.at(-1).contentEl,'Record proposal');assert.equal(p.changes.pending.size,0);assert.deepEqual(fs.readFileSync(path.join(f.root,'Library/Plan.md')),original);
 await click(root,'Journal');await click(root,'Refresh');const links=descendants(root).filter(e=>e.tag==='button'&&e.textContent.startsWith('Orla Records/'));assert.equal(links.length,2);for(const link of links)await link.click();assert.ok(opened.some(x=>x.startsWith('Orla Records/Daily/')));assert.ok(opened.some(x=>x.startsWith('Orla Records/Proposals/')));
});
test('Diagnostics controls create a report, copy or save explicitly, and distinguish live results',async t=>{
 const {p,v,root,f}=await setup(t);await click(root,'Diagnostics');await click(root,'Software checks only');assert.equal(v.diagnostic.state,'COMPLETED');assert.equal(v.diagnostic.live,false);
 const navigatorDescriptor=Object.getOwnPropertyDescriptor(global,'navigator');let copied='';Object.defineProperty(global,'navigator',{configurable:true,value:{clipboard:{writeText:async text=>copied=text}}});t.after(()=>navigatorDescriptor?Object.defineProperty(global,'navigator',navigatorDescriptor):delete global.navigator);
 await click(root,'Copy report');assert.ok(/diagnostic/i.test(copied));assert.equal(f.calls.length,0);await click(root,'Save report in vault');assert.ok(f.calls.some(c=>c[0]==='create'&&c[1].startsWith('Orla Records/Diagnostics/')));
 // A mock model refusal is still an observed diagnostic, not a verdict from a live model.
 p.ollama.chat=async()=>{throw Error('Simulated model not available');};await click(root,'Run full diagnostic');assert.equal(v.diagnostic.live,true);assert.equal(v.diagnostic.state,'COMPLETED');
});
test('settings and Canon controls exercise confirm, search, reset and model selection',async t=>{
 const {f,p,v,root,modals,settingsTab,notices,writes}=await setup(t,{governanceProfile:'locked',governanceConfirmed:false,scope:'',canonPaths:''});
 const names=['Primus','Secundus','Tertius','Quartus','Quintus','Sextus','Septimus','Octavus','Nonus'];for(const name of names)f.make('Corpus Canonum/Liber '+name+'.md','Fictional Canon '+name+'.');
 for(let i=0;i<110;i++)f.make('Corpus Canonum/Liber Primus Reference '+i+'.md','Fictional reference.');
 assert.equal(find(root,'button','Send').disabled,true);await click(root,'Set up governance');assert.ok(descendants(root).some(e=>e.textContent==='Orla · Local AI settings'));await click(root,'Ask');
 const settingsRoot=settingsTab.containerEl;settingsTab.display();
 await click(settingsRoot,'Confirm this vault');assert.ok(notices.includes('Select the appropriate installation profile first.'));
 let profile=descendants(settingsRoot).find(x=>x.tag==='select');profile.value='owner';await profile.fire('change');
 await click(settingsRoot,'Confirm this vault');await click(modals.at(-1).contentEl,'Confirm');
 const modal=modals.at(-1);const wait=async()=>{for(let i=0;i<500&&modal.scanning;i++)await new Promise(r=>setTimeout(r,10));assert.equal(modal.scanning,false);};
 await wait();assert.ok(modal.selected.has('Corpus Canonum/Liber Primus.md'));assert.ok(modal.selected.has('Corpus Canonum/Liber Nonus.md'));assert.equal(modal.selected.size,9);
 const more=descendants(modal.contentEl).find(x=>x.tag==='button'&&x.textContent.startsWith('Show more'));await more.click();assert.equal(descendants(modal.contentEl).filter(x=>x.tag==='label').length,119);
 const input=byAttr(modal.contentEl,'aria-label','Search permitted Canon files');for(const name of names){await input.enter('');for(const ch of 'Liber '+name)await input.enter(input.value+ch);await click(modal.contentEl,'Search');await wait();assert.ok(contains(modal.contentEl,'Corpus Canonum/Liber '+name+'.md'));}assert.equal(descendants(modal.contentEl).filter(x=>x.tag==='label').length,1);
 const check=descendants(modal.contentEl).find(e=>e.tag==='input'&&e.type==='checkbox');check.checked=false;await check.fire('change');assert.equal(modal.selected.size,8);check.checked=true;await check.fire('change');await click(modal.contentEl,'Clear');await wait();assert.equal(input.value,'');
 await click(modal.contentEl,'Confirm selected Canon sources');assert.ok(p.config.canonPaths.includes('Liber Nonus.md'));assert.equal(find(root,'button','Send').disabled,false);
 await click(settingsRoot,'Find Canon sources');await click(modals.at(-1).contentEl,'Cancel');assert.ok(p.config.canonPaths.includes('Liber Nonus.md'));
 await click(settingsRoot,'Check Canon sources');assert.ok(notices.includes('All designated Canon sources available.'));
 p.ollama.models=async()=>['model-one'];await click(settingsRoot,'Refresh models');await click(settingsRoot,'Use for chat');assert.equal(p.config.model,'model-one');
 p.ollama.models=async()=>['embed-one'];await click(settingsRoot,'Refresh models');await click(settingsRoot,'Use for embeddings');assert.equal(p.config.embeddingModel,'embed-one');
 await click(settingsRoot,'Reset');assert.equal(p.config.governanceProfile,'locked');assert.equal(find(root,'button','Send').disabled,true);assert.ok(writes.length>=6);
});
