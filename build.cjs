// Dependency-free CommonJS bundle: Obsidian and Node built-ins remain external.
const fs = require('node:fs');
const path = require('node:path');
const names = ['core','governance','documents','canon-discovery','ollama','vault','agent','diagnostics','plugin'];
const modules = names.map(name => `${JSON.stringify('./'+name)}: function(module,exports,require){\n${fs.readFileSync(path.join(__dirname,'src',name+'.js'),'utf8')}\n}`).join(',\n');
fs.writeFileSync(path.join(__dirname,'main.js'), `/* Orla — Vault Librarian v1.3.1 */\n'use strict';\nconst __modules={${modules}};\nconst __cache={};\nfunction __load(id){if(!Object.prototype.hasOwnProperty.call(__modules,id))return require(id);if(__cache[id])return __cache[id].exports;const mod={exports:{}};__cache[id]=mod;__modules[id](mod,mod.exports,__load);return mod.exports;}\nmodule.exports=__load('./plugin');\n`);
console.log('Built main.js');
