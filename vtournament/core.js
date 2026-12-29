/* 仮想大会メーカー core logic (no DOM) */
(function(root){
'use strict';
function rng(seed){let a=(seed>>>0)||1;return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
function shuffle(arr,r){const a=arr.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
function need(bo){return Math.ceil((+bo||5)/2);}
const GL='ABCDEFGHIJKLMNOPQRSTUVWXYZ';
function gname(i){return i<26?GL[i]:'G'+(i+1);}

/* ---- single match (individual or one rubber) ----
 res = {m:'pts', games:[[a,b],...]} | {m:'win', w:'a'|'b', ga, gb} | {m:'wo', w:'a'|'b'} */
function evalRes(res,bo){
  const n=need(bo);
  const out={done:false,w:null,ga:0,gb:0,pa:0,pb:0,wo:false,games:[],warn:[]};
  if(!res) return out;
  if(res.m==='wo'){if(res.w!=='a'&&res.w!=='b')return out;out.done=true;out.w=res.w;out.wo=true;
    if(res.w==='a'){out.ga=n;}else{out.gb=n;}return out;}
  if(res.m==='win'){if(res.w!=='a'&&res.w!=='b')return out;out.done=true;out.w=res.w;out.ga=+res.ga||0;out.gb=+res.gb||0;return out;}
  const gs=(res.games||[]).filter(g=>g&&g[0]!==''&&g[1]!==''&&g[0]!=null&&g[1]!=null&&!(isNaN(+g[0])||isNaN(+g[1])));
  for(const g of gs){
    if(out.ga>=n||out.gb>=n){out.warn.push('勝敗決定後のゲームは無視しました');break;}
    const a=+g[0],b=+g[1];
    if(a===b){out.warn.push(`${a}-${b} は同点です`);continue;}
    const hi=Math.max(a,b),lo=Math.min(a,b);
    if(hi<11||(hi===11&&lo>9)||(hi>11&&hi-lo!==2))out.warn.push(`${a}-${b} は卓球のゲームスコアとして不自然です`);
    out.games.push([a,b]);out.pa+=a;out.pb+=b;if(a>b)out.ga++;else out.gb++;
  }
  if(out.ga>=n){out.done=true;out.w='a';}else if(out.gb>=n){out.done=true;out.w='b';}
  return out;
}

/* ---- team tie ----
 res = {wo:'a'|'b'|null (winner by team walkover), rb:[{pa:'',pb:'',r:res}]} */
function evalTie(res,team){
  const out={done:false,w:null,ga:0,gb:0,gma:0,gmb:0,pa:0,pb:0,wo:false,rbs:[]};
  if(!res) return out;
  const n=+team.need||3,bo=team.bestOf||5;
  if(res.wo==='a'||res.wo==='b'){out.done=true;out.wo=true;out.w=res.wo;if(res.wo==='a')out.ga=n;else out.gb=n;return out;}
  (team.rubbers||[]).forEach((rb,i)=>{
    const x=(res.rb||[])[i]||{};const e=evalRes(x.r,bo);
    const decided=out.ga>=n||out.gb>=n;
    out.rbs.push({i,pa:x.pa||'',pb:x.pb||'',e,skip:decided});
    if(decided||!e.done) return;
    if(e.w==='a')out.ga++;else out.gb++;
    out.gma+=e.ga;out.gmb+=e.gb;out.pa+=e.pa;out.pb+=e.pb;
  });
  if(out.ga>=n){out.done=true;out.w='a';}else if(out.gb>=n){out.done=true;out.w='b';}
  return out;
}
/* per-round game count: T.boFrom = {round:N, bestOf:M} -> from the N-th round (1回戦=1) onward use M, earlier rounds use T.bestOf.
   key 'r<ri>m<i>' identifies the KO round; 'third' (3位決定戦) counts as the final round. */
function bestOfFor(T,key){
  const base=+T.bestOf||5;const f=T.boFrom;
  if(!f||!key||T.kind==='T')return base;
  let ri=null;const m=/^r(\d+)m\d+$/.exec(key);
  if(m)ri=+m[1];else if(key==='third')ri=99;else return base;
  return (ri+1)>=(+f.round||1)?(+f.bestOf||base):base;
}
function evalMatch(T,res,key){
  if(T.kind==='T'){const e=evalTie(res,T.team);return Object.assign({},e,{mga:e.ga,mgb:e.gb,ga:e.gma,gb:e.gmb});}
  const e=evalRes(res,bestOfFor(T,key));return Object.assign({},e,{mga:null,mgb:null});
}

/* ---- groups ---- */
function groupSizes(N,G){const s=[];for(let i=0;i<G;i++)s.push(Math.floor(N/G)+(i<N%G?1:0));return s;}
function drawGroups(T,seedNum){
  const r=rng(seedNum);const G=Math.max(1,+T.ngroups||1);const ents=T.ents||[];
  const sizes=groupSizes(ents.length,G);if(T.seedSmall)sizes.reverse();
  const seeded=ents.filter(e=>+e.seed>0).sort((a,b)=>(+a.seed)-(+b.seed));
  const rest=ents.filter(e=>!(+e.seed>0));
  const base=sizes.map(()=>[]);
  seeded.forEach((e,i)=>{const row=Math.floor(i/G),col=i%G;let g=row%2===0?col:G-1-col;
    // if group already full (more seeds than slots), take next free
    let k=0;while(base[g].length>=sizes[g]&&k<G){g=(g+1)%G;k++;}base[g].push(e);});
  const orgOf=e=>(e.org||'').trim();
  let best=null,bestV=1e9;
  for(let t=0;t<400;t++){
    const gs=base.map(x=>x.slice());const order=shuffle(rest,r);let v=0,ok=true;
    for(const e of order){
      let cand=[];for(let g=0;g<G;g++)if(gs[g].length<sizes[g])cand.push(g);
      if(!cand.length){ok=false;break;}
      if(T.avoidOrg&&orgOf(e)){const c2=cand.filter(g=>!gs[g].some(x=>orgOf(x)===orgOf(e)));if(c2.length)cand=c2;else v++;}
      const minLen=Math.min(...cand.map(g=>gs[g].length/sizes[g]));
      const c3=cand.filter(g=>gs[g].length/sizes[g]===minLen);
      gs[c3[Math.floor(r()*c3.length)]].push(e);
    }
    if(!ok)continue;
    if(v<bestV){bestV=v;best=gs;}
    if(v===0||!T.avoidOrg)break;
  }
  return {groups:best.map(g=>g.map(e=>e.id)),clash:T.avoidOrg?bestV:0};
}
function orgClashes(T,groups){let c=0;const m=entMap(T);for(const g of groups){const seen={};for(const id of g){const o=((m[id]||{}).org||'').trim();if(!o)continue;if(seen[o])c++;seen[o]=1;}}return c;}
function rrSchedule(ids){ // circle method
  const a=ids.slice();if(a.length%2)a.push(null);const n=a.length,out=[];
  for(let r=0;r<n-1;r++){for(let i=0;i<n/2;i++){const x=a[i],y=a[n-1-i];if(x!=null&&y!=null)out.push({rd:r+1,a:r%2&&i===0?y:x,b:r%2&&i===0?x:y});}
    a.splice(1,0,a.pop());}
  return out;
}
function entMap(T){const m={};(T.ents||[]).forEach(e=>m[e.id]=e);return m;}
function groupMatches(T,gi){
  const ids=(T.groups||[])[gi]||[];
  return rrSchedule(ids).map(p=>{const key=`g${gi}:${p.a}:${p.b}`;const res=(T.gm||{})[key];return {key,gi,rd:p.rd,a:p.a,b:p.b,res,e:evalMatch(T,res)};});
}
function statsOf(T,ids,ms){
  const S={};ids.forEach(id=>S[id]={id,pl:0,w:0,l:0,pts:0,ma:0,mb:0,ga:0,gb:0,pa:0,pb:0});
  for(const m of ms){if(!m.e.done||!S[m.a]||!S[m.b])continue;
    const A=S[m.a],B=S[m.b],e=m.e;A.pl++;B.pl++;
    if(e.w==='a'){A.w++;B.l++;A.pts+=2;B.pts+=e.wo?0:1;}else{B.w++;A.l++;B.pts+=2;A.pts+=e.wo?0:1;}
    if(T.kind==='T'){A.ma+=e.mga;A.mb+=e.mgb;B.ma+=e.mgb;B.mb+=e.mga;}
    A.ga+=e.ga;A.gb+=e.gb;B.ga+=e.gb;B.gb+=e.ga;A.pa+=e.pa;A.pb+=e.pb;B.pa+=e.pb;B.pb+=e.pa;}
  return S;
}
function ratio(a,b){return a+b===0?0.5:a/(a+b);}
function rankIds(T,ids,ms,em,depth){
  if(ids.length<=1)return ids.slice();
  const S=statsOf(T,ids,ms);
  const crit=[s=>s.pts];if(T.kind==='T')crit.push(s=>ratio(s.ma,s.mb));crit.push(s=>ratio(s.ga,s.gb),s=>ratio(s.pa,s.pb));
  for(const c of crit){
    const vals=[...new Set(ids.map(id=>c(S[id])))].sort((x,y)=>y-x);
    if(vals.length>1){let out=[];for(const v of vals){const sub=ids.filter(id=>Math.abs(c(S[id])-v)<1e-12);out=out.concat(sub.length>1&&(depth||0)<8?rankIds(T,sub,ms,em,(depth||0)+1):sub);}return out;}
  }
  return ids.slice().sort((x,y)=>{const sx=+em[x].seed||999,sy=+em[y].seed||999;return sx-sy||(T.ents.indexOf(em[x])-T.ents.indexOf(em[y]));});
}
function standings(T,gi){
  const ids=(T.groups||[])[gi]||[];const ms=groupMatches(T,gi);const em=entMap(T);
  const order=rankIds(T,ids,ms,em,0);const S=statsOf(T,ids,ms);
  const done=ms.length>0&&ms.every(m=>m.e.done);
  // tie flags: same pts overall
  const rows=order.map((id,i)=>Object.assign({rank:i+1,ent:em[id]},S[id]));
  rows.forEach(r=>{r.tied=rows.filter(x=>x.pts===r.pts).length>1;});
  return {rows,done,ms,played:ms.filter(m=>m.e.done).length,total:ms.length};
}

/* ---- knockout ---- */
function pow2(n){let s=1;while(s<n)s*=2;return s;}
function seedOrder(S){let a=[1];while(a.length<S){const n=a.length*2;a=a.flatMap(s=>[s,n+1-s]);}return a;}
function meetRound(p,q){const x=p^q;return x?Math.floor(Math.log2(x))+1:0;}
// place items (objects with key 'grp' or 'org') into free positions minimising early meetings with same-key items
function optimisePlacement(S,fixed,items,keyFns,r,iters){
  // fixed: array len S of item|null|'BYE'|undefined(free)
  const free=[];for(let i=0;i<S;i++)if(fixed[i]===undefined)free.push(i);
  const R=Math.log2(S);
  let pos=shuffle(free,r).slice(0,items.length);
  function cost(pos){
    const all=[];for(let i=0;i<S;i++)if(fixed[i]&&fixed[i]!=='BYE')all.push([i,fixed[i]]);
    items.forEach((it,k)=>all.push([pos[k],it]));let c=0;
    for(let i=0;i<all.length;i++)for(let j=i+1;j<all.length;j++){
      keyFns.forEach(([f,wt])=>{const ka=f(all[i][1]),kb=f(all[j][1]);if(ka!=null&&ka!==''&&ka===kb){const mr=meetRound(all[i][0],all[j][0]);c+=wt*Math.pow(4,R-mr);}});}
    return c;}
  let cur=cost(pos);
  const spare=free.filter(p=>!pos.includes(p));
  for(let t=0;t<(iters||1500)&&cur>0;t++){
    const k=Math.floor(r()*items.length);let np=pos.slice();
    if(spare.length&&r()<0.3){const s=Math.floor(r()*spare.length);const old=np[k];np[k]=spare[s];spare[s]=old;const c=cost(np);if(c<=cur){pos=np;cur=c;}else{spare[s]=np[k];} continue;}
    const k2=Math.floor(r()*items.length);if(k===k2)continue;[np[k],np[k2]]=[np[k2],np[k]];const c=cost(np);if(c<=cur){pos=np;cur=c;}
  }
  const out=fixed.slice();items.forEach((it,k)=>out[pos[k]]=it);return out;
}
// returns slots: array of {id?, label, grp, place} | null (bye)
function koSlotsFromGroups(T){
  const G=(T.groups||[]).length,adv=Math.max(1,+T.adv||1);
  const st=[];for(let g=0;g<G;g++)st.push(standings(T,g));
  const quals=[];
  for(let p=1;p<=adv;p++)for(let g=0;g<G;g++){if(((T.groups[g]||[]).length)<p)continue;
    const s=st[g];const row=s.rows[p-1];quals.push({id:s.done&&row?row.id:null,label:`${gname(g)}組${p}位`,grp:g,place:p});}
  const q=quals.length;if(!q)return {slots:[],S:0};
  const S=Math.max(2,pow2(q));const so=seedOrder(S);const fixed=new Array(S);
  const firsts=quals.filter(x=>x.place===1),others=quals.filter(x=>x.place>1);
  so.forEach((seed,pos)=>{if(seed<=firsts.length)fixed[pos]=firsts[seed-1];else if(seed>q)fixed[pos]='BYE';});
  const placed=optimisePlacement(S,fixed,others,[[x=>x.grp,1]],rng(20261204),2500);
  return {slots:placed.map(x=>x==='BYE'?null:x),S};
}
function drawKO(T,seedNum){ // KO-only format: returns array of entrant ids / null(bye)
  const r=rng(seedNum);const ents=T.ents||[];const q=ents.length;const S=Math.max(2,pow2(q));const so=seedOrder(S);
  const seeded=ents.filter(e=>+e.seed>0).sort((a,b)=>(+a.seed)-(+b.seed));const rest=ents.filter(e=>!(+e.seed>0));
  const fixed=new Array(S);
  // seeds 3-4, 5-8 ... are drawn among their band, like real draws
  const pos=[];so.forEach((s,p)=>pos[s]=p);
  let k=0;const bands=[];let lo=1;while(lo<=seeded.length){const hi=lo<=2?lo:lo*2-2;bands.push([lo,Math.min(hi,S)]);lo=hi+1;}
  for(const [a,b] of bands){const grpSeeds=seeded.slice(a-1,b);const slots=shuffle(Array.from({length:b-a+1},(_,i)=>pos[a+i]),r);grpSeeds.forEach((e,i)=>{fixed[slots[i]]=e;});}
  so.forEach((s,p)=>{if(s>q)fixed[p]='BYE';});
  const placed=T.avoidOrg?optimisePlacement(S,fixed,rest,[[x=>(x.org||'').trim(),1]],r,3000):(function(){const out=fixed.slice();const free=[];for(let i=0;i<S;i++)if(out[i]===undefined)free.push(i);shuffle(rest,r).forEach((e,i)=>out[free[i]]=e);return out;})();
  return placed.map(x=>x==='BYE'||x==null?null:x.id);
}
function roundName(S,ri,T){const n=Math.log2(S);const left=n-ri;if(T&&T.wc2026){if(left===5)return'ラウンド32';if(left===4)return'ラウンド16';}if(left===1)return'決勝';if(left===2)return'準決勝';if(left===3)return'準々決勝';return (ri+1)+'回戦';}
/* ---- World Cup 2026 format: 12 groups, top 2 + best 8 third-placed teams -> round of 32 ----
 T.wc2026 = {combos: {'BDEFIJKL': ['3E','3J','3B','3D','3I','3F','3L','3K'], ...},  // FIFA Annex C, columns 1A,1B,1D,1E,1G,1I,1K,1L
             r32: [[side, side], ...16 matches in bracket order]}
 side: {p:1|2, g:'A'} or {t:'E'} (= the third-placed team that plays the winner of group E) */
function wcThirdRanking(T){
  const G=(T.groups||[]).length;const em=entMap(T);const rows=[];let allDone=G>0;
  for(let g=0;g<G;g++){
    const st=standings(T,g);if(!st.done)allDone=false;
    const r=st.rows[2];if(!r)continue;
    rows.push({g,grp:gname(g),id:r.id,ent:em[r.id],pts:r.pts,w:r.w,l:r.l,ma:r.ma,mb:r.mb,ga:r.ga,gb:r.gb,pa:r.pa,pb:r.pb,played:st.played});
  }
  const key=x=>[x.pts,ratio(x.ma,x.mb),ratio(x.ga,x.gb),ratio(x.pa,x.pb)];
  const cmp=(a,b)=>{const ka=key(a),kb=key(b);for(let i=0;i<ka.length;i++){if(Math.abs(ka[i]-kb[i])>1e-12)return kb[i]-ka[i];}return 0;};
  rows.sort((a,b)=>cmp(a,b)||a.g-b.g);
  let tieCut=false;
  if(rows.length>8&&cmp(rows[7],rows[8])===0)tieCut=true;
  rows.forEach((x,i)=>{x.rank=i+1;x.tied=rows.some((y,j)=>j!==i&&cmp(x,y)===0);});
  const resolved=allDone&&!tieCut&&rows.length>=8;
  const qualified=resolved?rows.slice(0,8).map(x=>x.grp).sort().join(''):null;
  return {rows,allDone,tieCut,resolved,qualified};
}
function wcSlotsFromGroups(T){
  const W=T.wc2026;const G=(T.groups||[]).length;
  const st=[];for(let g=0;g<G;g++)st.push(standings(T,g));
  const gi=c=>GL.indexOf(c);
  const place=(p,c)=>{const g=gi(c);const s=st[g];const row=s&&s.rows[p-1];return {id:s&&s.done&&row?row.id:null,label:c+'組'+p+'位',grp:g,place:p};};
  const third=wcThirdRanking(T);
  const combo=third.qualified&&W.combos?W.combos[third.qualified]:null;
  const col={A:0,B:1,D:2,E:3,G:4,I:5,K:6,L:7};
  const thirdSide=c=>{
    const base='3位枠（'+c+'組1位の相手）';
    if(!combo)return {id:null,label:base,thirdFor:c};
    const tg=combo[col[c]].slice(1);
    const s=st[gi(tg)];const row=s&&s.rows[2];
    return {id:row?row.id:null,label:tg+'組3位',slotLabel:base,thirdFor:c,grp:gi(tg),place:3};
  };
  const side=x=>x.t?thirdSide(x.t):place(x.p,x.g);
  const slots=[];(W.r32||[]).forEach(mch=>{slots.push(side(mch[0]));slots.push(side(mch[1]));});
  const lookup=[];
  for(let g=0;g<G;g++)for(let p=1;p<=(T.groups[g]||[]).length;p++)lookup.push(place(p,gname(g)));
  slots.forEach(s=>{if(s.slotLabel)lookup.push({id:s.id,label:s.slotLabel});});
  return {slots,S:slots.length,lookup,third};
}
function koSlots(T){
  if(T.fmt==='ko'){const s=(T.koSlots||[]).map(id=>id?{id,label:''}:null);return {slots:s,S:s.length};}
  if(T.fmt==='gl'){
    const auto=T.wc2026?wcSlotsFromGroups(T):koSlotsFromGroups(T);
    if(T.koManual&&T.koManual.length===auto.S){return {slots:T.koManual.map(x=>{if(x==null)return null;const pool=auto.lookup||auto.slots;const a=pool.find(s=>s&&s.label===x);return a||{id:x.startsWith('e')?x:null,label:x};}),S:auto.S,manual:true};}
    return auto;
  }
  return {slots:[],S:0};
}
function koRounds(T){
  const {slots,S,manual}=koSlots(T);if(!S)return {rounds:[],S:0};
  const kr=T.kr||{};const R=Math.log2(S);const rounds=[];
  let cur=slots.map(s=>s?(s.id?{id:s.id,label:s.label}:{id:null,label:s.label,tbd:true}):{bye:true});
  for(let ri=0;ri<R;ri++){
    const ms=[],next=[];
    for(let i=0;i<cur.length/2;i++){
      const A=cur[2*i],B=cur[2*i+1];const key=`r${ri}m${i}`;let m={key,ri,i,A,B,res:null,e:null,w:null};
      if(A.bye&&B.bye){next.push({bye:true});}
      else if(A.bye&&!B.bye){m.auto=true;next.push(B);}
      else if(B.bye&&!A.bye){m.auto=true;next.push(A);}
      else if(A.id&&B.id){const st=kr[key];if(st&&st.a===A.id&&st.b===B.id){m.res=st.res;m.e=evalMatch(T,st.res,key);if(m.e.done){m.w=m.e.w;}}
        next.push(m.w?(m.w==='a'?{id:A.id}:{id:B.id}):{id:null,tbd:true,label:`${roundName(S,ri,T)}勝者`});}
      else next.push({id:null,tbd:true,label:`${roundName(S,ri,T)}勝者`});
      ms.push(m);
    }
    rounds.push({name:roundName(S,ri,T),ms});cur=next;
  }
  let third=null;
  if(T.third&&R>=2){const sf=rounds[R-2].ms;const L=sf.map(m=>m.w?(m.w==='a'?m.B:m.A):{id:null,tbd:true,label:'準決勝敗者'});
    const A=L[0],B=L[1];third={key:'third',A,B,res:null,e:null,w:null};
    if(A&&B&&A.id&&B.id){const st=kr.third;if(st&&st.a===A.id&&st.b===B.id){third.res=st.res;third.e=evalMatch(T,st.res,'third');if(third.e.done)third.w=third.e.w;}}}
  const fin=rounds[R-1].ms[0];
  const champ=fin&&fin.w?(fin.w==='a'?fin.A.id:fin.B.id):(cur[0]&&cur[0].id&&!fin.A.tbd&&!fin.B.tbd&&(fin.A.bye||fin.B.bye)?cur[0].id:null);
  return {rounds,S,third,champ,manual};
}
/* ---- display helpers: winner on the left ---- */
function scoreText(T,e){
  if(!e||!e.done)return '';
  if(e.wo)return '0-3（棄権）';
  if(T.kind==='T'){return e.w==='a'?`${e.mga}-${e.mgb}`:`${e.mgb}-${e.mga}`;}
  return e.w==='a'?`${e.ga}-${e.gb}`:`${e.gb}-${e.ga}`;
}
function gamesText(e){if(!e||!e.done||e.wo||!e.games||!e.games.length)return '';return e.games.map(g=>e.w==='a'?`${g[0]}-${g[1]}`:`${g[1]}-${g[0]}`).join(', ');}


/* preset: assign seeds with a fixed host seed (remaining numbers packed by rank) */
function hostSeeds(teams, hostName, hostSeed){
  const sorted=teams.slice().sort((a,b)=>a.rank-b.rank);
  const out=sorted.map(t=>Object.assign({},t,{seed:t.rank,host:false}));
  const host=out.find(t=>t.name===hostName);
  if(!host||!hostSeed)return out;
  host.seed=+hostSeed;host.host=true;
  const others=out.filter(t=>t.name!==hostName);
  const remaining=[];const maxS=Math.max(+hostSeed,...out.map(t=>+t.rank||0),out.length);
  for(let i=1;i<=maxS;i++)if(i!==+hostSeed)remaining.push(i);
  others.forEach((t,i)=>{t.seed=remaining[i];});
  return out;
}
function pickPreset(teams,n,opts){
  const o=opts||{};n=Math.max(1,+n||teams.length);
  const asSeed=o.asSeed!==false;
  if(asSeed&&o.hostName&&o.hostSeed&&n>=+o.hostSeed){
    return hostSeeds(teams,o.hostName,o.hostSeed).filter(t=>t.seed<=n).sort((a,b)=>a.seed-b.seed);
  }
  return teams.slice().sort((a,b)=>a.rank-b.rank).filter(t=>t.rank<=n).map(t=>Object.assign({},t,{seed:asSeed?t.rank:null,host:false}));
}

function autoWinPts(l){l=+l;if(!isFinite(l)||l<0)return null;return l<=9?11:l+2;}
const api={rng,shuffle,need,bestOfFor,gname,evalRes,evalTie,evalMatch,groupSizes,drawGroups,orgClashes,rrSchedule,entMap,groupMatches,statsOf,standings,pow2,seedOrder,meetRound,koSlotsFromGroups,wcSlotsFromGroups,wcThirdRanking,drawKO,koSlots,koRounds,roundName,scoreText,gamesText,hostSeeds,pickPreset,autoWinPts};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.VT=api;
})(this);
