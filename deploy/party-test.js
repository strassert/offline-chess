// Belastungstest fuer die Stammtisch-Gaudi: node deploy/party-test.js https://…/api/party.php [Runden]
// Legt eigene Runden zu je acht Geraeten an und spielt alle vier Spiele durch. Laufende Runden stoert er nicht.
const U=process.argv[2]||'http://127.0.0.1:8099/api/party.php',RUNDEN=+(process.argv[3]||3);
const st={n:0,err:{},t:[]};const w=ms=>new Promise(r=>setTimeout(r,ms));
async function ruf(d){const t=performance.now();const r=await fetch(U,{method:'POST',body:JSON.stringify(d)});const x=await r.text();st.n++;st.t.push(performance.now()-t);let j;try{j=JSON.parse(x)}catch(e){st.err['kein JSON: '+x.slice(0,80)]=1;return{ok:false}}if(!j.ok)st.err[j.fehler]=(st.err[j.fehler]||0)+1;return j}
async function runde(nr){const L=[];let j=await ruf({a:'neu',name:'A'+nr});const code=j.S.code;L.push({tok:j.tok,S:j.S});
 for(let i=1;i<8;i++){j=await ruf({a:'rein',code,name:'S'+i});L.push({tok:j.tok,S:j.S})}
 let aus=false;const C=L[0];const nimm=(l,j)=>{if(j.S&&j.S.v>=l.S.v)l.S=j.S};
 const gesehen=new Set();let versl=0;
 L.forEach(async(l,i)=>{while(!aus){const j=await ruf({a:'stand',code,tok:l.tok,v:l.S.v});nimm(l,j);await w(250);
   const g=l.S.g;if(!g)continue;const k=[l.S.nr,g.r,g.ph].join();const tu=async(a,d)=>nimm(l,await ruf({a,code,tok:l.tok,nr:l.S.nr,r:g.r,ph:g.ph,...d}));
   if(l.k===k)continue;
   if(g.ph==='rate'){if(g.ab-Date.now()/1000>0)continue;l.k=k;await tu(i%3?'passe':'tipp',{x:'Messi'});if(i%3===0)await tu('passe')}
   if(g.ph==='wahl'){if(g.t==='duell'&&g.ab-Date.now()/1000>0)continue;l.k=k;const o=g.t==='duell'?[0,1]:g.opt.map((x,n)=>x.mein?-1:n).filter(n=>n>=0);await tu('tipp',{x:o[(i+g.r)%o.length]})}
   if(g.ph==='luege'){l.k=k;await tu('text',{x:'Lüge '+i})}
   if(g.ph==='spiel'){l.k=k;if(g.r%2)await tu('male',{b:[...Array(40)].map((_,s)=>[s%16,7,s*20,300,...[...Array(120)].map((_,q)=>q%7-3)])});else{if(g.auf&&g.auf.b){const b=await ruf({a:'bild',code,tok:l.tok,id:g.auf.b});if(b.b)gesehen.add(g.auf.b)}await tu('text',{x:'Satz von '+i})}}
   if(g.ph==='loesung'&&i===0){l.k=k;await tu('weiter')}
   if(g.ph==='album'&&i===0)await tu('weiter',{hi:g.hi,bi:g.bi})}});
 for(const was of['duell','karriere','schmaeh','post']){nimm(C,await ruf({a:'start',was,code,tok:C.tok}));const t=Date.now();while(!(C.S.g&&C.S.g.t===was&&C.S.g.ph==='ende')){await w(200);if(Date.now()-t>150000){console.log('HAENGT',was,JSON.stringify(C.S.g).slice(0,400));break}}
  const su=C.S.sp.map(p=>p.abend);console.log('Runde',nr,was,'fertig nach',((Date.now()-t)/1000).toFixed(0)+' s, Abendpunkte',su.join(' '));if(was==='post'){const h=C.S.g.heft;console.log('  Hefte',h.length,'mal',h.map(x=>x.length).join(','),'leer:',h.flat().filter(x=>x.haus||x.b===null).length,'Bilder geladen',gesehen.size)}nimm(C,await ruf({a:'lobby',code,tok:C.tok}))}
 aus=true}
(async()=>{await Promise.all([...Array(RUNDEN)].map((_,i)=>runde(i+1)));st.t.sort((a,b)=>a-b);console.log('Aufrufe',st.n,'Median',st.t[st.n>>1].toFixed(1),'ms, 99 %',st.t[st.n*.99|0].toFixed(1),'ms; Fehler',st.err)})();
