// Lists every use of Button and ButtonWithConfirmation by variant, icon and position. Run from the repo root.
import {parse} from 'svelte/compiler'; import fs from 'fs'; import {execSync} from 'child_process';
const files=execSync("grep -rlE '<(Button|ButtonWithConfirmation|LogoutButton)' apps/frontend/src instance tests/downstream-fixture --include='*.svelte' || true").toString().trim().split('\n');
const rows=[];
for(const f of files){const src=fs.readFileSync(f,'utf8');let ast;try{ast=parse(src,{modern:true})}catch(e){console.error(f,e.message);continue}
 (function walk(n){if(!n||typeof n!=='object')return;if(Array.isArray(n))return n.forEach(walk);
 if(n.type==='Component'&&/^Button(WithConfirmation)?$/.test(n.name)){const a={};for(const x of n.attributes){if(x.type==='Attribute'){a[x.name]=x.value===true?true:src.slice(x.start,x.end).replace(/^[\w-]+=/,'').replace(/\s+/g,' ')}else if(x.type==='SpreadAttribute')a['...']=src.slice(x.start,x.end)}
 rows.push({f:f.replace('apps/frontend/src/',''),l:src.slice(0,n.start).split('\n').length,c:n.name,a})}
 for(const k in n)if(k!=='parent')walk(n[k])})(ast.fragment)}
const g={};for(const r of rows){const k=[r.c,r.a.variant??'(normal)',r.a.icon?'icon':'no-icon',r.a.iconPos??'(right)'].join(' | ');(g[k]??=[]).push(r)}
for(const k of Object.keys(g).sort())console.log(g[k].length,k);
console.log('--- with icon, not icon-only');for(const r of rows)if(r.a.icon&&!/^"?(icon|floating-icon)"?$/.test(r.a.variant??''))console.log(r.f+':'+r.l,r.c,r.a.variant??'normal',r.a.icon,r.a.iconPos??'-',r.a.class??'');
