/* テスター版だけに入る画面：最初の同意・テスターID・終了時アンケート */
"use strict";
window.TesterUI=(function(){
  const LS={ get(k,d){ try{ const v=localStorage.getItem(k); return v==null?d:JSON.parse(v); }catch(e){ return d; } },
             set(k,v){ try{ localStorage.setItem(k,JSON.stringify(v)); }catch(e){} } };
  const C=window.APP_CFG||{};
  const SURVEY_FROM=C.surveyFrom||"2026-12-06";   // この日からアンケートを目立たせる
  const css=`.tq{position:fixed;inset:0;z-index:5000;background:rgba(0,0,0,.72);overflow:hidden;padding:calc(16px + env(safe-area-inset-top,0px)) 16px calc(16px + env(safe-area-inset-bottom,0px));display:flex;flex-direction:column}
html body:has(.tq) #fbFloat{z-index:5100!important;top:calc(10px + env(safe-area-inset-top,0px))!important;bottom:auto!important;right:10px!important}html body:has(.tq) #fbOv{z-index:5200!important}
.tq .bx{max-width:560px;width:100%;box-sizing:border-box;margin:auto;max-height:100%;overflow:auto;overscroll-behavior:contain;background:var(--panel,#1a2126);color:var(--fg,#eef2f4);border-radius:14px;padding:18px;font-size:17px;line-height:1.6}
.tq h2{font-size:20px;margin:0 0 10px}.tq p{margin:8px 0}.tq ul{padding-left:20px;margin:6px 0}
.tq label{display:flex;gap:10px;align-items:center;min-height:44px}
.tq .q{margin:16px 0 4px;font-weight:700}
.tq textarea{width:100%;min-height:76px;font-size:17px;border-radius:8px;padding:8px;box-sizing:border-box}
.tq button{min-height:52px;font-size:18px;border-radius:10px;padding:0 16px;width:100%;margin-top:14px;border:0;background:#2e8bff;color:#fff;font-weight:700}
.tq button.sub{background:transparent;color:inherit;border:1px solid #556}
.tq .err{color:#ff8a80}
.tbar{margin:10px 0;padding:12px;border:1px solid #2e8bff;border-radius:10px;font-size:17px}
.tbar button{min-height:48px;font-size:17px;border-radius:10px;padding:0 14px;border:0;background:#2e8bff;color:#fff;font-weight:700;margin-top:8px;width:100%}
.tbar small{opacity:.75}`;
  function el(t,a,...k){ const e=document.createElement(t); Object.assign(e,a||{}); k.forEach(x=>e.append(x)); return e; }
  function overlay(){ const o=el("div",{className:"tq"}); const b=el("div",{className:"bx"}); o.append(b); document.body.append(o); return [o,b]; }
  const shortId=d=>String(d||"").slice(-6).toUpperCase();
  // ブラウザのお試し版（一般の人）は「テスト版」と言わない。クラウドワークスのテスターは自分で切り替えるとアンケートが出る
  const isCW=()=>false; // クラウドワークスのテスターは0人（2026-11-27）なので、テスト版の表示とアンケートは出さない
  const idLab=()=>isCW()?"テスターID":"利用ID";

  function consent(ctx,done){
    const [o,b]=overlay();
    // みんなびの中（minnavi.net）では、みんなびの決まりに同意済み。タクシー機能で増える所だけを短く見せ、全文は「くわしく」に入れる（12/8 パールさん）
    const inMn=/(^|\.)minnavi\.net$|^localhost$/.test(location.hostname);   // localhost＝手元の試験
    let full=b;
    if(inMn){
      b.append(el("h2",{textContent:"タクシー機能を使う前に"}),
        el("p",{textContent:"みんなびの決まりに加えて、ここだけ確かめてください。"}),
        (()=>{ const u=el("ul"); [
          "乗車・降車・待機の時刻と場所、金額、日報の内容は、みんなびの改善と、個人が分からない形の統計に使います。",
          "お名前・車番は集めません。メモにお客様の情報は書かないでください。",
          "勤務先が記録を外に出すことを禁止しているなら、使わないでください。",
          "運転中は操作しないでください。"
        ].forEach(t=>u.append(el("li",{textContent:t}))); return u; })());
      full=el("details",{style:"margin:8px 0;font-size:15px;opacity:.85"}); full.append(el("summary",{textContent:"くわしく（全文）",style:"min-height:44px;line-height:44px"}));
      b.append(full);
      // ほかのスマホ・アプリでもう使っている人：Google で続けると、記録・設定・確かめ済みがそのまま入る（12/9 パールさん「ブラウザ版かできないな」）
      let saved=false; try{ saved=localStorage.getItem("minnavi.keySaved")==="1"; }catch(e){}
      if(!saved){ const g=el("div",{style:"margin:14px 0 4px;padding:12px 14px;border:2px solid #4285F4;border-radius:14px"});
        g.append(el("div",{textContent:"ほかのスマホ・アプリでもう使っている方",style:"font-weight:800;font-size:17px"}),
          el("div",{textContent:"同じ Google で続けると、記録・設定・確かめ済みがそのまま入ります。",style:"font-size:15px;opacity:.85;margin:4px 0 10px"}));
        const gb=el("button",{className:"sub",textContent:"Googleで続ける"}); gb.style.cssText="width:100%;min-height:52px;font-weight:800;background:#fff;color:#1f1f1f;border:1px solid #dadce0;border-radius:999px";
        gb.onclick=()=>{ location.href="/app/?then=taxi&login=google"; }; g.append(gb); b.append(g); }
    }
    full.append(el("h2",{textContent:isCW()?"テスト版のご利用にあたって":"ご利用にあたって",style:inMn?"display:none":""}),
      el("p",{textContent:isCW()?"このアプリはテスト版です。使う前に、次の内容をご確認ください。":inMn?"使う前に、次の内容をご確認ください。":"このアプリは無料のお試し版です。使う前に、次の内容をご確認ください。"}),
      (()=>{ const u=el("ul"); [
        "乗車・降車・待機などの時刻と位置、走った道、入力した金額、読み込んだ日報の内容（日付・営収・乗車ごとの時刻・場所・金額）は、開発者に送られます。アプリの改善、個人が分からない形の統計、地図・案内サービス「みんなび」の開発（AI の学習を含む）に使います。",
        "出した情報（乗り場の台数・混み具合・通りがかりの報告など）は、個人が分からない形で、ほかの乗務員の画面にも出ます。乗った・降りた・乗り場にいる、などの自動の記録も、みんなで出し合うために送られます。これは、このアプリを使う条件です。出したくないときは、使わないでください。",
        "お名前・車番は集めません。所属の会社名・営業所を入れると、営業区域が表示され、同じ会社の人の設定も簡単になります。会社や地域ごとの統計にも使います（ほかの利用者に会社名と記録を結びつけて見せることはしません）。",
        "位置情報を送りたくないときは、スマホの設定でこのアプリの位置情報の許可を外してください。時刻と金額の記録はそのまま使えます。",
        "メモ欄などに、お客様の情報（名前・電話・行き先の住所）は書かないでください。",
        "勤務先の決まりで、記録をアプリに残すことや外部に送ることが禁止されている場合は、使わないでください。",
        "運転中は操作しないでください。停車中に操作してください。",
        isCW()?"記録の削除を希望される場合は、テスターIDを添えてお知らせください（クラウドワークスのテスターの方はそのメッセージで）。":"記録の削除を希望される場合は、利用IDを添えて info@minnavi.net へお知らせください。"
      ].forEach(t=>u.append(el("li",{textContent:t}))); return u; })(),
      el("p",{textContent:"あなたの"+idLab()+"："+shortId(ctx.DEV)}));
    const ok=el("button",{textContent:"同意して始める"});
    ok.onclick=()=>{ LS.set("consent",{v:4,at:Date.now()}); try{ ctx.write("consent",ctx.DEV,{v:4,at:Date.now(),app:C.ver||""}); }catch(e){} o.remove(); done&&done(); };
    b.append(ok);
    if(inMn){ const bk=el("button",{className:"sub",textContent:"戻る（みんなびの地図へ）"}); bk.onclick=()=>{ try{ localStorage.setItem("minnavi.app.lastMode","map"); }catch(e){} location.href="/app/?from=taxi"; }; b.append(bk); }
  }

  const Q=[
    {k:"shift",t:"ふだんの勤務の形",o:["日勤","夜勤","隔日勤務","その他"]},
    {k:"area",t:"主に走っている地域（例：大阪市内、神戸市、名古屋市など）",free:1,short:1},
    {k:"days",t:"テスト期間中、このアプリを使った乗務の回数",o:["0回","1〜2回","3〜5回","6回以上"]},
    {k:"sat",t:"全体の満足度",o:["5（とても良い）","4","3","2","1（良くない）"]},
    {k:"best",t:"いちばん役に立った機能（いくつでも）",multi:1,o:["目標と進み具合","今月度の累計と足切りまでの残り","金額をぼかす表示","自分の稼げる時間帯・曜日・乗車地","乗車地図","走った道の再生","付け待ち・乗り場の記録","降車ワンタップ","特になし"]},
    {k:"bad",t:"使いにくかったところ・困ったこと",free:1},
    {k:"want",t:"あったらいいと思う機能",free:1},
    {k:"other",t:"ふだん使っている乗務記録・売上管理のアプリ（いくつでも）",multi:1,o:["タクシーボード","会社の仕組みだけ","紙やメモ","使っていない","その他"]},
    {k:"keep",t:"無料なら、この先も使い続けたいですか",o:["使いたい","たぶん使う","使わない"]},
    {k:"pay",t:"お金を払ってでも欲しい機能があれば、その機能と、月いくらまでなら払うか",free:1},
    {k:"battery",t:"電池の減り・動きの重さ",o:["気にならない","少し気になる","かなり気になる"]},
    {k:"bug",t:"動かなかった・おかしかったところ（いつ、何をしたときか）",free:1},
    {k:"news",t:"正式版が出たときの案内を受け取りたいですか",o:["受け取りたい","いらない"]}
  ];
  function survey(ctx,done){
    const prev=LS.get("survey",null);
    const [o,b]=overlay();
    b.append(el("h2",{textContent:"テスト終了アンケート（約10分）"}),
      el("p",{textContent:"テスターID："+shortId(ctx.DEV)+"（クラウドワークスの納品メッセージにも書いてください）"}));
    const inputs={};
    Q.forEach((q,n)=>{
      b.append(el("div",{className:"q",textContent:(n+1)+". "+q.t}));
      if(q.free){ const ta=el("textarea"); if(q.short) ta.style.minHeight="48px"; ta.value=prev&&prev[q.k]||""; inputs[q.k]=()=>ta.value.trim(); b.append(ta); return; }
      const name="tq_"+q.k, boxes=[];
      q.o.forEach(v=>{ const i=el("input",{type:q.multi?"checkbox":"radio",name,value:v}); const pv=prev&&prev[q.k]; if(pv&&(Array.isArray(pv)?pv.includes(v):pv===v)) i.checked=true; boxes.push(i); b.append(el("label",{},i,v)); });
      inputs[q.k]=()=>q.multi?boxes.filter(i=>i.checked).map(i=>i.value):((boxes.find(i=>i.checked)||{}).value||"");
    });
    const err=el("p",{className:"err"});
    const send=el("button",{textContent:"送る"}), later=el("button",{className:"sub",textContent:"あとで"});
    send.onclick=()=>{
      const a={}; Q.forEach(q=>a[q.k]=inputs[q.k]());
      const miss=Q.filter(q=>!q.free&&(Array.isArray(a[q.k])?!a[q.k].length:!a[q.k])).map(q=>Q.indexOf(q)+1);
      if(miss.length){ err.textContent="選んでいない質問があります："+miss.join("、")+" 番"; return; }
      a.at=Date.now(); a.app=C.ver||""; LS.set("survey",a);
      try{ ctx.write("survey",ctx.DEV,a); }catch(e){}
      o.remove(); done&&done(true);
      alert("ありがとうございました。電波があるときに自動で送られます。");
    };
    later.onclick=()=>{ o.remove(); done&&done(false); };
    b.append(err,send,later);
  }

  function mount(wrap,ctx){
    document.head.append(el("style",{textContent:css}));
    const bar=el("div",{className:"tbar"});
    const draw=()=>{
      bar.textContent="";
      const done=!!LS.get("survey",null), due=new Date().toISOString().slice(0,10)>=SURVEY_FROM;
      if(!isCW()){ bar.append(el("div",{textContent:"お試し版　利用ID："+shortId(ctx.DEV)}));
        bar.style.borderColor="#556"; return; }
      bar.append(el("div",{textContent:"テスト版　テスターID："+shortId(ctx.DEV)}));
      if(done) bar.append(el("small",{textContent:"アンケートは送信済みです（直して送り直すこともできます）"}));
      else bar.append(el("small",{textContent:due?"テスト終了アンケートをお願いします（約10分）":"テストの最後にアンケートをお願いします（"+SURVEY_FROM.slice(5).replace("-","/")+" から）"}));
      const btn=el("button",{textContent:done?"アンケートを直す":"アンケートに答える"}); btn.onclick=()=>survey(ctx,draw);
      if(done||due) bar.append(btn);
      if(due&&!done) bar.style.borderColor="#ffb300";
    };
    draw(); wrap.prepend(bar);
    { const cs=LS.get("consent",null); if(!cs||(cs.v||1)<4) consent(ctx); }
  }
  return {mount};
})();
