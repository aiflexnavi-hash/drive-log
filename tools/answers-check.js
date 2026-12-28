// 「どこ行く？」「粘る？」「乗り場の回転」の答えが、実際の日報と合っているかを確かめる（12/28 パールさんの日報34乗務）
// 使い方: node tools/answers-check.js [日報のフォルダ]   （index.html の answersCalc をそのまま取り出して使う）
// 日報の行は会社のデータなのでリポジトリには入れない。フォルダが無ければ、計算の単体試験だけ行う
// 方法: 1乗務ずつ外して、ほかの乗務だけで答えを出し、外した乗務の実際と比べる（そのときまでに見ていない日で確かめる）
const fs=require("fs"), path=require("path"), vm=require("vm");
process.env.TZ="Asia/Tokyo";
const html=fs.readFileSync(process.env.ANS_INDEX||path.join(__dirname,"..","index.html"),"utf8").split("\n");
const find=p=>html.findIndex(l=>l.startsWith(p));
const src=[ ...html.slice(find("const HOL={}"),find("function jpHol(k)")+1), html[find("const ymd=x=>")], ...html.slice(find("function dayKind(date)"),find("function dayKind(date)")+3),
  ...html.slice(find("function kmBetween"),find("function kmBetween")+1), ...html.slice(find("// 乗車地の名前から"),find("/* ---------- 駅の着")) ].join("\n");
const ctx={Date,Math,String,Number,Object,Array,JSON}; vm.createContext(ctx); vm.runInContext(src+";this.answersCalc=answersCalc;this.dayKind=dayKind;this.areaOf=areaOf;",ctx);
const {answersCalc,dayKind,areaOf}=ctx; let bad=0; const ok=(c,m)=>{ console.log((c?"  ✓ ":"  ✗ ")+m); if(!c) bad++; };
// --- 単体試験
ok(areaOf("大阪市中央区南本町")==="中央区"&&areaOf("八尾市志紀町")==="八尾市"&&areaOf("北区曽根崎")==="北区"&&areaOf("中央区市岡")==="中央区"&&areaOf("東大阪市足代新町")==="東大阪市"&&areaOf("都島区東野田町")==="都島区","乗車地の名前から区・市を取り出せる");
{ const T=(d,h,m=0)=>+new Date(d+"T"+String(h).padStart(2,"0")+":"+String(m).padStart(2,"0")+":00+09:00");
  const duty=[],rides=[]; for(let i=0;i<4;i++){ const d="2026-12-0"+(i+1); duty.push({st:T(d,22),en:T(d,26-24+24-0)+0,date:d}); }
  duty.forEach(d=>d.en=d.st+6*3600000);
  duty.forEach(d=>{ rides.push({t:d.st+3600000,fare:3000,from:"八尾市志紀町",date:d.date,wait:10,kind:"付け待ち",lat:34.6,lng:135.6},{t:d.st+3700000,fare:2000,from:"八尾市光町",date:d.date}); });
  const fails=[1,2,3,4,5,6].map(()=>({min:12,lat:34.6001,lng:135.6001}));
  const A=answersCalc({duty,rides,fails},{now:duty[0].st+3600000,end:duty[0].st+6*3600000,left:null,dayKind:dayKind("2026-12-01"),pos:null});
  ok(A.where.list[0]&&A.where.list[0].name==="八尾市"&&A.where.list[0].towns.length===2,"どこ行く？は区・市でまとめ、中の町を添える");
  ok(A.stand[0]&&A.stand[0].rate===40&&A.stand[0].tries===10,"乗り場の回転：乗れずに離れた記録があれば「乗れた率」が出る（4回/10回=40%）");
  const B=answersCalc({duty,rides},{now:duty[0].st+3600000,end:duty[0].st+6*3600000,left:null,dayKind:dayKind("2026-12-01"),pos:null});
  ok(B.stand[0]&&B.stand[0].rate===null,"離れた記録が無いときは率を出さない（乗れた分だけの平均と書く）"); }
