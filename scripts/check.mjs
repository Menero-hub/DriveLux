import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { resolve, dirname, relative, join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { templateManifest } from '../frontend/js/core/template-manifest.js';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const files=directory=>readdirSync(directory,{withFileTypes:true}).flatMap(entry=>entry.isDirectory()?files(join(directory,entry.name)):[join(directory,entry.name)]);
const code=['backend','frontend/js','scripts','tests/backend','tests/fixtures'].flatMap(folder=>files(join(root,folder))).filter(file=>['.js','.mjs'].includes(extname(file)));
const failures=[];
for(const file of code){
 const syntax=spawnSync(process.execPath,['--check',file],{encoding:'utf8'});
 if(syntax.status!==0)failures.push(syntax.stderr||file);
 const content=readFileSync(file,'utf8');
 for(const match of content.matchAll(/\b(?:from\s+|import\s*)['"]([^'"]+)['"]/g)){
  if(match[1].startsWith('.')&&!existsSync(resolve(dirname(file),match[1])))failures.push(`${relative(root,file)}: missing import ${match[1]}`);
 }
}
for(const name of templateManifest){
 const file=join(root,'frontend/html',name+'.html');
 if(!existsSync(file))failures.push('Missing HTML template: '+name);
}
if(new Set(templateManifest).size!==templateManifest.length)failures.push('Duplicated HTML template names');
const stylesheet=join(root,'frontend/css/main.css');
for(const match of readFileSync(stylesheet,'utf8').matchAll(/@import\s+url\(['"]([^'"]+)['"]\)/g)){
 if(!existsSync(resolve(dirname(stylesheet),match[1])))failures.push('Missing CSS file: '+match[1]);
}
if(failures.length){console.error(failures.join('\n'));process.exitCode=1;}else console.log(`PASS: ${code.length} JavaScript files, imports, ${templateManifest.length} HTML templates and CSS references.`);
