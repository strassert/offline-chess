/* Belastungstest fuer das Stammtisch-Turnier: acht Geraete fragen gleichzeitig im
   100-ms-Takt ab und spielen ein ganzes Turnier durch, vier Partien parallel.

     node deploy/turnier-test.js https://gg2.members.cablelink.at/api/turnier.php [PIN]

   ACHTUNG: setzt das Turnier auf dem Server zurueck. Ist eine Turnierleiter-PIN gesetzt,
   muss sie als zweites Argument mitkommen. Braucht Node 18 oder neuer. */
const fs=require('fs'),path=require('path');
const html=fs.readFileSync(path.join(__dirname,'..','turnier.html'),'utf8');
const logic=/<script>([\s\S]*?)<\/script>/.exec(html)[1];
const L=new Function(logic+';return {c4,foxMoves,foxResult,bsRandom,tourney,blankMeta,copy,botC4,botBS,botFox,botPK,isQuiz,PF,pfLeer}')();
const U=process.argv[2],PIN=process.argv[3]||'';
if(!U){console.error('Aufruf: node deploy/turnier-test.js <Adresse von api/turnier.php> [PIN]');process.exit(1)}
const lat=[];let calls=0,conf=0,errs={},fails=0;
async function call(a,b){const t=Date.now();calls++;b.pin=PIN;try{const r=await fetch(U+'?a='+a,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)});const j=await r.json();lat.push(Date.now()-t);if(j.err){if(j.err==='conflict')conf++;else errs[j.err]=(errs[j.err]||0)+1}return j}catch(e){fails++;return null}}
const norm=r=>{if(r&&r.meta&&Array.isArray(r.meta.manual))r.meta.manual={};if(r&&Array.isArray(r.games))r.games={};return r};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const meta=L.blankMeta();meta.rev=1;meta.groups=[[0,1,2,3],[4,5,6,7]];meta.cfg.g=['gw','bs','hs','gd','sm','ga'];
  const first=await call('reset',{tok:'t0',meta,seats:true});
  if(!first||first.err){console.error('Zuruecksetzen abgelehnt:',first?first.err:'keine Antwort',first&&first.err==='admin'?'- PIN als zweites Argument angeben':'');process.exit(1)}
  for(let i=0;i<8;i++)await call('claim',{tok:'t'+i,seat:i});
  let done=false,final=null;const t0=Date.now();
  // jedes Geraet: fragt staendig ab und zieht, wenn es dran ist - alle acht gleichzeitig
  const device=async me=>{
    const tok='t'+me;let v=0,S=null,quiz=null,offen='',getan='',uhr=-1e9; // uhr = Vorsprung der Serveruhr
    while(!done){
      const r=norm(await call('get',{tok,v,q:offen,qs:quiz?quiz.st:''}));
      if(r&&r.quiz){quiz=r.quiz;uhr=Math.max(uhr,quiz.z-Date.now()/1000)}
      if(r&&!r.same&&typeof r.v==='number'){S=r;v=r.v}
      if(S&&S.meta){
        const T=L.tourney(S.meta,S.games);
        if(T.done===24){final=T.final;done=true;break}
        const m=T.order.map(id=>T.M[id]).find(x=>x.w===null&&x.p.includes(me));
        if(m&&m.p[0]!==null&&m.p[1]!==null){
          const side=m.p.indexOf(me);let res=null;
          if(m.type==='c4'){const d=m.doc||{t:'c4',p:m.p.slice(),s:0,m:[],rev:0},c=L.c4(d);
            if(c.n>=42){if(side===0)res=await call('game',{tok,id:m.id,game:{t:'c4',p:d.p,s:1-d.s,m:[],rev:d.rev+1}})}
            else if((d.s+c.n)%2===side)res=await call('game',{tok,id:m.id,game:{t:'c4',p:d.p,s:d.s,m:d.m.concat(L.botC4(d)),rev:d.rev+1}})}
          else if(m.type==='fox'){const d=m.doc||{t:'fox',p:m.p.slice(),legs:[{m:[]}],rev:0},R=L.foxResult(d),st=R.legs[R.cur];
            const turn=st.turn==='F'?R.cur:1-R.cur;
            if(turn===side){const mv=L.botFox(st);const legs=d.legs.map(l=>({m:l.m.slice()}));while(legs.length<=R.cur)legs.push({m:[]});legs[R.cur].m.push([mv[0],mv[1]]);res=await call('game',{tok,id:m.id,game:{t:'fox',p:d.p,legs,rev:d.rev+1}})}}
          else if(m.type==='pf'){const d=m.doc||L.pfLeer(m.p,m.id),R=L.PF.play(d);
            if(R.turn===side)res=await call('game',{tok,id:m.id,game:{t:'pf',p:d.p,s:d.s,m:d.m.concat(L.PF.bot(d)),rev:d.rev+1}})}
          /* Quizduell: die Antworten kennt nur der Server, also wird geraten */
          else if(L.isQuiz(m.type)){const d=m.doc,z=quiz&&quiz.id===m.id?quiz:null,Q={tok,id:m.id,q:m.id,r:d?d.r:0};offen=m.id;
            if(!d||d.ph==='wait'){if(!d||!d.got[side])res=await call('qready',{tok,id:m.id,t:m.type,p:m.p,q:m.id})}
            else if(z&&z.ph===d.ph&&z.r===d.r&&!d.got[side]&&getan!==m.id+d.r+d.ph&&(d.ph!=='play'||Date.now()/1000+uhr>d.ab+.1)){
              getan=m.id+d.r+d.ph;
              if(d.ph==='show')res=await call('qnext',Q);
              else if(d.ph==='lie')res=await call('qlie',Object.assign(Q,{x:'Antwort von '+me}));
              else if(d.ph==='pick'){const o=z.opt.map((x,i)=>i).filter(i=>!z.opt[i].mein);res=await call('qpick',Object.assign(Q,{k:o[Math.floor(Math.random()*o.length)]}))}
              else if(z.k)res=await call('qpick',Object.assign(Q,{k:Math.random()<.5?0:1}));
              else if(z.bild)res=await call('qpick',Object.assign(Q,{la:Math.random()*120-50,lo:Math.random()*340-170}));
              else res=await call('qpass',Q);
              if(res&&res.quiz)quiz=res.quiz;
            }}
          else if(m.type==='pk'){const d=m.doc;if(!d||!d.got[side]){const c=L.botPK(d,side);res=await call('pkpick',{tok,id:m.id,p:m.p,n:d?d.k.length:0,z:c.z,pow:c.pow})}}
          else{const d=m.doc;
            if(!d||!d.ready[side])res=await call('bsplace',{tok,id:m.id,p:m.p,ships:L.bsRandom()});
            else if(d.ready[0]&&d.ready[1]&&d.win===null&&d.turn===side)res=await call('bsshoot',{tok,id:m.id,cell:L.botBS(d,side)})}
          res=norm(res);if(res&&typeof res.v==='number'){S=res;v=res.v;continue}
        }
      }
      await sleep(100);
      if(Date.now()-t0>280000){done=true;console.log('TIMEOUT');break}
    }
  };
  await Promise.all([0,1,2,3,4,5,6,7].map(device));
  lat.sort((a,b)=>a-b);const q=p=>lat[Math.floor(lat.length*p)];
  console.log('final',final&&final.join(','),'| distinct',final&&new Set(final).size,'| seconds',((Date.now()-t0)/1000).toFixed(0),'| calls',calls,'| conflicts',conf,'| other errs',JSON.stringify(errs),'| failed requests',fails,'| latency ms median',q(.5),'p95',q(.95),'max',lat[lat.length-1]);
  const st=norm(await call('get',{tok:'t0',v:0}));const T=L.tourney(st.meta,st.games);
  console.log('server state after: done',T.done,'games',Object.keys(st.games).length,'version',st.v);
})();
