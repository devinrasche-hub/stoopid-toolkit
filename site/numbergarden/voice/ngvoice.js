/* Number Garden — recorded voice (Dev's voice clone), v3.
   Every line is one whole recording. Clips are packed into small bundle files
   (voice/b/*.bin, plain MP3 frames back to back) and fetched only when a line needs them.
   Colour-pattern lists are the one thing built from pieces, with a short pause per item.
   clipSay() returns false so say() falls back to the device voice if a line has no clip. */
(function(){
'use strict';
const BASE='voice/';
let M=null, loading=null;
const bundles=new Map();   // bundle index -> Promise<ArrayBuffer|null>
const bufs=new Map();      // key -> Promise<AudioBuffer|null>
let ctx=null, current=null;
const log=[];
window.__voiceLog=log;

function loadManifest(){
  if(M) return Promise.resolve(M);
  if(!loading) loading=fetch(BASE+'manifest.json').then(r=>r.json()).then(m=>{M=m;return m;}).catch(()=>{loading=null;return null;});
  return loading;
}
function getCtx(){
  if(!ctx){ const AC=window.AudioContext||window.webkitAudioContext; if(AC) ctx=new AC(); }
  return ctx;
}
function unlock(){
  const c=getCtx();
  if(c && c.state==='suspended') c.resume().catch(()=>{});
  loadManifest();
}
function stop(){
  if(current){ try{ current.onended=null; current.stop(); }catch(e){} const r=current._res; current=null; if(r) r(); }
}
function getBundle(i){
  if(!bundles.has(i)){
    const p=fetch(BASE+M.bundles[i]).then(r=>{ if(!r.ok) throw new Error('missing'); return r.arrayBuffer(); })
      .catch(()=>{ bundles.delete(i); return null; });
    bundles.set(i,p);
  }
  return bundles.get(i);
}
function decode(ab){
  return new Promise((res,rej)=>{ const p=getCtx().decodeAudioData(ab,res,rej); if(p && p.then) p.then(res,rej); });
}
function loadClip(key,ref){
  if(bufs.has(key)) return bufs.get(key);
  const [bi,off,len]=ref;
  const p=getBundle(bi).then(ab=>ab?decode(ab.slice(off,off+len)):null).catch(()=>null)
    .then(b=>{ if(!b) bufs.delete(key); return b; });
  bufs.set(key,p);
  return p;
}

/* ---------- colour-pattern lists (the only spliced lines) ---------- */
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
  return core>=1 && (toks.length>1 || COLORS.includes(p.replace(/[!.?]+$/,'')) || COLORS.some(c=>SHAPES.some(x=>p.replace(/[!.?]+$/,'')===c+' '+x)));
}
function patternRefs(p){
  const out=[], pieces=p.split(',');
  for(let i=0;i<pieces.length;i++){
    const t=pieces[i].trim(), last=i===pieces.length-1;
    let key, ref;
    if(t==='what comes next?'){ key='What comes next?'; ref=M.lines[key]; }
    else{ key='pat:'+(t.endsWith('!')?t.slice(0,-1)+'.excl':t+(last?'.fin':'.list')); ref=M.pat[key]; }
    if(!ref) return null;
    out.push([key,ref,last?0:(M.gapList||0.12)]);
  }
  return out;
}
function norm(p){ return p.replace(/\s+/g,' ').trim(); }
function lookup(p){
  const L=M.lines;
  if(L[p]) return [[p,L[p],0]];
  if(isPatternPart(p)) return patternRefs(p);
  const ss=p.split(SENT_RE).map(x=>x.trim()).filter(Boolean);
  if(ss.length>1 && ss.every(s=>L[s])) return ss.map((s,i)=>[s,L[s],i<ss.length-1?(M.gapSentence||0.3):0]);
  return null;
}
async function clipSay(part, alive){
  const m=await loadManifest();
  if(!m){ log.push({part,served:false,reason:'no-manifest'}); return false; }
  const c=getCtx();
  if(!c){ log.push({part,served:false,reason:'no-audiocontext'}); return false; }
  part=norm(part);
  const refs=lookup(part);
  if(!refs){ log.push({part,served:false,reason:'unmapped'}); return false; }
  const loaded=await Promise.all(refs.map(([k,r])=>loadClip(k,r)));
  if(loaded.some(b=>!b)){ log.push({part,served:false,reason:'load-failed'}); return false; }
  if(!alive()) return true;
  if(c.state==='suspended'){ try{ await c.resume(); }catch(e){} }
  for(let i=0;i<loaded.length;i++){
    if(!alive()) return true;
    await playBuf(loaded[i]);
    const gap=refs[i][2];
    if(gap>0) await new Promise(r=>setTimeout(r,gap*1000/rate()));
  }
  log.push({part,served:true,n:refs.length});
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
    src._res=res;
    src.onended=()=>{ if(current===src) current=null; res(); };
    current=src;
    src.start();
  });
}
window.NGVoice={unlock, stop, clipSay, loadManifest};
window.clipSay=clipSay;
})();
