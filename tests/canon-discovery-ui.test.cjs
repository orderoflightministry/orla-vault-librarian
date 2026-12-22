'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),Module=require('node:module');
const {fixture}=require('./fixture.cjs');
test('actual bundled discovery modal preselects candidates, preserves unchecked commentary, saves only on confirmation, and enables Ask',async()=>{
 const f=fixture({scope:'',canonPaths:''});f.make('Library/Liber Primus.md','The Canon.');f.make('Library/Liber Secundus.md','The second Canon.');f.make('000 Wiki/Liber I commentary.md','Commentary.');
 let currentModal,saved=[],viewCtor,ready=[];
 class Element{
  constructor(tag='div',text=''){this.tag=tag;this.textContent=text;this.children=[];this.events={};this.checked=false;this.disabled=false;this.value='';}
  createEl(tag,opts={}){const x=new Element(tag,opts.text);this.children.push(x);return x;}
  addClass(){} setAttribute(){} focus(){this.focused=true;} empty(){this.children=[];} addEventListener(k,f){this.events[k]=f;} appendChild(x){this.children.push(x);}
  async click(){if(!this.disabled)await this.events.click?.();}
 }
 const all=(e)=>[e,...e.children.flatMap(all)];
 const until=async(pred)=>{for(let i=0;i<500&&!pred();i++)await new Promise(r=>setTimeout(r,10));assert.ok(pred(),'expected asynchronous scan to finish');};
 class Modal{constructor(app){this.app=app;this.contentEl=new Element();}open(){currentModal=this;this.onOpen();}close(){this.onClose();}}
 class Plugin{constructor(){this.app=f.app;this.manifest={id:'orla-vault-librarian'};}async loadData(){return f.config;}async saveData(c){saved.push({...c});}registerView(_,ctor){viewCtor=ctor;}addRibbonIcon(){}addCommand(){}addSettingTab(){}registerEvent(){}}
 class ItemView{constructor(leaf){this.leaf=leaf;this.containerEl=new Element();}}
 class Notice{constructor(text){ready.push(text);}}
 f.app.vault.on=x=>x;f.app.workspace.on=x=>x;f.app.workspace.getActiveFile=()=>null;f.app.workspace.getLeavesOfType=()=>[];
 const stub={Plugin,ItemView,PluginSettingTab:class{},Modal,Setting:class{},Notice,setIcon(){}},original=Module._load;let Orla;
 try{Module._load=function(id,...args){return id==='obsidian'?stub:original.call(this,id,...args);};Orla=require('../main.js');}finally{Module._load=original;}
 const p=new Orla();await p.onload();
 const v=viewCtor({});v.render();let elements=all(v.containerEl);
 assert.equal(elements.find(x=>x.textContent==='Send').disabled,true);
 await elements.find(x=>x.textContent==='Locate Corpus Canonum').click();
 assert.ok(currentModal);await until(()=>!currentModal.scanning);assert.equal(p.config.canonPaths,'');assert.equal(saved.length,0);
 const rows=all(currentModal.contentEl).filter(x=>x.tag==='label');
 assert.equal(rows.find(r=>all(r).some(x=>x.textContent==='Library/Liber Primus.md')).children[0].checked,true);
 assert.equal(rows.find(r=>all(r).some(x=>x.textContent==='000 Wiki/Liber I commentary.md')).children[0].checked,false);
 const search=all(currentModal.contentEl).find(x=>x.tag==='input'&&x.type==='text');assert.ok(search.focused);
 let scans=0;const originalGet=f.vault.getFiles;f.vault.getFiles=()=>{scans++;return originalGet();};
 for(const c of 'LIBER SECUNDUS'){search.value+=c;search.events.input();}
 assert.equal(scans,0,'keystrokes must not block on filesystem scans');assert.equal(search.value,'LIBER SECUNDUS');assert.equal(all(currentModal.contentEl).find(x=>x===search),search);
 let prevented=false,stopped=false;search.events.keydown({key:'v',ctrlKey:true,stopPropagation(){stopped=true;},preventDefault(){prevented=true;}});assert.equal(stopped,true);assert.equal(prevented,false);
 await until(()=>!currentModal.scanning);
 assert.equal(scans,1);assert.equal(all(currentModal.contentEl).filter(x=>x.tag==='label').length,1);assert.ok(all(currentModal.contentEl).some(x=>x.textContent==='Library/Liber Secundus.md'));
 assert.equal(currentModal.selected.size,2,'filtering must preserve both selected Canon sources');
 search.value='LIBER PRIMUS';search.events.input();search.value='LIBER SECUNDUS';search.events.input();search.events.keydown({key:'Enter',isComposing:false,stopPropagation(){},preventDefault(){}});
 await until(()=>!currentModal.scanning);assert.equal(all(currentModal.contentEl).filter(x=>x.tag==='label').length,1);assert.ok(all(currentModal.contentEl).some(x=>x.textContent==='Library/Liber Secundus.md'));
 await all(currentModal.contentEl).find(x=>x.textContent==='Confirm selected Canon sources').click();
 assert.equal(saved.length,1);assert.equal(p.config.canonPaths,'Library/Liber Primus.md\nLibrary/Liber Secundus.md');assert.equal(f.calls.length,0);
 v.render();elements=all(v.containerEl);assert.equal(elements.find(x=>x.textContent==='Send').disabled,false);
});
