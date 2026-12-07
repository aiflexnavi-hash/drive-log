/* 写真の文字をスマホの中で読む（Android アプリで config.ocr が true のときだけ入る）。
   Google の ML Kit を使う（ドライバー版は部品をアプリに同梱、みんなびアプリは Google のサービスから使う）。写真も文字も外には送らない。使った回数で費用は増えない。
   画面側は window.OCR.read(写真ファイル) を呼ぶ。返すのは {text, lines:[{text,x,y,w,h}]}。 */
"use strict";
(function(){
  const P=window.Capacitor&&window.Capacitor.Plugins; const TR=P&&P.TextRecognition, FS=P&&P.Filesystem;
  if(!TR||!FS) return;
  // 大きすぎる写真は縮める（長い辺 2200 まで）。向きはここで直す。
  async function shrink(file){ let src;
    try{ src=await createImageBitmap(file,{imageOrientation:"from-image"}); }
    catch(e){ src=await new Promise((ok,ng)=>{ const im=new Image(); im.onload=()=>ok(im); im.onerror=ng; im.src=URL.createObjectURL(file); }); }
    const w0=src.width, h0=src.height, k=Math.min(1,2200/Math.max(w0,h0)), c=document.createElement("canvas");
    c.width=Math.round(w0*k); c.height=Math.round(h0*k); c.getContext("2d").drawImage(src,0,0,c.width,c.height);
    return c.toDataURL("image/jpeg",0.9).split(",")[1]; }
  window.OCR={ async read(file){ const name="ocr-"+Date.now()+".jpg"; const data=await shrink(file);
    const w=await FS.writeFile({path:name,data,directory:"CACHE"});
    // みんなびアプリでは読み取りの部品をアプリに入れず、スマホの Google のサービスから使う（12/7 パールさん「端末の容量を考えたら小さい方がええ」）。
    // 最初の1回だけ、部品をスマホが取ってくるまで読めないので、少し待って読み直す（最大 約1分）
    const run=async()=>{ for(let i=0;;i++){ try{ return await TR.processImage({path:w.uri,script:"JAPANESE"}); }
      catch(e){ const m=String(e&&(e.message||e)||""); if(i>=14||!/download|UNAVAILABLE|optional module|not available|未/i.test(m)) throw e;
        if(i===0) try{ window.toast&&window.toast("初回だけ、読み取りの準備をしています（数十秒）…"); }catch(x){}
        await new Promise(ok=>setTimeout(ok,4000)); } } };
    try{ const r=await run(); const lines=[];
      (r.blocks||[]).forEach(b=>(b.lines||[]).forEach(l=>{ const bb=l.boundingBox||{}; lines.push({text:l.text||"",x:bb.left||0,y:bb.top||0,w:(bb.right-bb.left)||0,h:(bb.bottom-bb.top)||0}); }));
      return {text:r.text||"",lines}; }
    finally{ FS.deleteFile({path:name,directory:"CACHE"}).catch(()=>{}); } } };
})();
