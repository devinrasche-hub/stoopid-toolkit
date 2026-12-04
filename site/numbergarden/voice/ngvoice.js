/* Number Garden — recorded voice (Dev's voice clone), bundled locally.
   Plays pre-rendered clips for each spoken part; returns false so say() falls back
   to the device voice when any clip for the part is missing or can't play. */
(function(){
'use strict';
const BASE='voice/';
let M=null, loading=null;
const bufs=new Map();      // file -> AudioBuffer | Promise
let ctx=null, current=null; // current BufferSource
const log=[];             // test log: {part, served, reason}
window.__voiceLog=log;

function loadManifest(){
  if(M) return Promise.resolve(M);
  if(!loading) loading=fetch(BASE+'manifest.json').then(r=>r.json()).then(m=>{M=m;return m;}).catch(()=>null);
  return loading;
}
function getCtx(){
  if(!ctx){ const AC=window.AudioContext||window.webkitAudioContext; if(AC) ctx=new AC(); }
  return ctx;
}
function unlock(){
  const c=getCtx();
  if(c && c.state==='suspended') c.resume().catch(()=>{});
  loadManifest().then(()=>{ /* warm a few common clips */ });
}
function stop(){
  if(current){ try{ current.onended=null; current.stop(); }catch(e){} current=null; }
}
function loadBuf(file){
  if(bufs.has(file)) return Promise.resolve(bufs.get(file));
  const c=getCtx();
  const p=fetch(BASE+file).then(r=>{ if(!r.ok) throw new Error('missing'); return r.arrayBuffer(); })
    .then(ab=>new Promise((res,rej)=>{ c.decodeAudioData(ab,res,rej); }))
    .then(b=>{ bufs.set(file,b); return b; })
    .catch(()=>{ bufs.delete(file); return null; });
  bufs.set(file,p);
  return p;
}

/* ---------- phrase -> clip units (mirrors the build-time decomposition) ---------- */
const COLORS=['red','blue','yellow','green','purple'], SHAPES=['circle','square','triangle','star'];
const SENT_RE=/(?<=[.?!])\s+/;
function isPatternPart(p){
  const toks=p.split(',').map(t=>t.trim()).filter(Boolean);
  if(!toks.length) return false;
  let core=0;
  for(let t of toks){
    const t2=t.replace(/[!.?]+$/,'');
    if(t2==='what comes next') continue;
    const w=t2.split(/\s+/);
    if(COLORS.includes(w[0]) && (w.length===1 || (w.length===2 && SHAPES.includes(w[1])))) core++;
    else return false;
  }
  return core>=1 && (toks.length>1 || COLORS.includes(p) || COLORS.some(c=>SHAPES.some(s=>p===c+' '+s)));
}
function patternUnits(p){
  const out=[], pieces=p.split(',');
  for(let i=0;i<pieces.length;i++){
    const t=pieces[i].trim(), last=i===pieces.length-1;
    if(t==='what comes next?') out.push('txt:What comes next?.fin');
    else if(t.endsWith('!')) out.push('pat:'+t.slice(0,-1)+'.excl');
    else out.push('pat:'+t+(last?'.fin':'.list'));
  }
  return out;
}
function resolveSentence(s){
  s=s.replace(/\s+/g,' ').trim();
  if(isPatternPart(s)) return patternUnits(s);
  const m=s.match(/^(Count by|Let's count by) (\d+)s(.*)$/);
  if(m) return ['txt:'+m[1]+'.mid', 'num'+m[2]+'s'+m[3]];
  const bare=s.replace(/[.!?,]+$/,'').toLowerCase();
  if(M.words && bare in M.words){
    const end=s.slice(-1);
    return ['n'+M.words[bare]+(end==='!'?'.excl':'.fin')];
  }
  const k=s.replace(/\d+/g,'#');
  const pat=M.skel[k];
  if(!pat) return null;
  const s2=s.replace(/(\d+):00/g,'$1');
  const nums=(s2.match(/\d+/g)||[]);
  const out=[]; let ni=0;
  for(const x of pat){
    if(x.startsWith('N#')){ if(ni>=nums.length) return null; out.push('n'+parseInt(nums[ni],10)+'.'+x.slice(2)); ni++; }
    else if(x.startsWith('fixed:') && k.includes('#') && /\d/.test(x)) out.push('fixed:'+s);
    else out.push(x);
  }
  return out;
}
function resolvePart(p){
  p=p.replace(/\s+/g,' ').trim();
  const r=resolveSentence(p);
  if(r) return r;
  const ss=p.split(SENT_RE).map(x=>x.trim()).filter(Boolean);
  if(ss.length>1){
    const out=[];
    for(const s of ss){ const rr=resolveSentence(s); if(!rr) return null; out.push(...rr); }
    return out;
  }
  return null;
}

/* ---------- unit -> clip file ---------- */
const POS={only:'a', start:'s', inner:'m', end:'e'};
function pickFile(uid,pos){
  const e=M.units[uid];
  if(!e) return null;
  if(typeof e==='string') return e;
  return e[POS[pos]] || e.a || e.s || e.m || e.e || null;
}
function unitPositions(units){
  // position of each unit within the spoken part
  const n=units.length;
  return units.map((u,i)=> n===1?'only' : i===0?'start' : i===n-1?'end' : 'inner');
}
function sentenceEnds(units){
  // treat a unit whose text ends with .?! as ending a sentence inside the part
  return units.map(u=>{ const t=(M.say[u]||''); return /[.?!]['"]?$/.test(t.trim()); });
}

async function clipSay(part, alive){
  const m=await loadManifest();
  if(!m){ log.push({part,served:false,reason:'no-manifest'}); return false; }
  const c=getCtx();
  if(!c){ log.push({part,served:false,reason:'no-audiocontext'}); return false; }
  const units=resolvePart(part);
  if(!units || !units.length){ log.push({part,served:false,reason:'unmapped'}); return false; }
  const pos=unitPositions(units);
  const files=units.map((u,i)=>pickFile(u,pos[i]));
  if(files.some(f=>!f)){ log.push({part,served:false,reason:'no-clip',units}); return false; }
  const loaded=await Promise.all(files.map(loadBuf));
  if(loaded.some(b=>!b)){ log.push({part,served:false,reason:'load-failed',units}); return false; }
  if(!alive()) return true;
  if(c.state==='suspended'){ try{ await c.resume(); }catch(e){} }
  const ends=sentenceEnds(units);
  for(let i=0;i<loaded.length;i++){
    if(!alive()) return true;
    await playBuf(loaded[i]);
    if(i<loaded.length-1){
      const gap=ends[i] ? (m.gapSentence||0.28) : (m.gapJoin||0.04);
      if(gap>0) await new Promise(r=>setTimeout(r,gap*1000/rate()));
    }
  }
  log.push({part,served:true,units});
  return true;
}
function rate(){ try{ return (typeof state!=='undefined' && state.rate) ? state.rate : 1; }catch(e){ return 1; } }
function playBuf(b){
  if(window.__voiceSkipPlay) return Promise.resolve();
  return new Promise(res=>{
    stop();
    const src=ctx.createBufferSource();
    src.buffer=b; src.playbackRate.value=rate();
    src.connect(ctx.destination);
    src.onended=()=>{ if(current===src) current=null; res(); };
    current=src;
    src.start();
  });
}
window.NGVoice={unlock, stop, clipSay, resolvePart, loadManifest};
window.clipSay=clipSay;
})();
