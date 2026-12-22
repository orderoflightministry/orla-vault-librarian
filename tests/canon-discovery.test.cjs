'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {fixture}=require('./fixture.cjs');
const {classifyCanon,discoverCanon,validateCanonSelection}=require('../src/canon-discovery');
test('Corpus and numbered Liber filenames and folders are discovered without assuming a literal location',()=>{
 for(const p of ['Library/Corpus Canonum.pdf','003 Entities/TOL/Corpus_Canonum/Liber I.md','003 Entities/LIBER IX — Lexicon.docx','008 Court/Liber X/Canons.md','Corpus Canonum/Liber 9.md','Library/Liber Ⅲ.md'])assert.equal(classifyCanon(p)?.recommended,true,p);
 for(const p of ['000 Wiki/100 Constitutional Norms.md','Library/Operations.md','Library/Liber 11.md','Library/Liberty.md'])assert.equal(classifyCanon(p),null,p);
 for(const p of ['000 Wiki/Corpus Canonum commentary.md','Corpus Canonum/Template.docx','Liber II/Draft 1.md','Library/Liber I (copy).md'])assert.equal(classifyCanon(p)?.recommended,false,p);
});
test('discovery yields plausible and caution candidates without reading bytes or modifying configuration',()=>{
 const f=fixture({scope:'',canonPaths:''});f.make('003 Entities/Corpus Canonum/Liber I.md','primary');f.make('003 Entities/Corpus Canonum/Liber II.docx','dummy');f.make('000 Wiki/Liber I commentary.md','not primary');f.make('Library/Unrelated.md','nothing');
 f.vault.readBinary=async()=>{throw Error('discovery must not read');};f.vault.cachedRead=async()=>{throw Error('must not read cache');};
 const list=discoverCanon(f.app,f.index.governance);assert.equal(list.length,3);assert.equal(list.filter(x=>x.recommended).length,2);assert.ok(list.find(x=>x.path.startsWith('000 Wiki')&&!x.recommended));assert.equal(f.config.canonPaths,'');assert.equal(f.index.governance.canon.size,0);assert.equal(f.calls.length,0);
});
test('confirmation preserves exact supported paths and refuses zero, duplicate, stale or draft-target selections',()=>{
 const f=fixture({scope:'',canonPaths:''});const a=f.make('Corpus Canonum/Liber I.md','test');const b=f.make('Corpus Canonum/Liber II.pdf','test');const g=f.index.governance;
 assert.equal(validateCanonSelection(f.app,g,[a.path,b.path]),a.path+'\n'+b.path);assert.equal(f.config.canonPaths,'');
 assert.throws(()=>validateCanonSelection(f.app,g,[]),/at least one/);assert.throws(()=>validateCanonSelection(f.app,g,[a.path,a.path]),/Duplicate/);assert.throws(()=>validateCanonSelection(f.app,g,['Corpus Canonum/Missing.md']),/no longer available/);assert.throws(()=>validateCanonSelection(f.app,g,['Library/Plan.md']),/draft\/reference/);
 fs.unlinkSync(path.join(f.root,b.path));assert.throws(()=>validateCanonSelection(f.app,g,[b.path]),/no longer available/);
});
test('search can locate an otherwise unnamed source and does not preselect it',()=>{
 const f=fixture({scope:'',canonPaths:''});f.make('003 Entities/Enacted instrument 2026.md','primary');f.make('003 Entities/Enacted instrument 2026.png','image');const list=discoverCanon(f.app,f.index.governance,'enacted 2026');assert.equal(list.length,1);assert.equal(list[0].path,'003 Entities/Enacted instrument 2026.md');assert.equal(list[0].recommended,false);
});
test('existing human designations appear even if the file name does not match Corpus or Liber',()=>{
 const f=fixture();f.make('Library/Liber I.md','test');const list=discoverCanon(f.app,f.index.governance);
 assert.equal(list[0].path,'Library/Act.md');assert.equal(list[0].designated,true);assert.equal(list[1].designated,false);assert.equal(f.config.canonPaths,'Library/Act.md');
});
test('locked profile and officer scope/exclusions prevent discovery outside the allowed boundary',()=>{
 const locked=fixture({governanceProfile:'locked',governanceConfirmed:false,scope:'',canonPaths:''});assert.throws(()=>discoverCanon(locked.app,locked.index.governance),/locked/);
 const f=fixture({governanceProfile:'officer',scope:'Library',canonPaths:'',excluded:'Library/Restricted, Private, .obsidian'});f.make('Library/Liber I.md','redacted');f.make('Library/Restricted/Liber II.md','blocked');f.make('Private/Corpus Canonum.md','blocked');f.make('Other/Liber III.md','blocked');f.make('Library/.hidden/Corpus Canonum.md','blocked');f.make('Orla Records/Corpus Canonum.md','blocked');
 assert.deepEqual(discoverCanon(f.app,f.index.governance).map(x=>x.path),['Library/Liber I.md']);assert.deepEqual(discoverCanon(f.app,f.index.governance,'Corpus'),[]);assert.throws(()=>validateCanonSelection(f.app,f.index.governance,['Private/Corpus Canonum.md']),/no longer available/);
});
test('linked filesystem candidates cannot be discovered, searched or designated',()=>{
 const f=fixture({scope:'Library',canonPaths:''});const outside=path.join(fs.mkdtempSync(path.join(os.tmpdir(),'orla-external-')),'outside.md');fs.writeFileSync(outside,'not allowed');
 const a=f.make('Library/Corpus Canonum.md','placeholder'),b=f.make('Library/Liber II.md','placeholder');
 fs.unlinkSync(path.join(f.root,a.path));fs.symlinkSync(outside,path.join(f.root,a.path));fs.unlinkSync(path.join(f.root,b.path));fs.linkSync(outside,path.join(f.root,b.path));
 assert.deepEqual(discoverCanon(f.app,f.index.governance),[]);assert.deepEqual(discoverCanon(f.app,f.index.governance,'Liber'),[]);assert.throws(()=>validateCanonSelection(f.app,f.index.governance,[a.path]),/no longer available/);assert.throws(()=>validateCanonSelection(f.app,f.index.governance,[b.path]),/no longer available/);
});
