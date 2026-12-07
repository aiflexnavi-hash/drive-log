/* みんなびアプリの中で開いたときだけ：上に「🗺️ 地図」ボタン（みんなびの地図の画面に戻る）。12/7 パールさん「アプリは一本化」 */
"use strict";
(function(){
  if(!/(^|\.)minnavi\.net$/.test(location.hostname)&&!window.MINNAVI_TEST) return;
  try{ localStorage.setItem("minnavi.app.lastMode","taxi"); }catch(e){}
  function add(){ const h=document.querySelector(".wrap > header"); if(!h||document.getElementById("toMap")) return;
    const a=document.createElement("a"); a.id="toMap"; a.href="/app/?from=taxi"; a.textContent="🗺️";
    a.setAttribute("aria-label","みんなびの地図に戻る"); a.title="地図に戻る";
    // 右上の丸（マイページ）の左に、同じ大きさの丸で並べる
    a.style.cssText="position:absolute;top:2px;right:50px;width:40px;height:40px;border-radius:50%;border:2px solid var(--line);background:var(--panel);display:flex;align-items:center;justify-content:center;font-size:20px;text-decoration:none";
    a.addEventListener("click",()=>{ try{ localStorage.setItem("minnavi.app.lastMode","map"); }catch(e){} });
    if(getComputedStyle(h).position==="static") h.style.position="relative";
    h.style.paddingRight="100px"; h.append(a); }
  if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",add); else add();
  setTimeout(add,1500);
})();
