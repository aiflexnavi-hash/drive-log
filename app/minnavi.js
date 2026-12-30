/* みんなびアプリの中で開いたときだけ：みんなびの「タクシー」の画面として見せる（12/7 パールさん「アプリは一本化」
   「元のドライバーをリンクして開かせただけにしか見えない」「みんなびに戻れない」）。
   - 下の帯はみんなびと同じ「🗺️ 地図／🔖 保存済み／🚕 タクシー」。今いるのはタクシー
   - タクシーの中の画面（ホーム・乗務・入庫・カレンダー・分析）は上のタブに
   - 上はみんなびと同じ「み」の丸と 👤。スマホの上の帯（時計など）と重ならないようにする
   - 色は昼はみんなびと同じ明るい色、夜（18時〜6時）は暗い色 */
"use strict";
(function(){
  if(!/(^|\.)minnavi\.net$/.test(location.hostname)&&!window.MINNAVI_TEST) return;
  try{ localStorage.setItem("minnavi.app.lastMode","taxi"); }catch(e){}
  document.documentElement.classList.add("in-minnavi"); if(/Android/i.test(navigator.userAgent)) document.documentElement.classList.add("android");
  // 色：昼はみんなびの地図と同じ明るい色、夜（18時〜6時）は車内で眩しくない暗い色（元のドライバーと同じ）
  const tone=()=>{ const h=new Date().getHours(); document.documentElement.classList.toggle("day",h>=6&&h<18); }; tone(); setInterval(tone,5*60000);
  const css=`
html.in-minnavi.day{--bg:#e8f4fc;--panel:#ffffff;--line:#d3e2ee;--fg:#1c2b3a;--muted:#3d5063;--sunc:#b3261e;--satc:#1a56c4;--okt:#14673f;--badt:#b3261e;color-scheme:light}
html.in-minnavi.day .tabs button.on{background:#1c2b3a;color:#fff}
html.in-minnavi body{padding-top:calc(8px + env(safe-area-inset-top,0px));padding-bottom:calc(92px + env(safe-area-inset-bottom,0px))}
/* 日差しの下・運転中でも読める（12/19 パールさん「色が見にくくて読めない」「バッテリーがわからん」）：
   ・うす色の字（補足・ラベル）を濃く、小さい字を少し大きく　・リンクは青の太字　・金額のぼかしは変えない */
html.in-minnavi .yentip{font-size:14px;color:var(--fg)}
html.in-minnavi .sub{font-size:13px}
html.in-minnavi .stat span{color:var(--fg);opacity:.85}
html.in-minnavi.day #goal .bar{background:#b8c9d9;height:16px}
html.in-minnavi.day #goal .bar i{background:#1b7a4e}
html.in-minnavi.day a:not(.lg):not(#mnNav a){color:#0b4ea2;font-weight:700}
html.in-minnavi #verBar{display:none!important}
html.in-minnavi .tbar.trial{display:none}
/* スマホ上の時計の帯の下に、ずらした中身が透けて重ならないように（12/8 パールさん） */
html.in-minnavi body::before{content:"";position:fixed;left:0;right:0;top:0;height:env(safe-area-inset-top,0px);background:var(--bg);z-index:3900;pointer-events:none}
/* Android は上の帯（時計・電池）の字が白で、昼の明るい色だと電池の％が見えなかった（12/19 パールさん「バッテリーがわからん」）。昼も帯だけ濃い色にして白い字を読めるようにする（iPhone は字が自動で黒/白になるので触らない） */
html.in-minnavi.day.android body::before{background:#1c2b3a}
#mnTop{display:flex;align-items:center;gap:10px;background:var(--panel);border:1px solid var(--line);border-radius:999px;padding:6px 6px 6px 6px;margin-bottom:2px}
#mnTop .lg{width:44px;height:44px;border-radius:50%;background:#ff5a5f;color:#fff;font-weight:800;font-size:22px;display:flex;align-items:center;justify-content:center;flex:none;text-decoration:none}
#mnTop .tt{flex:1;font-size:19px;font-weight:700;color:var(--fg)}
#mnTop .tt small{display:block;font-size:12px;font-weight:500;color:var(--muted)}
html.in-minnavi .tabs{position:sticky;top:calc(env(safe-area-inset-top,0px));bottom:auto;z-index:55;border-top:0;border-bottom:1px solid var(--line);padding:6px 0;margin:0 calc(-1 * max(16px,env(safe-area-inset-left,0px)));padding-left:max(10px,env(safe-area-inset-left,0px));padding-right:max(10px,env(safe-area-inset-right,0px));display:flex;gap:6px;overflow-x:auto;scrollbar-width:none}
html.in-minnavi .tabs::-webkit-scrollbar{display:none}
html.in-minnavi .tabs button{min-height:44px;flex:1 1 auto;border-radius:999px;padding:0 8px;font-size:15px;letter-spacing:0;border:1px solid var(--line)}
html.in-minnavi .tabs button.on{border-color:var(--fg)}
#mnNav{position:fixed;left:0;right:0;bottom:0;z-index:58;display:grid;grid-template-columns:repeat(3,1fr);background:var(--panel);border-top:1px solid var(--line);padding:6px 6px calc(6px + env(safe-area-inset-bottom,0px))}
#mnNav a{display:flex;flex-direction:column;align-items:center;gap:2px;min-height:60px;justify-content:center;color:var(--muted);text-decoration:none;font-size:14px;font-weight:700}
#mnNav a .ic{font-size:22px;line-height:32px;width:64px;text-align:center;border-radius:16px}
#mnNav a.on{color:var(--fg)} #mnNav a.on .ic{background:rgba(127,212,255,.18)}
html.in-minnavi #toast{bottom:calc(96px + env(safe-area-inset-bottom,0px))}
html.in-minnavi #fbFloat{bottom:calc(150px + env(safe-area-inset-bottom,0px))!important}`;
  // 地図へ行く前に、自分の乗車地を書き出してから行く（12/9 パールさん「配車データが反映されてない」：開いてすぐ地図へ行くと、まだ書けていなかった）。待つのは最大2.5秒
  const toMap=(hash)=>{ try{ localStorage.setItem("minnavi.app.lastMode","map"); }catch(e){} const go=()=>{ location.href="/app/?from=taxi"+(hash||""); };
    let w=null; try{ if(typeof myData==="function"&&typeof S!=="undefined"&&S.db) w=myData(true); }catch(e){}
    if(!w) return go(); Promise.race([w,new Promise(r=>setTimeout(r,2500))]).catch(()=>{}).then(go); };
  function add(){ const wrap=document.querySelector(".wrap"), tabs=document.getElementById("tabs"); if(!wrap||!tabs||document.getElementById("mnNav")) return;
    document.head.append(Object.assign(document.createElement("style"),{textContent:css}));
    // 上：み の丸（押すと地図）＋「タクシー」＋右に 👤（元の右上の丸をそのまま使う）
    const top=document.createElement("div"); top.id="mnTop";
    const lg=document.createElement("a"); lg.className="lg"; lg.href="/app/?from=taxi"; lg.textContent="み"; lg.setAttribute("aria-label","みんなびの地図へ"); lg.onclick=e=>{ e.preventDefault(); toMap(); };
    const tt=document.createElement("div"); tt.className="tt"; tt.innerHTML="タクシー<small>みんなび・仕事で使う</small>";
    top.append(lg,tt); const me=document.getElementById("myBtn"); if(me){ me.style.position="static"; top.append(me); }
    wrap.prepend(top);
    // タクシーの中の画面は上のタブに（みんなびの下の帯と二段にしない）
    top.after(tabs);
    // 下：みんなびと同じ帯
    const nav=document.createElement("nav"); nav.id="mnNav"; nav.setAttribute("aria-label","みんなび");
    const item=(ic,lb,on,fn)=>{ const a=document.createElement("a"); a.href="#"; a.className=on?"on":""; a.innerHTML='<span class="ic">'+ic+'</span>'+lb; a.onclick=e=>{ e.preventDefault(); fn&&fn(); }; return a; };
    nav.append(item("🗺️","地図",false,()=>toMap()),item("🔖","保存済み",false,()=>toMap("#saved")),item("🚕","タクシー",true,()=>{ const h=document.querySelector('#tabs button[data-v="home"]'); if(h) h.click(); scrollTo(0,0); }));
    document.body.append(nav);
    // 「お試し版 利用ID」の帯はみんなびの中では出さない（ID は設定で見られる）
    document.querySelectorAll(".tbar").forEach(b=>{ if(/^お試し版/.test(b.textContent.trim())) b.classList.add("trial"); });
    const old=document.getElementById("toMap"); if(old) old.remove(); }
  if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",add); else add();
  setTimeout(add,1500);
  setTimeout(()=>document.querySelectorAll(".tbar").forEach(b=>{ if(/^お試し版/.test(b.textContent.trim())) b.classList.add("trial"); }),2000);
})();
