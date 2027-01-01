// Groups the text-only buttons without a width by the element that places them. Classes given through a spread are not read. Copy into apps/frontend, run from the repo root.
import {parse} from 'svelte/compiler'; import fs from 'fs'; import {execSync} from 'child_process';
const files=execSync("grep -rlE '<Button' apps/frontend/src --include='*.svelte'").toString().trim().split('\n');const g={};
for(const f of files){const src=fs.readFileSync(f,'utf8');const at=(n,k)=>{const a=n.attributes?.find(a=>a.name===k);return a?(a.value===true?'true':src.slice(a.start,a.end).replace(/^[\w-]+=/,'')):''};
(function walk(n,ps){if(!n||typeof n!=='object')return;if(Array.isArray(n))return n.forEach(x=>walk(x,ps));
if(n.type==='Component'&&/^Button(WithConfirmation)?$/.test(n.name)){const v=at(n,'variant'),c=at(n,'class');
if(!at(n,'icon')&&/^("normal"|"secondary"|)$/.test(v)&&!/w-(auto|full|fit)/.test(c)){const p=ps.at(-1);const pc=p?(p.name+' '+at(p,'class')):'(root)';
const kind=!p||/^[A-Z]/.test(p.name)?'component/root':/items-center/.test(pc)&&/flex-col/.test(pc)?'centred column':/\bflex\b/.test(pc)&&!/flex-col/.test(pc)?'row':/flex-col/.test(pc)?'STRETCHED column':/\bgrid\b/.test(pc)?'GRID':'BLOCK';
(g[kind]??=[]).push(f.replace('apps/frontend/src/','').replace(/\(protected\)\/\[entityType=servedEntityType\]\/\[entityId=uuid\]/,'…')+':'+src.slice(0,n.start).split('\n').length+'  <'+pc.replace(/\s+/g,' ').slice(0,75)+'> '+(ps.at(-1)?.name&&/^[A-Z]/.test(ps.at(-1).name)?'snippet '+(ps.snip??''):''))}}
const el=/^(RegularElement|Component|SvelteElement)$/.test(n.type);let q=ps;if(el)q=[...ps,n];else if(n.type==='SnippetBlock'){q=[...ps,{name:'Snippet:'+n.expression.name+' in '+(ps.at(-1)?.name??'root'),attributes:[]}]}
for(const k in n)if(k!=='parent')walk(n[k],q)})(parse(src,{modern:true}).fragment,[])}
for(const k in g){console.log('##',k,g[k].length);g[k].forEach(x=>console.log('  ',x))}