// --- 日報での確かめ
const dir=process.argv[2]||"/mnt/project-files/flexnavi/nippo";
if(!fs.existsSync(path.join(dir,"shifts_verified.csv"))){ console.log("  - 日報のフォルダが無いので、実データでの確かめは飛ばします"); process.exit(bad?1:0); }
const csv=f=>{ const L=fs.readFileSync(path.join(dir,f),"utf8").trim().split("\n"); const h=L[0].split(","); return L.slice(1).map(l=>{ const c=l.split(","); const o={}; h.forEach((k,i)=>o[k]=c[i]); return o; }); };
const T2=(d,hm)=>{ const [y,m,dd]=d.split("/").map(Number), [h,mi]=hm.split(":").map(Number); return +new Date(y,m-1,dd,h,mi); };
const SH=csv("shifts_verified.csv").map(s=>{ const o=T2(s.date,s.out); let i=T2(s.date,s.in); if(i<=o) i+=86400000; return {date:s.date,ds:s.date.replace(/\//g,"-"),o,i,total:+s.total_yen,n:+s.rides,rides:[]}; });
const seen=new Set(); csv("rides_verified.csv").forEach(r=>{ const t=T2(r.date,r.start); for(const sh of SH){ let hit=null; for(const tt of [t,t+86400000]) if(sh.o-300000<=tt&&tt<=sh.i+300000){ hit=tt; break; } if(hit==null) continue; const key=[r.date,r.start,r.yen,r.pick_town].join("|"); if(seen.has(key)) return; seen.add(key); sh.rides.push({t:hit,fare:+r.yen||0,from:r.pick_town}); return; } });
// 乗車が全部そろっている乗務だけ使う（日報の合計と合うもの。9/04・9/28・9/29は日付の跨ぎで数えられないので外す）
const OK=SH.filter(s=>!["2026/09/04","2026/09/28","2026/09/29"].includes(s.date)&&s.rides.length===s.n&&Math.abs(s.rides.reduce((a,r)=>a+r.fare,0)-s.total)<=Math.max(1500,s.total*0.04));
console.log("  使う乗務 "+OK.length+" / "+SH.length);
ok(OK.length>=20,"日報の乗務が20以上そろっている");
const mk=l=>({duty:l.map(s=>({st:s.o,en:s.i,date:s.ds})),rides:l.flatMap(s=>s.rides.map(r=>({t:r.t,fare:r.fare,from:r.from,date:s.ds})))});
let hit=0,tot=0, V={}, expB=0,expN=0,expAbs=0,baseAbs=0;
for(const H of OK){ const data=mk(OK.filter(s=>s!==H)); const hrs=data.duty.reduce((a,d)=>a+(d.en-d.st)/3600000,0), avg=data.rides.reduce((a,r)=>a+r.fare,0)/hrs;
  for(const k of [1,2,3,4,5]){ const now=H.o+k*3600000; if(H.i-now<45*60000) continue;
    const A=answersCalc(data,{now,end:H.i,left:null,dayKind:dayKind(H.ds),pos:null});
    const fut=H.rides.filter(r=>r.t>=now), f90=fut.filter(r=>r.t<now+5400000), n2=H.rides.filter(r=>r.t>=now&&r.t<now+7200000).reduce((a,r)=>a+r.fare,0)/2;
    const act=fut.reduce((a,r)=>a+r.fare,0); expAbs+=Math.abs(A.stay.expect-act); baseAbs+=Math.abs(avg*(H.i-now)/3600000-act); expN++;
    (V[A.stay.verdict]=V[A.stay.verdict]||[]).push(n2);
    if(f90.length){ tot++; if(A.where.list.map(x=>x.name).includes(areaOf(f90[0].from))) hit++; } } }
const mean=a=>a.reduce((x,y)=>x+y,0)/(a.length||1);
ok(hit/tot>=0.5,"どこ行く？：次の乗車地が上の3つの区・市に入る "+hit+"/"+tot+"（"+Math.round(hit/tot*100)+"%。町の単位だった前は20%）");
ok(expAbs<=baseAbs*1.02,"粘る？：残りの営収の見込みの誤差 "+Math.round(expAbs/expN)+"円 が、平均×残り時間（"+Math.round(baseAbs/expN)+"円）以下（2%までの差は日報が増えたときの揺れとして許す）");
if(V["伸びる"]&&V["伸びにくい"]) ok(mean(V["伸びる"])>mean(V["伸びにくい"])*1.5,"粘る？：「伸びる」の後2時間の営収/h "+Math.round(mean(V["伸びる"]))+"円 は「伸びにくい」の "+Math.round(mean(V["伸びにくい"]))+"円 の1.5倍以上");
// 目標に届くか：目標を決めたとき、「届く」と答えた場面は実際に届いている、「届かない」と答えた場面は届いていない
for(const TG of [30000,40000]){ const R={}; for(const H of OK){ const data=mk(OK.filter(s=>s!==H)); for(const k of [1,2,3,4]){ const now=H.o+k*3600000; if(H.i-now<=600000) continue; const past=H.rides.filter(r=>r.t<now).reduce((a,r)=>a+r.fare,0), left=TG-past; if(left<=0) continue;
  const A=answersCalc(data,{now,end:H.i,left,dayKind:dayKind(H.ds),pos:null}); const act=H.rides.filter(r=>r.t>=now).reduce((a,r)=>a+r.fare,0); const x=R[A.stay.verdict]=R[A.stay.verdict]||{n:0,r:0}; x.n++; if(act>=left) x.r++; } }
  const a=R["届く"]||{n:0,r:0}, b=R["届かない"]||{n:0,r:0};
  ok(!a.n||a.r/a.n>=0.7,"あと必要額（目標"+TG+"円）：「届く」と答えた "+a.n+"場面のうち実際に届いたのは "+a.r+"（"+Math.round(a.r/(a.n||1)*100)+"%）");
  ok(!b.n||b.r/b.n<=0.3,"あと必要額（目標"+TG+"円）：「届かない」と答えた "+b.n+"場面のうち実際に届いたのは "+b.r+"（"+Math.round(b.r/(b.n||1)*100)+"%）"); }
console.log(bad?"\n✗ "+bad+"件 だめ":"\n✓ 答えの確かめ 全部よし"); process.exit(bad?1:0);
