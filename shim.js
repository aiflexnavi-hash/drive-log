/* 乗務記録：ウェブ版の土台。
   画面のコードは Claude 内アプリと同じものを使い、保存先だけをここで差し替える。
   保存はまずスマホの中（すぐ反映・電波なしでも動く）→ つながったら Google シートへ送る。
   AI は使わない（無料版は変動費ゼロ）。 */
"use strict";
window.NO_CHAT=true;   // 雑談の相談はアプリに入れない
(function(){
  const LS={ get(k,d){ try{ const v=localStorage.getItem(k); return v==null?d:JSON.parse(v); }catch(e){ return d; } },
             set(k,v){ try{ localStorage.setItem(k,JSON.stringify(v)); }catch(e){} } };

  /* 設定：リンクの #u=<デプロイID>&k=<合言葉> */
  /* テスター版（Android アプリ）：保存先はアプリに入っている（window.APP_CFG）。記録は端末ごとに分けて送る */
  let TESTER=window.APP_CFG&&window.APP_CFG.tester?window.APP_CFG:null;
  const h=new URLSearchParams(location.hash.slice(1));
  // みんなびへの一本化（12/7）：前のドライバーアプリの「みんなびへ移る」→ minnavi://taxi?m=… → ここに #move=… で来る。
  // 記録の番号（dev）と、合言葉のリンクで使っていた人はその設定を引き継ぐ。この端末に別の記録があれば、そちらにもまとめて送る
  let MOVED=false;
  /* みんなびの「別のスマホを足す」で同じIDにしたとき、タクシーの記録の番号もここで受け取る（12/9 パールさん「みんなびIDを統一したら？」） */
  /* みんなびIDを保存した（Google など）ブラウザで、タクシーの画面から直接開いたとき：5分以上そろえていなければ、みんなびでそろえてから戻る（12/9 パールさん「ブラウザ版かできないな」） */
  try{ if(/(^|\.)minnavi\.net$|^localhost$/.test(location.hostname)&&!h.get("move")&&(localStorage.getItem("minnavi.keySaved")==="1"||localStorage.getItem("minnavi.sync.on")==="1")&&Date.now()-(+localStorage.getItem("minnavi.sync.at")||0)>300000&&!sessionStorage.getItem("mnSyncHop")){ sessionStorage.setItem("mnSyncHop","1"); location.replace("/app/?then=taxi"); return; } }catch(e){}
  { let mm=null; try{ mm=localStorage.getItem("mnTaxiMove"); localStorage.removeItem("mnTaxiMove"); }catch(e){} if(mm&&!h.get("move")) h.set("move",mm); }
  if(h.get("move")){ try{ const m=JSON.parse(decodeURIComponent(escape(atob(h.get("move").replace(/-/g,"+").replace(/_/g,"/")))));
      if(m&&m.cfg&&m.cfg.u&&m.cfg.k) LS.set("cfg",{u:String(m.cfg.u),k:String(m.cfg.k)});
      if(m&&/^[a-z0-9]{8,32}$/.test(m.dev||"")){ const cur=LS.get("dev",null); if(cur&&cur!==m.dev){ LS.set("devPrev",cur); MOVED=true; } LS.set("dev",m.dev); }
      LS.set("movedAt",Date.now()); try{ if(/(^|\.)minnavi\.net$/.test(location.hostname)){ localStorage.setItem("minnavi.app.taxi","1"); localStorage.setItem("minnavi.app.lastMode","taxi"); } }catch(x){} }catch(e){}
    history.replaceState(null,"",location.pathname); }
  // 移す側（前のアプリ）で使う：この端末の記録の番号と設定を、みんなびに渡す文字にする
  window.APP_MOVE_CODE=()=>{ const o={dev:LS.get("dev",null)}; const c=LS.get("cfg",null); if(c&&c.u&&c.k) o.cfg=c; return btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,""); };
  if(!TESTER&&h.get("u")&&h.get("k")){ LS.set("cfg",{u:h.get("u"),k:h.get("k")}); history.replaceState(null,"",location.pathname); }
  // ブラウザ版（iPhone など）も、合言葉のリンクで開いた人（開発者本人）以外は Android のテスト版と同じ扱いにする：
  // 同意をもらってから、記録を端末ごとに保存先（テスター用のシート）へ送る（パールさん 11/26「入力データも全部みんなびの学習データに」）
  if(!TESTER&&!LS.get("cfg",null)){ TESTER={tester:"tst-7Qm2vK9pXw4Lr8Hc",u:"AKfycbwCQvUCE1vGedrebIZwiyA5_GYfYSF0BBOIwmLGUSibILubmZz4eSUV1qfO0fdcRXdi",surveyFrom:"2026-12-06",web:true,ver:"web"}; window.APP_CFG=TESTER;
    try{ document.write('<script src="app/tester.js"><\/script>'); }catch(e){} }
  const CFG=TESTER?(TESTER.u?{u:TESTER.u}:null):LS.get("cfg",null);
  let DEV=LS.get("dev",null);
  if(TESTER&&!DEV){ DEV=(Date.now().toString(36)+Math.random().toString(36).slice(2,12)).replace(/[^a-z0-9]/g,"").slice(0,24); LS.set("dev",DEV); }
  window.APP_DEV=DEV;
  const API=CFG?"https://script.google.com/macros/s/"+CFG.u+"/exec":null;
  /* Google Play 審査用のお試し：保存先（Apps Script）へは何も送らず、何も受け取らない */
  const REVIEW=()=>{ try{ const x=JSON.parse(localStorage.getItem("taxiOk")||"null"); return !!(x&&x.how==="review"); }catch(e){ return false; } };
  async function call(body,ms){
    if(!API||REVIEW()) throw {code:"no_cfg"};
    const auth=TESTER?{tester:TESTER.tester,dev:DEV,ua:navigator.userAgent}:{token:CFG.k};
    const ac=ms&&typeof AbortController==="function"?new AbortController():null, tm=ac?setTimeout(()=>ac.abort(),ms):0;
    let r; try{ r=await fetch(API,{method:"POST",body:JSON.stringify({...auth,...body}),signal:ac?ac.signal:undefined}); }catch(e){ throw {code:ac&&ac.signal.aborted?"timeout":"net"}; } finally{ clearTimeout(tm); }
    const j=await r.json(); if(!j.ok) throw {code:j.error||"error"}; return j;
  }

  /* ---------- 保存（スマホ内 + 送信待ち） ---------- */
  const store=LS.get("docs2",{});      // "col/id" -> {c,i,u,d}
  let queue=LS.get("queue2",[]);       // 送信待ち "col/id"
  // 移ってきたとき：この端末で付けた乗務の記録だけを移った先へ送る。設定や、まだ何も記録していない端末の中身は捨てて、移った先の記録を使う
  if(MOVED){ const real=Object.keys(store).filter(k=>/^(events|shifts|tracks|extras)\//.test(k)||(/^reports\//.test(k)&&k!=="reports/settings"));
    if(real.length){ queue=real; } else { Object.keys(store).forEach(k=>delete store[k]); queue=[]; }
    LS.set("docs2",store); LS.set("queue2",queue); }
  // 走った道は量が多いので、送り終えた45日より前の分はスマホから消す（Google 側には残る）
  { const old=Date.now()/1000-45*86400; let n=0; Object.keys(store).forEach(k=>{ const s=store[k]; if((s.c==="tracks"&&s.d&&s.d.to<old||s.c==="ocrlog")&&!queue.includes(k)){ delete store[k]; n++; } }); if(n) LS.set("docs2",store); }
  const listeners=new Set();
  let changeTimer=null;
  function save(){ LS.set("docs2",store); LS.set("queue2",queue); }
  // 前のドライバーアプリ（別のアプリ・別の端末）の引き継ぎコードで、その記録をここで使う。ここで付けた記録もそちらにまとめる（12/8 パールさん「前のやつから引き継ぐみたいのはないの？」）
  window.APP_TAKEOVER=raw=>{ const c=String(raw||"").toLowerCase().replace(/[^a-z0-9]/g,"");
    if(!/^[a-z0-9]{8,32}$/.test(c)) return "bad"; if(c===DEV) return "same";
    if(DEV) LS.set("devPrev",DEV); LS.set("dev",c); if(!TESTER) LS.set("cfg",null);
    queue=Object.keys(store).filter(k=>/^(events|shifts|tracks|extras)\//.test(k)||(/^reports\//.test(k)&&k!=="reports/settings")); delete store["reports/settings"]; save();   // 設定（会社・紹介コード・目標）は前のアプリのものを使う
    LS.set("mnGasDay",""); LS.set("movedAt",Date.now()); return "ok"; };
  function changed(){ clearTimeout(changeTimer); changeTimer=setTimeout(()=>{ listeners.forEach(f=>{ try{ f(); }catch(e){} }); },0); }
  // アクセス解析（パールさん 11/27「すべての web ページは解析できるように」）：開いた回数・どこから来たか（?from=）・スマホ/PC・主な操作だけを数える。
  // Cookie は使わず、IP も記録しない（Apps Script には届かない）。開発者用リンクの端末は数えない
  const FROM=(()=>{ let q=null; try{ q=new URLSearchParams(location.search).get("from"); }catch(e){} if(q) LS.set("from",String(q).replace(/[^\w.-]/g,"").slice(0,40)); return LS.get("from",""); })();
  function hit(ev){ try{ if(!API||!TESTER||REVIEW()) return; const day=new Date().toISOString().slice(0,10), key="hit_"+ev;
      if(ev!=="open"&&LS.get(key,"")===day) return; LS.set(key,day);
      const ua=navigator.userAgent||""; call({op:"hit",ev,from:FROM,dv:/iPhone|iPad|Android|Mobile/i.test(ua)?"sp":"pc",kind:TESTER.web?"web":"app"}).catch(()=>{}); 
      // みんなびの解析（minnavi.net/stats と週1の振り返り）にも同じ出来事を送る。Cookie なし・端末の番号なし
      try{ const pl=TESTER.web?"web":((window.Capacitor&&window.Capacitor.getPlatform&&window.Capacitor.getPlatform())||"app");
        const b=JSON.stringify({p:"/driver-app",e:ev==="open"?"view":ev,l:pl,f:FROM||""});
        if(navigator.sendBeacon) navigator.sendBeacon("https://minnavi.net/api/hit",new Blob([b],{type:"text/plain"}));
        else fetch("https://minnavi.net/api/hit",{method:"POST",mode:"no-cors",body:b,keepalive:true}); }catch(e){}
    }catch(e){} }
  window.APP_HIT=hit;
  function write(c,i,d){
    try{ if(d&&c==="events"&&d.type==="shift_start") hit("shift"); else if(d&&c==="reports"&&d.total) hit("nippo"); else if(d&&c==="consent") hit("consent"); }catch(e){}
    const k=c+"/"+i, prev=store[k];
    store[k]={c,i,u:Math.max(Date.now(),prev?prev.u+1:0),d:d==null?null:JSON.parse(JSON.stringify(d))};
    if(!queue.includes(k)) queue.push(k);
    save(); changed(); sync();
  }
  function uid(){ return Date.now().toString(36)+Math.random().toString(36).slice(2,10); }

  let syncing=false, lastOk=0, failed=false, oldServer=false;
  async function sync(){
    if(syncing||!API||REVIEW()) return; syncing=true;
    let sent=false;
    try{
      while(queue.length){
        const keys=queue.slice(0,40), sentU={};
        await call({op:"put",writes:keys.map(k=>{ const s=store[k]; if(s) sentU[k]=s.u; return s?{c:s.c,i:s.i,u:s.u,d:s.d}:null; }).filter(Boolean)});
        // 送っている間に書き直された分は、送り直すために残す
        queue=queue.filter(k=>!keys.includes(k)||(store[k]&&store[k].u!==sentU[k])); save(); sent=true;
      }
      if(sent){ failed=false; oldServer=false; lastOk=Date.now(); }
    }catch(e){ failed=true; if(e&&e.code==="bad_op") oldServer=true; }
    syncing=false; pill();
  }
  async function pull(){
    if(!API||REVIEW()) return;
    try{
      const j=await call({op:"pull"});
      if(!!j.layout!==LS.get("layoutOn",false)) LS.set("layoutOn",!!j.layout);
      if(!!j.nipai!==LS.get("nipaiOn",false)) LS.set("nipaiOn",!!j.nipai);
      if(!!j.ocr!==LS.get("ocrOn",false)){ LS.set("ocrOn",!!j.ocr); if(j.ocr){ webOcr(); try{ window.dispatchEvent(new Event("ocr-ready")); }catch(e){} } }
      if(!!j.ai!==aiOn){ aiOn=!!j.ai; LS.set("aiOn",aiOn); if(aiOn) setTimeout(()=>location.reload(),300); }
      const seen=new Set();
      let diff=false;
      j.docs.forEach(s=>{ if(s.c==="ocrlog") return; const k=s.c+"/"+s.i; seen.add(k); if(queue.includes(k)) return; const cur=store[k]; if(!cur||cur.u<s.u){ store[k]={c:s.c,i:s.i,u:s.u,d:s.x?null:s.d}; diff=true; } });
      save(); changed(); failed=false; oldServer=false; lastOk=Date.now();
      if(diff){ mergeShifts(); refreshAfter(); }
      try{ if(reportsRehome()) refreshAfter(); }catch(e){}
      try{ pastDedup(); }catch(e){}
    }catch(e){ failed=true; if(e&&e.code==="bad_op") oldServer=true; }
    pill();
  }
  // 入庫後（日報）の画面を開いていれば、新しい記録で描き直す
  function refreshAfter(){ try{ if(typeof goalLoad==="function"){ if(typeof G==="object") G.monthFor=null; goalLoad(); } }catch(e){} try{ if(document.body.classList.contains("after") && typeof nipLoad==="function") nipLoad(); }catch(e){}
    // 別のスマホで付けた記録が届いたら、開いている「ホーム／カレンダー」も描き直す（12/16 パールさん「開き直したらなおった」：iPhone のカレンダーに昨日の営収が出ていなかった）。入力中は触らない
    try{ if(typeof V==="object"&&(V.cur==="home"||V.cur==="cal")&&typeof viewRefresh==="function"){ const a=document.activeElement; if(!(a&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) && !V.formDay && !V.campDay && !V.expDay){ V.dataAt=0; viewRefresh(); } } }catch(e){} }
  // 同じ時間帯の乗務が2つある（Claude 内アプリと位置が取れる版で別々に出庫した）ときは、早いほうに1つにまとめる
  function mergeShifts(){
    const sh=Object.values(store).filter(s=>s.c==="shifts"&&s.d&&s.d.start).sort((a,b)=>a.d.start-b.d.start);
    let did=false;
    sh.forEach(b=>{ if(!store["shifts/"+b.i]||!store["shifts/"+b.i].d) return;
      const host=sh.find(a=>a!==b&&store["shifts/"+a.i]&&store["shifts/"+a.i].d&&a.d.start<=b.d.start&&b.d.start-a.d.start<20*3600000&&b.d.start<=(a.d.end||Infinity)&&!(a.d.start===b.d.start&&a.i>b.i));
      if(!host) return;
      let fares=[], lastAt=0;
      Object.values(store).filter(s=>s.c==="events"&&s.d&&s.d.shift===b.i).forEach(s=>{ if(s.d.type==="shift_start"||s.d.type==="shift_end"){ write("events",s.i,null); return; } if(s.d.type==="dropoff") fares.push(Number(s.d.at)||0); lastAt=Math.max(lastAt,Number(s.d.at)||0); write("events",s.i,{...s.d,shift:host.i}); });
      // 「位置が取れる版の分のまとめ」行は、その時間までの本物の記録が来たら消す
      Object.values(store).filter(s=>s.c==="events"&&s.d&&s.d.shift===host.i&&String(s.i).startsWith("webversion-")).forEach(s=>{ if(fares.some(t=>t<=s.d.at+600000)) write("events",s.i,null); });
      // 日報・走った道も、まとめる先の乗務へ移す（12/10 パールさん「iPhone で取り込んだ日報が、連携したら ✓ が消えた」：消した方の乗務に付いたままだった）
      { const rb=store["reports/"+b.i]; if(rb&&rb.d){ const rh=store["reports/"+host.i]; if(!rh||!rh.d) write("reports",host.i,{...rb.d,shift:host.i}); write("reports",b.i,null); } }
      Object.values(store).filter(s=>s.c==="tracks"&&s.d&&s.d.shift===b.i).forEach(s=>{ write("tracks",s.i,{...s.d,shift:host.i}); });
      const hd={...host.d}; if(!hd.car&&b.d.car) hd.car=b.d.car; if(hd.end) hd.end=Math.max(hd.end,b.d.end||0,lastAt);   // まとめる先がまだ乗務中なら、そのまま乗務中
      write("shifts",host.i,hd); write("shifts",b.i,null); did=true; });
    return did;
  }
  // 乗務が消えて宙に浮いた日報（前の版でまとめたときに残った分）：日報の日付と出庫の時刻から、その乗務に付け直す。付け先にもう日報があれば触らない
  function reportsRehome(){ let did=false; const sh=Object.values(store).filter(s=>s.c==="shifts"&&s.d&&s.d.start);
    const ymd=(t)=>{ const d=new Date(t); return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); };
    Object.values(store).forEach(r=>{ if(r.c!=="reports"||!r.d||r.i==="settings"||String(r.i).startsWith("past-")||(store["shifts/"+r.i]&&store["shifts/"+r.i].d)) return;
      const dt=String(r.d.date||""); if(!/^\d{4}-\d\d-\d\d$/.test(dt)) return;
      const hm=/^(\d{1,2}):(\d\d)/.exec(String(r.d.start||"")); const want=hm?(+hm[1])*60+(+hm[2]):null;
      const cand=sh.filter(x=>(ymd(x.d.start)===dt||(ymd(x.d.start+86400000)===dt&&x.d.end&&ymd(x.d.end)===dt))&&!(store["reports/"+x.i]&&store["reports/"+x.i].d)&&!(r.d.at>0&&r.d.at<x.d.start-3600000)).map(x=>{ const d=new Date(x.d.start), m=d.getHours()*60+d.getMinutes(); return {x,gap:want==null?0:Math.min(Math.abs(m-want),1440-Math.abs(m-want))}; }).filter(o=>o.gap<=90).sort((p,q)=>p.gap-q.gap);
      if(!cand.length) return; const to=cand[0].x; write("reports",to.i,{...r.d,shift:to.i}); write("reports",r.i,null); did=true; });
    return did; }
  function pill(){
    const el=document.getElementById("sync"); if(!el) return;
    if(!API||REVIEW()){ el.textContent=REVIEW()?"保存：このスマホの中（審査用）":"保存：このスマホの中"; el.className="gps ok"; return; }
    if(oldServer){ el.textContent="スマホに保存中（Google 側の差し替え待ち）"+(queue.length?" "+queue.length+"件":""); el.className="gps"; el.style.color="var(--wait)"; el.style.borderColor="var(--wait)"; return; }
    if(queue.length){ el.textContent="未送信 "+queue.length+"件"+(failed?"（電波待ち）":""); el.className="gps"; el.style.color="var(--wait)"; el.style.borderColor="var(--wait)"; return; }
    el.style.color=""; el.style.borderColor="";
    if(failed){ el.textContent="保存：つながりません"; el.className="gps bad"; } else { el.textContent="保存：OK"; el.className="gps ok"; }
  }

  /* ---------- Claude 内アプリと同じ書き方で使える db ---------- */
  function snapDoc(c,i){ const s=store[c+"/"+i]; const d=s&&s.d; return { id:i, exists:!!d, data:()=>d?JSON.parse(JSON.stringify(d)):undefined }; }
  function docRef(c,i){
    i=i||uid();
    return { id:i,
      get:async()=>snapDoc(c,i),
      set:async d=>write(c,i,d),
      update:async d=>{ const s=store[c+"/"+i]; if(!s||!s.d) throw {code:"not_found"}; const n={...s.d}; Object.keys(d).forEach(k=>{ if(d[k]&&d[k].__delete__) delete n[k]; else n[k]=d[k]; }); write(c,i,n); },
      delete:async()=>write(c,i,null) };
  }
  function query(c,q){
    q=q||{w:[],o:null,l:null};
    const run=()=>{
      let rows=Object.values(store).filter(s=>s.c===c&&s.d).map(s=>({id:s.i,d:s.d}));
      q.w.forEach(([f,op,v])=>{ rows=rows.filter(r=>{ const x=r.d[f]; return op==="=="?x===v: op==="!="?x!==v: op===">"?x>v: op===">="?x>=v: op==="<"?x<v: op==="<="?x<=v: op==="in"?v.includes(x): true; }); });
      if(q.o){ const [f,dir]=q.o; rows.sort((a,b)=>{ const x=a.d[f], y=b.d[f]; const r= x==null&&y==null?0: x==null?-1: y==null?1: x<y?-1: x>y?1:0; return dir==="desc"?-r:r; }); }
      if(q.l!=null) rows=rows.slice(0,q.l);
      const docs=rows.map(r=>({id:r.id,exists:true,data:()=>JSON.parse(JSON.stringify(r.d))}));
      return {docs,empty:!docs.length,size:docs.length};
    };
    return {
      where:(f,op,v)=>query(c,{...q,w:[...q.w,[f,op,v]]}),
      orderBy:(f,dir)=>query(c,{...q,o:[f,dir||"asc"]}),
      limit:n=>query(c,{...q,l:n}),
      get:async()=>run(),
      onSnapshot:(fn)=>{ let last=null; const l=()=>{ const s=run(); const sig=JSON.stringify(s.docs.map(d=>[d.id,d.data()])); if(sig!==last){ last=sig; fn(s); } }; listeners.add(l); setTimeout(l,0); return ()=>listeners.delete(l); },
      doc:i=>docRef(c,i),
      add:async d=>{ const r=docRef(c); await r.set(d); return r; }
    };
  }
  const db={ collection:c=>query(c), doc:p=>{ const a=p.split("/"); return docRef(a[0],a[1]); } };

  /* ---------- 読み上げ（スマホの音声） ---------- */
  function makeTts(){
    if(!("speechSynthesis" in window)) return null;
    const subs=new Set(); const emit=s=>subs.forEach(f=>{ try{ f(s); }catch(e){} });
    return { onState:f=>{ subs.add(f); return ()=>subs.delete(f); },
      speak:(text)=>new Promise((res,rej)=>{ try{ speechSynthesis.cancel(); const u=new SpeechSynthesisUtterance(String(text)); u.lang="ja-JP";
        u.onstart=()=>emit({state:"speaking"}); u.onend=()=>{ emit({state:"idle",reason:"completed"}); res(); }; u.onerror=()=>{ emit({state:"idle",reason:"error"}); rej({code:"unavailable"}); };
        speechSynthesis.speak(u); }catch(e){ rej({code:"unavailable"}); } }),
      stop:()=>{ try{ speechSynthesis.cancel(); }catch(e){} } };
  }
  // アプリ（Android）では、ファイルを一時保存して「共有」から保存・印刷・送信してもらう
  async function nativeSave(filename,blob){ const P=window.Capacitor&&window.Capacitor.Plugins; const FS=P&&P.Filesystem, SH=P&&P.Share; if(!FS||!SH) return false;
    const b64=await new Promise((res,rej)=>{ const r=new FileReader(); r.onload=()=>res(String(r.result).split(",")[1]); r.onerror=rej; r.readAsDataURL(blob); });
    const w=await FS.writeFile({path:filename,data:b64,directory:"CACHE"}); await SH.share({title:filename,files:[w.uri]}); return true; }
  const downloads={ save:async({filename,data})=>{ const blob=data instanceof Blob?data:new Blob([data],{type:"text/csv"}); try{ if(await nativeSave(filename,blob)) return; }catch(e){ if(e&&/cancel/i.test(String(e.message||e))) return; } const a=document.createElement("a"); a.href=URL.createObjectURL(blob); a.download=filename; document.body.append(a); a.click(); a.remove(); } };

  /* ---------- AI（保存先にキーがあるときだけ） ---------- */
  let aiOn=LS.get("aiOn",false);
  function b64(blob){ return new Promise((res,rej)=>{ const r=new FileReader(); r.onload=()=>res(String(r.result).split(",")[1]); r.onerror=rej; r.readAsDataURL(blob); }); }
  async function ask(input,opts){
    opts=opts||{};
    const prompt= typeof input==="string" ? input : (input||[]).map(m=>m.content).join("\n\n");
    const images=[]; for(const im of (opts.images||[])) images.push({t:im.type||"image/jpeg",b:await b64(im)});
    const tier= opts.modelTier==="default"||opts.modelTier==="complex" ? "default" : "quick";
    let j; try{ j=await call({op:"ai",tier,prompt,images}); }catch(e){ throw {code:e.code==="no_key"?"not_granted":(e.code||"error"),message:"AI を使えませんでした"}; }
    try{ if(j.usage) write("ailog",uid(),{at:Date.now(),tier,model:j.model||null,images:images.length,in:j.usage.input_tokens||0,out:j.usage.output_tokens||0}); }catch(e){}   // 費用を測るため
    if(opts.onText) try{ opts.onText({text:j.text,delta:j.text}); }catch(e){}
    return {text:j.text,truncated:!!j.truncated};
  }
  const sample=Object.assign((i,o)=>ask(i,o),{
    json:async(i,o)=>{ const r=await ask(i,o); const t=r.text; const a=t.indexOf("{"), z=t.lastIndexOf("}"); const a2=t.indexOf("["), z2=t.lastIndexOf("]");
      const txt= a>=0&&(a2<0||a<a2) ? t.slice(a,z+1) : (a2>=0?t.slice(a2,z2+1):t); try{ return JSON.parse(txt); }catch(e){ throw {code:"bad_json",text:t}; } },
    limits:async()=>({images:{maxCount:4,mediaTypes:["image/jpeg","image/png","image/webp"]}})
  });

  /* ブラウザ版の写真の文字読み取り（日報・レシート・売上一覧のスクショ）。Android アプリはスマホの中で読む（ocr.js が上書きする）。
     ブラウザではスマホの中で正しく読めないので、縮めた写真を保存先経由で AI（Gemini）に読んでもらう。返す形は Android と同じ */
  function webOcr(){ if(window.OCR||!API||!LS.get("ocrOn",false)) return;
    async function shrink(file){ let src;
      try{ src=await createImageBitmap(file,{imageOrientation:"from-image"}); }
      catch(e){ src=await new Promise((ok,ng)=>{ const im=new Image(); im.onload=()=>ok(im); im.onerror=ng; im.src=URL.createObjectURL(file); }); }
      const k=Math.min(1,2000/Math.max(src.width,src.height)), c=document.createElement("canvas");
      c.width=Math.round(src.width*k); c.height=Math.round(src.height*k); c.getContext("2d").drawImage(src,0,0,c.width,c.height);
      return {b:c.toDataURL("image/jpeg",0.85).split(",")[1],w:c.width,h:c.height}; }
    window.OCR={ web:true, async read(file){ const s=await shrink(file);
      let j; try{ j=await call({op:"ocr",image:{t:"image/jpeg",b:s.b},w:s.w,h:s.h},120000); }
      catch(e){ throw new Error(e&&e.code==="limit"?"今日の読み取りの上限に達しました。明日また使えます":"読み取れませんでした（電波を確認してください）"); }
      const lines=(j.lines||[]).map(l=>({text:String(l.text||""),x:+l.x||0,y:+l.y||0,w:+l.w||0,h:+l.h||0}));
      return {text:lines.map(l=>l.text).join("\n"),lines}; } }; }
  webOcr();

  window.claude={ use:async name=>{
    if(name==="sample") return API&&aiOn?sample:null;
    // 日報の形を1回だけ AI に聞く（読み取った文字と位置だけを送る。写真は送らない）
    // 日報の明細を写真から行ごとに読む（12/13：列ごとに読むと1マスの読み落としで下が全部ずれる）。写真は縮めて送り、保存しない
    if(name==="nipai") return API&&LS.get("nipaiOn",false)?(async files=>{ const ims=[];
      for(const file of files.slice(0,3)){ let src; try{ src=await createImageBitmap(file,{imageOrientation:"from-image"}); }
        catch(e){ src=await new Promise((ok,ng)=>{ const im=new Image(); im.onload=()=>ok(im); im.onerror=ng; im.src=URL.createObjectURL(file); }); }
        const k=Math.min(1,2000/Math.max(src.width,src.height)), c=document.createElement("canvas"); c.width=Math.round(src.width*k); c.height=Math.round(src.height*k);
        c.getContext("2d").drawImage(src,0,0,c.width,c.height); ims.push({t:"image/jpeg",b:c.toDataURL("image/jpeg",0.85).split(",")[1]}); }
      const j=await call({op:"nipai",images:ims},120000); return j.read||null; }):null;
    if(name==="layout") return API&&LS.get("layoutOn",false)?(async lines=>{ const j=await call({op:"layout",lines:lines.slice(0,700)}); return j.layout||null; }):null;
    // 駅の時刻表（みんなで足す）。保存先がないときは使えない
    if(name==="rules") return API?{ list:async()=>{ const j=await call({op:"rules"},20000); return j.rules||[]; }, put:async rule=>{ const j=await call({op:"rule_put",rule},20000); if(!j.ok) throw new Error(j.error||"ng"); return j; } }:null;
    if(name==="crowd") return API&&!(function(){ try{ const p=JSON.parse(localStorage.getItem("minnavi.app.prefs")||"null"); if(p&&p.share===false) return true; if(/^Europe\//.test(Intl.DateTimeFormat().resolvedOptions().timeZone||"")) return !(p&&p.share===true); }catch(e){} return false; })()?{ get:async q=>call({op:"crowd",...q},25000) }:null;
    if(name==="rank") return API?{ get:async q=>call(Object.assign({op:"rank"},q||{}),25000) }:null;
    if(name==="follow") return API?{ set:async(fid,on)=>call({op:"follow",fid,on:!!on},25000), list:async()=>call({op:"follows"},25000), tips:async()=>call({op:"tip"},25000), tipPut:async text=>call({op:"tip",text},25000), tipDel:async id=>call({op:"tip",del:id},25000), fans:async()=>call({op:"followers"},25000), block:async(fid,on)=>call({op:"fblock",fid,on:!!on},25000), kudo:async(fid,d)=>call({op:"kudo",fid,d},25000), live:async(k,km)=>call({op:"live",k,km:km==null?null:km},15000), find:async q=>call({op:"find",q},25000) }:null;
    if(name==="ref") return API?{ get:async q=>{ const j=await call(Object.assign({op:"ref"},q||{}),20000); return j; } }:null;
    // タクシー乗務員かどうかの確かめ（12/7）。乗務員証の写真は縮めて送り、運営が見て決めたら消える
    if(name==="taxi") return API?{ get:async q=>call(Object.assign({op:"taxi_ok"},q||{}),25000),
      card:async file=>{ let src; try{ src=await createImageBitmap(file,{imageOrientation:"from-image"}); }
        catch(e){ src=await new Promise((ok,ng)=>{ const im=new Image(); im.onload=()=>ok(im); im.onerror=ng; im.src=URL.createObjectURL(file); }); }
        const k=Math.min(1,1600/Math.max(src.width,src.height)), c=document.createElement("canvas"); c.width=Math.round(src.width*k); c.height=Math.round(src.height*k);
        c.getContext("2d").drawImage(src,0,0,c.width,c.height); return call({op:"taxi_card",image:{t:"image/jpeg",b:c.toDataURL("image/jpeg",0.82).split(",")[1]}},60000); } }:null;
    if(name==="colist") return API?{ get:async()=>{ const j=await call({op:"colist"},20000); return j.cos||[]; } }:null;
    if(name==="feedback") return API?{ send:async fb=>{ const j=await call({op:"feedback",fb},20000); if(!j.ok) throw new Error(j.error||"ng"); return j; } }:null;
    if(name==="stations") return API?{ list:async()=>{ const j=await call({op:"stations"},20000); return j.stations||[]; }, put:async st=>{ const j=await call({op:"station_put",st},20000); if(!j.ok) throw new Error(j.error||"ng"); return j; } }:null;
    if(name==="db") return db;   // 保存先がなくても、スマホの中だけで使える
    if(name==="downloads") return downloads;
    if(name==="tts") return makeTts();
    return null;
  }};


  /* ---------- みんなびIDとつなぐ（12/1 パールさん：みんなび本体と同じ固定ID。ここは今の場所・APKのまま、署名付きリンクでつなぐ） ----------
     仕様の正本は minnavi-site の docs/ledger.md「アプリをつなぐ」。この端末の鍵（P-256）は localStorage の mnKey */
  const MNH="https://minnavi.net";
  const b64u=buf=>{ let t=""; new Uint8Array(buf).forEach(b=>t+=String.fromCharCode(b)); return btoa(t).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,""); };
  const ub64=t=>{ t=t.replace(/-/g,"+").replace(/_/g,"/"); while(t.length%4) t+="="; return Uint8Array.from(atob(t),c=>c.charCodeAt(0)); };
  const rnd=n=>{ const a=new Uint8Array(n); crypto.getRandomValues(a); return b64u(a).slice(0,n); };
  const NATIVE=!!(window.Capacitor&&window.Capacitor.isNativePlatform&&window.Capacitor.isNativePlatform());
  let mnK=null;
  async function mnKey(){ if(mnK) return mnK; let j=LS.get("mnKey",null);
    if(!j){ const kp=await crypto.subtle.generateKey({name:"ECDSA",namedCurve:"P-256"},true,["sign","verify"]); j=await crypto.subtle.exportKey("jwk",kp.privateKey); LS.set("mnKey",j); }
    const priv=await crypto.subtle.importKey("jwk",j,{name:"ECDSA",namedCurve:"P-256"},false,["sign"]);
    const xy=new Uint8Array(64); xy.set(ub64(j.x),0); xy.set(ub64(j.y),32);
    mnK={priv,x:j.x,y:j.y,aid:b64u(await crypto.subtle.digest("SHA-256",xy)).slice(0,22)}; return mnK; }
  async function mnSign(str){ const k=await mnKey(); return b64u(await crypto.subtle.sign({name:"ECDSA",hash:"SHA-256"},k.priv,new TextEncoder().encode(str))); }
  const MN_HOST=/(^|\.)minnavi\.net$/.test(location.hostname);   // みんなびの中（minnavi.net/driver/app/）で開いている
  function mnRet(){ if(MN_HOST) return location.origin+"/driver/app/"; if(NATIVE) return "drivelog://link"; const u=location.origin+location.pathname; return u.indexOf("https://aiflexnavi-hash.github.io/drive-log/")===0?u:null; }
  async function mnLinkUrl(){ const k=await mnKey(), ret=mnRet(); if(!ret) return null; const ts=Date.now(), n=rnd(20), pub=k.x+"."+k.y;
    const sig=await mnSign("minnavi-applink:v1:drivelog:"+pub+":"+ts+":"+n+":"+ret);
    return MNH+"/link/?app=drivelog&pub="+encodeURIComponent(pub)+"&ts="+ts+"&n="+n+"&sig="+sig+"&ret="+encodeURIComponent(ret); }
  async function mnSigned(extra,n){ const k=await mnKey(), msg=JSON.stringify(Object.assign({ts:Date.now(),n:n||rnd(16),t:"applink-check"},extra||{}));
    return {pub:{x:k.x,y:k.y},msg,sig:await mnSign(msg)}; }
  async function mnCheck(extra){ const r=await fetch(MNH+"/api/applink/check",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(await mnSigned(extra))}); return r.json(); }
  // 給油の値段をスタンドの価格としてみんなに出す（12/28 パールさん「給油した金額はスタンドごとに集める」）。みんなびの中（minnavi.net）だけ。
  // 給油したその場（位置が新しく、誤差が小さい）で入れたときだけ。近くの登録済みスタンド（60m以内）に出す。無ければ、誤差30m以内かつ80m以内に別のスタンドが無いときだけ、名前なしで作る
  // 渡すもの：{ amount, liters, pt: cash|member|disc, ft: reg|high|diesel|kero|lpg, pos: {lat,lng,acc,at} }。返すもの：{ ok, msg }。誰が入れたかは出ない
  const FUEL_CATS=["gas_station","mn_lpg"];
  const dm=(a,b)=>{ const r=Math.PI/180, x=(b.lng-a.lng)*r*Math.cos((a.lat+b.lat)/2*r), y=(b.lat-a.lat)*r; return Math.sqrt(x*x+y*y)*6371000; };
  if(MN_HOST) window.mnFuelShare=async function(o){
    const pos=o&&o.pos; if(!pos||Date.now()-pos.at>15*60000||!(pos.acc<=60)) return {ok:false,msg:"位置が古いので、スタンドの価格には出していません（給油したその場で入れると出せます）"};
    const ppl=Math.round(o.amount/o.liters*10)/10; if(!(ppl>=30&&ppl<=600)) return {ok:false,msg:"1Lの値段が変なので、スタンドの価格には出していません"};
    const d=new Date(Date.now()+9*3600000).toISOString().slice(0,10);
    const post=async(data)=>{ const r=await fetch("/api/shop",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(await mnSigned(data))}); const j=await r.json().catch(()=>({})); if(!r.ok) throw {code:j.error||"fail"}; return j; };
    let list=[]; try{ const bb=[pos.lng-0.0015,pos.lat-0.0015,pos.lng+0.0015,pos.lat+0.0015]; const r=await fetch("/api/shops",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({bbox:bb})}); const j=await r.json(); list=(j.items||[]).filter(x=>FUEL_CATS.includes(x.c)).map(x=>Object.assign({m:dm(pos,x)},x)).sort((a,b)=>a.m-b.m); }catch(e){ return {ok:false,msg:"スタンドの価格に出せませんでした（通信）"}; }
    const fu={ft:o.ft,pt:o.pt,ppl:Math.round(o.amount/o.liters*10)/10,yen:Math.round(o.amount),l:o.liters,d:d};
    try{
      if(list[0]&&list[0].m<=60){ await post(Object.assign({t:"shop-fuel",id:list[0].id},fu)); return {ok:true,msg:"✓ スタンドの価格にも出しました"+(list[0].name?"（"+list[0].name+"）":"")}; }
      if(pos.acc<=30&&!list.some(x=>x.m<=80)){ await post({t:"shop-add",c:o.ft==="lpg"?"mn_lpg":"gas_station",name:"",lat:pos.lat,lng:pos.lng,f:{},fu:fu}); return {ok:true,msg:"✓ ここをスタンドとして登録し、価格を出しました"}; }
    }catch(e){ return {ok:false,msg:e&&e.code==="limit"?"今日はこれ以上スタンドの価格に出せません":"スタンドの価格に出せませんでした"}; }
    return {ok:false,msg:"近くのスタンドが特定できないので、スタンドの価格には出していません"};
  };
  // 記録の保存先にも「この端末＝このみんなびID」を伝える（貢献度を端末をまたいでまとめるため）。保存先が minnavi.net に確かめてから書く
  async function mnTellGas(){ if(!API) return; const id=(TESTER?DEV:"owner"); const L=await mnSigned({},"d"+String(id).slice(0,24)+"_"+rnd(6));
    const j=await call({op:"applink",link:L},25000); LS.set("mnGasDay",new Date().toISOString().slice(0,10)); return j; }
  const mnUi=new Set(); const mnRefresh=()=>mnUi.forEach(f=>{ try{ f(); }catch(e){} });
  async function mnDone(r){ if(r&&r.linked&&r.mid){ LS.set("mnId",{mid:String(r.mid),since:r.since||Date.now()}); LS.set("mnPend",null); mnRefresh(); mnTellGas().catch(()=>{}); return true; }
    if(r&&r.linked===false){ LS.set("mnId",null); mnRefresh(); } return false; }
  // minnavi.net から戻ってきたとき（#minnavi=1&mid=…&aid=…&ts=…&tok=…）
  async function mnReturn(q){ try{
      if(q.get("minnavi")!=="1"){ LS.set("mnPend",null); return; }
      const k=await mnKey(); if(q.get("aid")!==k.aid) return;
      const r=await mnCheck({mid:q.get("mid"),lts:Number(q.get("ts"))||0,tok:q.get("tok")||""});
      if(r&&r.linked&&r.mid===q.get("mid")&&await mnDone(r)) setTimeout(()=>alert("みんなびIDとつながりました（"+String(r.mid).slice(0,6).toUpperCase()+"）"),300);
    }catch(e){} }
  if(h.get("minnavi")!=null){ const q=new URLSearchParams(h); history.replaceState(null,"",location.pathname+location.search); mnReturn(q); }
  try{ const AP=window.Capacitor&&window.Capacitor.Plugins&&window.Capacitor.Plugins.App;
    if(AP){ const fromUrl=u=>{ if(!u||String(u).indexOf("drivelog://")!==0) return; const i=u.indexOf("#"), j=u.indexOf("?"); mnReturn(new URLSearchParams(i>=0?u.slice(i+1):j>=0?u.slice(j+1):"")); };
      AP.addListener("appUrlOpen",e=>fromUrl(e&&e.url)); if(AP.getLaunchUrl) AP.getLaunchUrl().then(r=>fromUrl(r&&r.url)).catch(()=>{}); } }catch(e){}
  // 戻りのリンクが働かなかったとき（ブラウザが止めた等）も、アプリに戻れば確かめてつなぐ（30分以内）
  async function mnPoll(){ const p=LS.get("mnPend",null); if(!p||Date.now()-p.ts>30*60000) return; try{ await mnDone(await mnCheck({})); }catch(e){} }
  document.addEventListener("visibilitychange",()=>{ if(document.visibilityState==="visible") mnPoll(); });
  // つながっている端末は、1日1回、保存先にも伝え直す（つながりを外した場合も反映）
  setTimeout(()=>{ if(LS.get("mnId",null)&&LS.get("mnGasDay","")!==new Date().toISOString().slice(0,10)) mnTellGas().then(j=>{ if(j&&j.linked===false){ LS.set("mnId",null); mnRefresh(); } }).catch(()=>{}); },8000);
  // みんなびの中では、同じ端末のみんなびID（/app/ と同じ minnavi.key）でそのままつなぐ。押す操作もパスキーも要らない（12/8 パールさん「みんなびなのにID接続って？」）
  async function mnAutoLocal(){ if(!MN_HOST||LS.get("mnId",null)) return; let j=null; try{ j=JSON.parse(localStorage.getItem("minnavi.key")||"null"); }catch(e){} if(!j||!j.d) return;
    const k=await mnKey(), ret=mnRet(), ts=Date.now(), n=rnd(20), pub=k.x+"."+k.y;
    const asig=await mnSign("minnavi-applink:v1:drivelog:"+pub+":"+ts+":"+n+":"+ret);
    const ik=await crypto.subtle.importKey("jwk",{kty:"EC",crv:"P-256",d:j.d,x:j.x,y:j.y,ext:true},{name:"ECDSA",namedCurve:"P-256"},false,["sign"]);
    const msg=JSON.stringify({ts:Date.now(),n:rnd(16),t:"applink",app:"drivelog",apub:pub,ats:ts,an:n,asig,ret,local:1});
    const sig=b64u(await crypto.subtle.sign({name:"ECDSA",hash:"SHA-256"},ik,new TextEncoder().encode(msg)));
    const r=await fetch("/api/applink",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({pub:{x:j.x,y:j.y},msg,sig})}).then(x=>x.json()).catch(()=>null);
    if(r&&r.mid) await mnDone(await mnCheck({})); }
  if(MN_HOST) setTimeout(()=>{ mnAutoLocal().catch(()=>{}); },1500);
  window.MinnaviId={ get:()=>LS.get("mnId",null) };
  function mnMount(wrap){
    const box=document.createElement("details"); box.style.cssText="margin-top:8px;font-size:17px";
    const sm=document.createElement("summary"); sm.style.cssText="min-height:44px;display:flex;align-items:center;cursor:pointer;color:var(--muted)";
    const body=document.createElement("div");
    const draw=async()=>{ const id=LS.get("mnId",null); sm.textContent=id?"みんなびID：つながっています（"+id.mid.slice(0,6).toUpperCase()+"）":"みんなびIDとつなぐ"; body.textContent="";
      let k=null; try{ k=await mnKey(); }catch(e){}
      const p=document.createElement("p"); p.className="note"; p.style.fontSize="17px";
      if(!k){ p.textContent="この端末（ブラウザ）では、みんなびIDとつなげません。"; body.append(p); return; }
      const code=document.createElement("div"); code.textContent="この端末の番号："+k.aid.slice(0,6).toUpperCase(); code.style.cssText="font-size:20px;font-weight:700;letter-spacing:.06em;margin:6px 0";
      if(id){ p.textContent="この端末の記録は、みんなびID "+id.mid.slice(0,6).toUpperCase()+" につながっています。同じみんなびIDにつないだスマホの記録は、「みんなの記録から」の貢献度がまとめて数えられます。";
        const ck=document.createElement("button"); ck.type="button"; ck.className="ghost"; ck.textContent="つながりを確かめる"; ck.style.cssText="width:100%;min-height:48px;font-size:17px";
        ck.addEventListener("click",async()=>{ ck.textContent="確かめています…"; try{ const r=await mnCheck({}); await mnDone(r); ck.textContent=r&&r.linked?"✓ つながっています":"つながっていません"; }catch(e){ ck.textContent="確かめられませんでした（電波を確かめてください）"; } });
        body.append(p,code,ck); return; }
      p.textContent="みんなびと同じID（みんなびID）にこの端末をつなぎます。押すと minnavi.net が開くので、そこに出る番号がこの番号と同じか確かめて、パスキーで本人確認してください。つなぐと、機種変更や2台使いでも「みんなの記録から」の貢献度がまとまります。名前やメールアドレスは要りません。";
      const p2=document.createElement("p"); p2.className="note"; p2.style.fontSize="16px"; p2.append("みんなびIDがまだないときは、先に ");
      const a2=document.createElement("a"); a2.href=MNH+"/app/?from=driverapp_id"; a2.target="_blank"; a2.rel="noopener"; a2.textContent="みんなびを開いて"; p2.append(a2," パスキーを作ってください。");
      const go=document.createElement("a"); go.textContent="みんなびIDとつなぐ"; go.style.cssText="display:flex;align-items:center;justify-content:center;width:100%;box-sizing:border-box;min-height:56px;font-size:18px;font-weight:700;border-radius:10px;background:var(--accent,#4fc3f7);color:#000;text-decoration:none;margin:6px 0";
      if(NATIVE){ go.target="_blank"; go.rel="noopener"; }
      const u=await mnLinkUrl(); if(!u){ p.textContent="この画面からはつなげません。アプリか https://aiflexnavi-hash.github.io/drive-log/ で開いてください。"; body.append(p); return; }
      go.href=u; go.addEventListener("click",()=>{ LS.set("mnPend",{ts:Date.now()}); setTimeout(()=>mnLinkUrl().then(v=>{ if(v) go.href=v; }),1500); });
      body.append(p,code,go,p2); };
    mnUi.add(draw); box.addEventListener("toggle",()=>{ if(box.open) draw(); });
    box.append(sm,body); wrap.append(box); draw();
    setInterval(()=>{ if(box.open&&!LS.get("mnId",null)) draw(); },10*60000);
  }

  /* ---------- 画面に足すもの：保存の状態・取り込み ---------- */
  // 過去の日報（past-YYYYMMDD）と、乗務につながった日報が同じ日に2つあるときは、乗務につながった方を残す（12/3 パールさん「同じ日が二件づつある」）
  function repDates(){ const ds=new Set(); Object.values(store).forEach(s=>{ if(!s||!s.d||s.c!=="reports"||s.i==="settings"||String(s.i).startsWith("past-")) return;
      let d=/^\d{4}-\d{2}-\d{2}$/.test(String(s.d.date||""))?s.d.date:null;
      if(!d){ const sh=store["shifts/"+s.i]; if(sh&&sh.d&&sh.d.start){ const t=new Date(sh.d.start); d=t.getFullYear()+"-"+String(t.getMonth()+1).padStart(2,"0")+"-"+String(t.getDate()).padStart(2,"0"); } }
      if(d) ds.add(d); }); return ds; }
  function pastDedup(){ const ds=repDates(); let n=0; Object.values(store).forEach(s=>{ if(s&&s.d&&s.c==="reports"&&String(s.i).startsWith("past-")&&ds.has(String(s.d.date))){ write("reports",s.i,null); n++; } }); if(n) refreshAfter(); return n; }
  function importFile(file){
    const rd=new FileReader();
    rd.onload=()=>{
      let j; try{ j=JSON.parse(rd.result); }catch(e){ alert("ファイルを読めませんでした"); return; }
      const docs=Array.isArray(j.docs)?j.docs:[];
      let n=0;
      docs.forEach(x=>{ if(!x||!x.c||!x.i) return;
        const k=x.c+"/"+x.i; if(store[k]&&store[k].d) return; if(x.c==="reports"&&String(x.i).startsWith("past-")&&x.d&&repDates().has(String(x.d.date))) return; write(x.c,x.i,x.d); n++; });
      mergeShifts(); alert(n+"件 取り込みました"); refreshAfter();
    };
    rd.readAsText(file);
  }
  document.addEventListener("DOMContentLoaded",()=>{
    const head=document.querySelector("header");
    if(head){ const s=document.createElement("span"); s.id="sync"; s.className="gps"; head.append(s); pill(); }
    const wrap=document.querySelector(".wrap");
    if(wrap){
      // マイページ（12/3 パールさん：みんなび本体と同じ形。右上の丸から開く。本体の並び：上の札（ID）→ 塊1（記録と答え）→ 塊2（つながり・データ・ご意見）→ 下（テスト版・規約））
      const ov=document.createElement("div"); ov.id="myPg"; ov.hidden=true; ov.style.cssText="position:fixed;inset:0;z-index:4500;background:var(--bg);overflow:auto;padding:12px 16px 40px;padding-top:calc(12px + max(var(--sat,0px),env(safe-area-inset-top,0px)))";
      const top=document.createElement("div"); top.style.cssText="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px";
      const tt=document.createElement("div"); tt.textContent=MN_HOST?"タクシーの設定":"マイページ"; tt.style.cssText="font-size:20px;font-weight:700";
      const cx=document.createElement("button"); cx.type="button"; cx.className="ghost"; cx.textContent="✕"; cx.setAttribute("aria-label","閉じる"); cx.style.cssText="width:48px;min-height:48px;font-size:22px;padding:0;border-radius:50%"; cx.addEventListener("click",()=>{ ov.hidden=true; });
      top.append(tt,cx);
      const blk=()=>{ const b=document.createElement("div"); b.style.cssText="background:var(--card,#1a2026);border:1px solid var(--line);border-radius:16px;padding:4px 14px;margin-top:12px"; return b; };
      const av=(px)=>{ const a=document.createElement("div"); a.style.cssText="width:"+px+"px;height:"+px+"px;border-radius:50%;border:2px solid #1a73e8;background:#eaf2ff;color:#1a73e8;font-weight:800;font-size:"+Math.round(px*.4)+"px;display:flex;align-items:center;justify-content:center;flex:0 0 auto;box-sizing:border-box"; return a; };
      const avTxt=()=>{ const id=LS.get("mnId",null); return id?String(id.mid).slice(0,2).toUpperCase():"👤"; };
      // 上の札
      const card=blk(); card.style.padding="14px";
      const cr=document.createElement("div"); cr.style.cssText="display:flex;align-items:center;gap:12px";
      const bigAv=av(56); const ci=document.createElement("div");
      const cid=document.createElement("div"); cid.style.cssText="font-size:18px;font-weight:700";
      const cnt=document.createElement("div"); cnt.style.cssText="font-size:15px;color:var(--muted);margin-top:2px";
      ci.append(cid,cnt); cr.append(bigAv,ci);
      const PGID=document.createElement("div"); PGID.style.cssText="margin-top:6px";   // みんなびIDとつなぐ
      card.append(cr,PGID);
      const cardDraw=()=>{ const id=LS.get("mnId",null); bigAv.textContent=avTxt(); cid.textContent=id?"みんなびID "+String(id.mid).slice(0,6).toUpperCase()+(MN_HOST?"（みんなびと同じ）":""):MN_HOST?"みんなびID：つないでいます…":"みんなびID：まだつないでいません";
        const sh=new Set(), rp=new Set(); Object.values(store).forEach(x=>{ if(!x||!x.d) return; if(x.c==="events"&&x.d.shift) sh.add(x.d.shift); if(x.c==="reports"&&x.i!=="settings"&&x.d.date) rp.add(x.d.shift||x.i); });
        rp.forEach(v=>sh.add(v)); cnt.textContent="これまでの乗務 "+sh.size+"回（日報を含む）"; };
      const row=(label,sub,fn,href)=>{ const r=document.createElement(href?"a":"button"); if(href){ r.href=href; r.target="_blank"; r.rel="noopener"; } else r.type="button";
        r.style.cssText="display:flex;flex-direction:column;align-items:flex-start;justify-content:center;width:100%;box-sizing:border-box;min-height:60px;padding:8px 2px;background:transparent;border:0;border-bottom:1px solid var(--line);color:var(--fg);text-align:left;text-decoration:none;font-size:18px;cursor:pointer;border-radius:0";
        r.append(label); if(sub){ const s2=document.createElement("span"); s2.textContent=sub; s2.style.cssText="font-size:14px;color:var(--muted);margin-top:2px"; r.append(s2); }
        if(fn) r.addEventListener("click",()=>{ ov.hidden=true; setTimeout(fn,0); }); return r; };
      const LIST=blk();   // 塊1：記録と答え
      if(typeof window.setupOpen==="function") LIST.append(row("設定","会社・締め日・歩合・出番・目標",()=>window.setupOpen(false)));
      if(typeof window.rulesListOpen==="function") LIST.append(row("乗り場ルール・ライブカメラ","見る・書く",()=>window.rulesListOpen()));
      const B2=blk();   // 塊2：つながり・データ・ご意見
      if(!MN_HOST) B2.append(row("接続済みのアプリ","みんなび（寄り道と、得な所だけ高速）を開く",null,"https://minnavi.net/app/?from=driverapp_my"));
      const dh=document.createElement("div"); dh.textContent="データとプライバシー"; dh.style.cssText="font-size:18px;padding:14px 2px 2px";
      const PG=document.createElement("div"); PG.style.cssText="border-bottom:1px solid var(--line);padding-bottom:8px";   // 引き継ぎ・バックアップ
      B2.append(dh,PG);
      // 記録の番号（2台で同じなら、記録もそろう）。12/10 パールさん「iPhone で取り込んだのに、こっちでは統合できてない」：2台の番号を見比べられるように
      const DV=document.createElement("div"); DV.style.cssText="font-size:15px;color:var(--muted);padding:10px 2px;border-bottom:1px solid var(--line);line-height:1.5";
      const dvDraw=()=>{ const t=lastOk?new Date(lastOk):null; DV.textContent="記録の番号："+String(DEV||"なし").slice(-6).toUpperCase()+"　（ほかのスマホでも同じ番号なら、記録は1分ほどで両方に出ます）"+(t?"　最後に受け取った時刻 "+t.getHours()+":"+String(t.getMinutes()).padStart(2,"0"):"　まだ受け取れていません"); };
      dvDraw(); setInterval(()=>{ if(!ov.hidden) dvDraw(); },5000); B2.append(DV);
      if(typeof window.fbOpen==="function"&&!MN_HOST) B2.append(row("おかしい所・ご意見","気づいたことを送る",()=>window.fbOpen("マイページ")));
      const LEGAL=document.createElement("div"); LEGAL.style.cssText="margin-top:16px";
      const tag=document.createElement("div"); tag.textContent="テスト版・特許出願中"; tag.style.cssText="display:inline-block;font-size:14px;border:1px solid var(--line);border-radius:999px;padding:4px 10px;color:var(--muted)";
      const note=document.createElement("p"); note.className="note"; note.style.fontSize="14px"; note.textContent="運転中は操作しないでください。答えは記録からの目安で、売上を約束するものではありません。";
      LEGAL.append(tag,note,row("プライバシーポリシー","",null,"https://aiflexnavi-hash.github.io/drive-log/privacy.html"));
      // みんなびの中では、ID の札はみんなびのマイページにある。ここは「タクシーの設定」だけ（12/8 パールさん「みんなびマイページとの差がある。本来同じもの」）
      if(MN_HOST){ card.style.display="none"; tag.style.display="none"; }
      ov.append(top,card,LIST,B2,LEGAL); document.body.append(ov);
      // 右上の丸（本体と同じ：直径40px・青い枠）
      const me=document.createElement("button"); me.type="button"; me.id="myBtn"; me.setAttribute("aria-label","マイページ");
      me.style.cssText="position:absolute;top:2px;right:0;width:40px;height:40px;min-height:40px;max-height:40px;border-radius:50%;border:2px solid #1a73e8;background:#eaf2ff;color:#1a73e8;font-weight:800;font-size:15px;padding:0;display:flex;align-items:center;justify-content:center";
      const meTxt=()=>{ me.textContent=avTxt(); cardDraw(); };
      meTxt(); mnUi.add(meTxt); me.addEventListener("click",()=>{ if(MN_HOST){ try{ localStorage.setItem("minnavi.app.lastMode","map"); }catch(e){} location.href="/app/?from=taxi#me"; return; } cardDraw(); ov.hidden=false; ov.scrollTop=0; });
      if(MN_HOST&&location.hash==="#taxiset"){ history.replaceState(null,"",location.pathname+location.search); setTimeout(()=>{ cardDraw(); ov.hidden=false; },300); }
      // みんなびのマイページ「同僚に紹介する」から来たとき（/driver/app/#ref）：設定が読めてから紹介の画面を開く（読む前だと別のコードを作ってしまう）
      // マイページ「仲間」から来たとき（/driver/app/#nakama）：仲間の画面を開く
      // #nakama&find=名前：みんなびのプロフィール（乗務員どうし）から来たとき。🔍探す にその名前を入れて出す（12/12）
      if(/^#nakama(&|$)/.test(location.hash)){ const fq=(()=>{ const m=/[#&]find=([^&]*)/.exec(location.hash); try{ return m?decodeURIComponent(m[1]).trim().slice(0,12):""; }catch(e){ return ""; } })(); history.replaceState(null,"",location.pathname+location.search); let k=0; const w=setInterval(()=>{ if(++k>40){ clearInterval(w); return; } try{ if(typeof nakamaOpen==="function"&&S.db&&G.set&&txOk()){ clearInterval(w); const o=document.getElementById("nakamaOv"); if(o) o.remove(); nakamaOpen(fq?"fi":undefined,fq||undefined); } }catch(e){} },300); }
      if(location.hash==="#ref"){ history.replaceState(null,"",location.pathname+location.search); let k=0; const w=setInterval(()=>{ if(++k>40){ clearInterval(w); return; } try{ if(typeof refOpen==="function"&&S.db&&G.set&&txOk()){ clearInterval(w); refOpen(); } }catch(e){} },300); }
      if(head){ head.style.position="relative"; head.style.paddingRight="52px"; head.append(me); }
      window.myPageOpen=()=>{ ov.hidden=false; };
      const box=document.createElement("details"); box.style.cssText="margin-top:8px;font-size:17px";
      const sm=document.createElement("summary"); sm.textContent="記録の取り込み"; sm.style.cssText="min-height:44px;display:flex;align-items:center;cursor:pointer;color:var(--muted)";
      const p=document.createElement("p"); p.className="note"; p.style.fontSize="17px"; p.textContent="Claude 内のアプリから書き出したファイル（.json）を選ぶと、記録と日報をこちらに移します。同じものは二重に入りません。";
      const f=document.createElement("input"); f.type="file"; f.accept=".json,application/json"; f.style.fontSize="17px";
      f.addEventListener("change",()=>{ if(f.files[0]) importFile(f.files[0]); f.value=""; });
      if(!TESTER){ box.append(sm,p,f); PG.append(box); }
      // バックアップ：スマホの中の記録を1つのファイルに保存／そのファイルから戻す（機種変更・アンインストール前の備え）
      { const bk=document.createElement("details"); bk.style.cssText="margin-top:8px;font-size:17px";
        const bs=document.createElement("summary"); bs.textContent="記録のバックアップ（保存・戻す）"; bs.style.cssText="min-height:44px;display:flex;align-items:center;cursor:pointer;color:var(--muted)";
        const bp=document.createElement("p"); bp.className="note"; bp.style.fontSize="17px"; bp.textContent="記録はこのスマホの中にあります。アプリを消す（アンインストール）と記録も消えます。アプリの更新では消えません。念のため、ときどき「バックアップを保存」で Google ドライブなどに保存しておくと安心です。戻すときは、そのファイルを選びます（同じ記録は二重に入りません）。";
        const sv=document.createElement("button"); sv.type="button"; sv.textContent="バックアップを保存"; sv.style.cssText="width:100%;min-height:56px;font-size:18px;margin:6px 0";
        sv.addEventListener("click",async()=>{ const docs=Object.values(store).filter(x=>x&&x.d).map(x=>({c:x.c,i:x.i,d:x.d}));
          const d=new Date(), ymd=d.getFullYear()+String(d.getMonth()+1).padStart(2,"0")+String(d.getDate()).padStart(2,"0")+"-"+String(d.getHours()).padStart(2,"0")+String(d.getMinutes()).padStart(2,"0");
          const blob=new Blob([JSON.stringify({kind:"drive-log-backup",v:1,at:Date.now(),docs})],{type:"application/json"});
          await downloads.save({filename:"乗務記録バックアップ-"+ymd+".json",data:blob}); });
        const bl=document.createElement("div"); bl.className="note"; bl.style.cssText="font-size:16px;margin-top:8px"; bl.textContent="バックアップから戻す：";
        const bf=document.createElement("input"); bf.type="file"; bf.accept=".json,application/json"; bf.style.fontSize="17px";
        bf.addEventListener("change",()=>{ if(bf.files[0]) importFile(bf.files[0]); bf.value=""; });
        bk.append(bs,bp,sv,bl,bf); PG.append(bk); }
      // 別の端末で同じ記録を使う：この端末の「引き継ぎコード」を別の端末に入れると、同じ保存先を使う（登録・パスワードなし）
      if(API&&(!TESTER||DEV)){ const hk=document.createElement("details"); hk.style.cssText="margin-top:8px;font-size:17px";
        const hs=document.createElement("summary"); hs.textContent="別の端末で同じ記録を使う（引き継ぎコード）"; hs.style.cssText="min-height:44px;display:flex;align-items:center;cursor:pointer;color:var(--muted)";
        const fmt=c=>String(c).match(/.{1,4}/g).join("-");
        const hp=document.createElement("p"); hp.className="note"; hp.style.fontSize="17px"; hp.textContent="この端末の引き継ぎコードです。機種変更したときや、スマホとパソコンの両方で使うときは、もう一方の端末でこのコードを入れてください。記録と日報がそちらにも出ます（走った道の線は、記録した端末だけです）。このコードを知っている人はあなたの記録を見られるので、人に教えないでください。";
        const hc=document.createElement("div"); hc.textContent=DEV?fmt(DEV):""; hc.style.cssText="font-size:20px;font-weight:700;letter-spacing:.04em;word-break:break-all;margin:6px 0;user-select:all";
        const cp=document.createElement("button"); cp.type="button"; cp.className="ghost"; cp.textContent="コードをコピー"; cp.style.cssText="width:100%;min-height:48px;font-size:17px";
        cp.addEventListener("click",async()=>{ try{ await navigator.clipboard.writeText(fmt(DEV)); cp.textContent="✓ コピーしました"; }catch(e){ cp.textContent="長押しで選んでコピーしてください"; } setTimeout(()=>cp.textContent="コードをコピー",3000); });
        /* みんなびへ移るとき：このコードを、みんなびのタクシーの画面の「④ 前のドライバーアプリから引き継ぐ」に貼る（12/9） */
        const mv=document.createElement("a"); mv.href="https://minnavi.net/driver/move/"; mv.target="_blank"; mv.rel="noopener"; mv.textContent="みんなびへ移るときは、このコードを貼ります（画像つきの手順）"; mv.style.cssText="display:block;min-height:44px;line-height:1.4;padding:10px 0;font-size:17px";
        const hl=document.createElement("div"); hl.className="note"; hl.style.cssText="font-size:16px;margin-top:12px"; hl.textContent="ほかの端末のコードを入れる（この端末の記録も、そちらにまとめます）：";
        const hi=document.createElement("input"); hi.type="text"; hi.autocapitalize="off"; hi.autocomplete="off"; hi.spellcheck=false; hi.placeholder="xxxx-xxxx-xxxx-…"; hi.style.cssText="width:100%;box-sizing:border-box;font-size:18px;padding:8px;margin:4px 0;background:var(--bg);color:var(--fg);border:1px solid var(--line);border-radius:8px";
        const he=document.createElement("div"); he.style.cssText="font-size:16px;color:var(--warn,#ffb74d)";
        const go=document.createElement("button"); go.type="button"; go.textContent="このコードの記録をこの端末で使う"; go.style.cssText="width:100%;min-height:52px;font-size:17px";
        let armed=false;
        go.addEventListener("click",()=>{ const c=hi.value.toLowerCase().replace(/[^a-z0-9]/g,"");
          if(!/^[a-z0-9]{8,32}$/.test(c)){ he.textContent="コードが正しくありません。もう一度確かめてください。"; return; }
          if(c===DEV){ he.textContent="この端末のコードです。もう一方の端末のコードを入れてください。"; return; }
          if(!armed){ armed=true; he.textContent="この端末の記録も、そのコードの記録にまとめます。よければもう一度押してください。"; go.textContent="まとめて使う（もう一度押す）"; return; }
          LS.set("devPrev",DEV); LS.set("dev",c); if(!TESTER) LS.set("cfg",null); queue=Object.keys(store); save(); location.reload(); });
        if(TESTER) hk.append(hs,hp,hc,cp,mv,hl,hi,go,he); else hk.append(hs,hl,hi,go,he); PG.append(hk); }
      try{ if(window.crypto&&crypto.subtle&&!MN_HOST) mnMount(PGID); }catch(e){}
      if(TESTER&&window.TesterUI) window.TesterUI.mount(wrap,{write,store,DEV});
      { const v=document.createElement("div"); v.className="note"; v.style.cssText="font-size:15px;margin-top:12px;text-align:center"; const C=window.APP_CFG||{}; v.textContent=NATIVE?"アプリの版："+(C.ver||"?"):"ブラウザ版（いつも最新）"; if(!MN_HOST) PG.append(v); }
      // リンクだけで開いた人：記録はこのスマホ（ブラウザ）の中だけに保存して使ってもらう
      if(!API&&!TESTER&&!LS.get("localOk",false)){ const w=document.createElement("div"); w.className="note"; w.style.cssText="font-size:17px;border:1px solid var(--line);border-radius:10px;padding:10px 12px;margin-bottom:10px";
        w.textContent="お試し版です。記録はこのスマホの中だけに保存されます（地名を出すため、位置だけを国土地理院に問い合わせます。だれの記録かは送りません）。ブラウザの「ホーム画面に追加」で開くと消えにくくなります。ときどき下の「記録のバックアップ」で保存してください。";
        const ok=document.createElement("button"); ok.type="button"; ok.className="ghost"; ok.textContent="わかった"; ok.style.cssText="display:block;margin-top:8px;min-height:44px"; ok.addEventListener("click",()=>{ LS.set("localOk",true); w.remove(); });
        w.append(ok); wrap.prepend(w); }
    }
    if("serviceWorker" in navigator){ /* なし：常に最新を読む */ }
  });
  try{ if(reportsRehome()) save(); }catch(e){}
  pull().then(sync);
  if(!API) setTimeout(()=>{ try{ pastDedup(); }catch(e){} },3000);
  hit("open");
  setInterval(()=>{ pull().then(sync); },60000);
  window.addEventListener("online",()=>{ pull().then(sync); });
  document.addEventListener("visibilitychange",()=>{ if(document.visibilityState==="visible") pull().then(sync); });
})();
