// The real results page on `yarn dev`: V=a the list as it is, V=b its pages derived, V=c one list. The variants are swapped into the served module in this browser only. DB names the database container.
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const DB=process.env.DB||'supabase_db_openvaa-local-s1';
const sql=q=>execFileSync('docker',['exec',DB,'psql','-U','postgres','-qtAc',q]).toString().trim();
const P='00000000-0000-0000-0000-000000000001', BASE='http://localhost:5173', S=__dirname+'/shots';
const election=sql(`select id from elections where project_id='${P}' limit 1`);
const cons=sql(`select constituency_id from nominations where candidate_id is not null and project_id='${P}' group by 1 order by count(*) desc limit 1`);
const ord=sql(`select q.id from questions q join question_categories c on c.id=q.category_id where q.type='singleChoiceOrdinal' and c.category_type='opinion' and q.project_id='${P}' order by c.sort_order,q.sort_order`).split('\n');
(async()=>{
 const b=await chromium.launch(); const ctx=await b.newContext({viewport:{width:1440,height:900}}); const p=await ctx.newPage();
 await p.addInitScript(()=>{window.A=[];window.G=[];const g=Element.prototype.getBoundingClientRect;Element.prototype.getBoundingClientRect=function(){const r=g.call(this);if(window.LOG&&String(this.className).includes('contain-intrinsic')){const st=new Error().stack.split('\n').slice(2,5).map(x=>x.trim().replace(/\(?http.*\/([^/?]+)[^:]*:/,'$1:')).join(' < ');window.G.push([Math.round(performance.now()),this.querySelector('[data-testid=entity-card-title]')?.textContent.trim().slice(0,14),Math.round(r.top),this.isConnected,st])}return r};const o=Element.prototype.animate;Element.prototype.animate=function(k,opt){const r=o.call(this,k,opt);window.A.push({t:Math.round(performance.now()),tag:this.tagName,cls:String(this.className).slice(0,30),n:Array.isArray(k)?k.length:'obj',k0:JSON.stringify(Array.isArray(k)?k[0]:k).slice(0,120),d:opt?.duration??opt});r.addEventListener('cancel',()=>window.A.push({cancel:Math.round(performance.now())}));return r}});
 p.on('pageerror',e=>console.log('ERR',e.message.slice(0,300)));p.on('console',m=>m.type()==='error'&&console.log('ERR c',m.text().slice(0,300)));
 await p.route(/EntityList\.svelte(\?|$)/,async r=>{const res=await r.fetch();let j=await res.text();const V=process.env.V||'a';const must=(a,b)=>{if(!j.includes(a))throw new Error('patch miss '+a);j=j.replace(a,()=>b)};
  must("const newPages = [];","window.RUN=(window.RUN??0)+1;(window.RL??=[]).push(Math.round(performance.now()));const newPages = [];");
  if(V!=='a'){
   must("let pages = $.tag($.state($.proxy([])), 'pages');",`let pages = $.derived(()=>{window.DRV=(window.DRV??0)+1;const c=$$props.cards,o=[];let s=0;while(s<c.length){let e=s+itemsPerPage();if(c.length-e<=Math.ceil(itemsPerPage()*itemsTolerance()))e=c.length;o.push(c.slice(s,e));s=e}return o});`);
   must("$.set(pages, newPages, true);","");
  }
  if(V==='c'){ /* one flat keyed list */ must("let pages = $.derived","let pagesUnused = $.derived"); must("let currentPage =","let pages = $.derived(()=>[$$props.cards.slice(0,(($.get(currentPage)+1)*itemsPerPage()))]);let currentPage ="); }
  await r.fulfill({response:res,body:j});});
 await p.goto(BASE+'/about',{waitUntil:'networkidle'});
 console.log('storage',await p.evaluate(()=>[Object.entries(localStorage).map(([k,v])=>k+'='+v.slice(0,90)),Object.keys(sessionStorage)]));
 const ver=await p.evaluate(()=>{const k=Object.keys(localStorage).find(k=>/Version|version/.test(localStorage[k]));return k?JSON.parse(localStorage[k]).version:1});
 await p.evaluate(([d,v])=>{localStorage['VoterContext-answerStore']=JSON.stringify({version:v,data:d})},[Object.fromEntries(ord.slice(0,9).map((id,i)=>[id,{value:String([4,2,5,1,4,3,2,5,1][i])}])),ver]);
 await p.goto(`${BASE}/results/${election}/candidates?electionId=${election}&constituencyId=${cons}`,{waitUntil:'networkidle'});
 await p.getByTestId('entity-card').first().waitFor({timeout:15000}); await p.waitForTimeout(1500);

 await p.getByTestId('voter-banner-edit-answers').click(); await p.waitForTimeout(1500);
 await p.getByTestId('voter-results-list').evaluate(e=>window.scrollBy(0,e.getBoundingClientRect().top-120)); await p.waitForTimeout(600);
 await p.screenshot({path:S+'/r1.png'});
 const radios=p.locator('[data-testid="answer-editor"] input[type=radio]');
 console.log('radios',await radios.count());
 for(const n of (process.env.PICK||'0,4,1').split(',').map(Number)){
  await p.evaluate(()=>{
   const L=document.querySelector('[data-testid=voter-results-list]');
   const cards=()=>[...L.querySelectorAll('[class*=contain-intrinsic]')];
   const nm=e=>e.querySelector('[data-testid=entity-card-title]')?.textContent.trim().slice(0,16);
   window.T=[];window.G=[];window.RUN=0;window.DRV=0;window.RL=[];window.LOG=1;setTimeout(()=>window.LOG=0,900);window.orig??=new WeakMap();const start=cards();const before=new Map(start.map((e,i)=>[e,[i,e.getBoundingClientRect().top]]));
   const t0=performance.now();
   (function f(){const c=cards();const vis=c.filter(e=>{const r=e.getBoundingClientRect();return r.bottom>0&&r.top<innerHeight});
    T.push({t:Math.round(performance.now()-t0),n:c.length,kept:c.filter(e=>before.has(e)).length,anim:c.filter(e=>e.getAnimations().length).length,sy:Math.round(scrollY),
     order:c.slice(0,6).map(nm).join('|'),vis:vis.map(e=>nm(e)+'@'+Math.round(e.getBoundingClientRect().top)+(before.get(e)?'<'+Math.round(before.get(e)[1]):'NEW')).slice(0,9)});
    if(performance.now()-t0<1800)requestAnimationFrame(f)})();});
  await radios.nth(n).evaluate(e=>e.click()); 
  for(const k of [120,200,300]){await p.waitForTimeout(k);}
  await p.waitForTimeout(1500);
  const T=await p.evaluate(()=>T);const G=(await p.evaluate(()=>G)).filter(x=>/measure|apply|fix/.test(x[4]));console.log('G',G.length,'effect runs',await p.evaluate(()=>[RUN,DRV,RL]));for(const x of [...G.filter(x=>/Maarit/.test(x[1])),...G.slice(0,3),...G.slice(-3)])console.log(JSON.stringify(x));console.log('animate calls',JSON.stringify(await p.evaluate(()=>{const a=[A.length,A.slice(0,8)];A=[];return a})),'reduced',await p.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches));let last='';let c=0;console.log('== pick',n,'frames',T.length);
  for(const f of T){const k=JSON.stringify([f.n,f.kept,f.anim,f.sy,f.vis]);if(k!==last&&c++<14)console.log(JSON.stringify(f));last=k}
 }
 await b.close();
})().catch(e=>{console.error(e.message);process.exit(1)});
