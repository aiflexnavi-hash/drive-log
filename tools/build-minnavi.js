// みんなびアプリの中で開くドライバーの画面（minnavi.net/driver/app/）を作る。12/7 パールさん「アプリは一本化するほうが良い」
// 中身はウェブ版（../index.html, ../shim.js）と同じ。みんなびアプリに入っている部品があれば使う：
//   ocr.js（日報の写真をスマホの中で読む）・bg.js（乗務中は裏でも位置を取る）・minnavi.js（みんなびの地図へ戻るボタン）
// 使い方: node tools/build-minnavi.js <minnavi-site の driver/app フォルダ>
const fs=require("fs"), path=require("path");
const root=path.resolve(__dirname,".."), out=path.resolve(process.argv[2]||"");
if(!process.argv[2]) throw new Error("出力先を指定してください");
fs.mkdirSync(out,{recursive:true});
let html=fs.readFileSync(path.join(root,"index.html"),"utf8");
const tag='<script src="shim.js"></script>';
if(!html.includes(tag)) throw new Error("index.html に shim.js の読み込みがない");
html=html.replace(tag,tag+'\n<script src="bg.js"></script>\n<script src="ocr.js"></script>\n<script src="minnavi.js"></script>');
html=html.replace('<link rel="manifest" href="manifest.json">\n','');
// 本番（origin/main）にある機能が、この作り直しで消えないかを確かめる（12/12：別のスレッドが本番に足した「乗り場の台数」などを、古い元から作り直して消してしまった）。
// 関数の名前と "rank_count" のような名前の文字が、本番にあって今回の版に無ければ止める。わざと消すときだけ DROP_OK=名前,名前 で通す
function lostCheck(rel,next){ let cur=""; try{ cur=require("child_process").execSync("git -C "+JSON.stringify(out)+" fetch -q origin main && git -C "+JSON.stringify(out)+" show origin/main:"+rel,{encoding:"utf8",maxBuffer:64<<20,stdio:["ignore","pipe","ignore"]}); }catch(e){ try{ cur=fs.readFileSync(path.join(out,path.basename(rel)),"utf8"); }catch(e2){ return; } }
  const names=t=>new Set([...t.matchAll(/function\s+([A-Za-z_$][\w$]*)\s*\(/g)].map(m=>m[1]).concat([...t.matchAll(/["']([a-z]+(?:_[a-z0-9]+)+)["']/g)].map(m=>m[1])));
  const ok=new Set(String(process.env.DROP_OK||"").split(",").filter(Boolean)), now=names(next), lost=[...names(cur)].filter(n=>!now.has(n)&&!ok.has(n));
  if(lost.length){ console.error("✗ 本番にあって今回の版に無いもの（"+rel+"）: "+lost.join(", ")+"\n  別のスレッドが本番に足した分を、元（drive-log）に取り込んでから作り直してください。わざと消すときだけ DROP_OK=… で通す"); process.exit(1); } }
lostCheck("driver/app/index.html",html);
lostCheck("driver/app/shim.js",fs.readFileSync(path.join(root,"shim.js"),"utf8"));
fs.writeFileSync(path.join(out,"index.html"),html);
for(const [f,from] of [["shim.js",root],["icon.svg",root],["bg.js",path.join(root,"app")],["ocr.js",path.join(root,"app")],["minnavi.js",path.join(root,"app")]]) fs.copyFileSync(path.join(from,f),path.join(out,f));
if(fs.existsSync(path.join(root,"tt","g"))){ const gd=path.join(out,"tt","g"); fs.mkdirSync(gd,{recursive:true}); for(const f of fs.readdirSync(gd)) fs.unlinkSync(path.join(gd,f)); for(const f of fs.readdirSync(path.join(root,"tt","g"))) if(f.endsWith(".json")) fs.copyFileSync(path.join(root,"tt","g",f),path.join(gd,f)); } // 駅の着の時刻表（公式の区間時刻表から。tools/tt）
if(fs.existsSync(path.join(root,"ranks"))){ const rd=path.join(out,"ranks"); fs.mkdirSync(rd,{recursive:true}); for(const f of fs.readdirSync(rd)) fs.unlinkSync(path.join(rd,f)); for(const f of fs.readdirSync(path.join(root,"ranks"))) if(f.endsWith(".json")) fs.copyFileSync(path.join(root,"ranks",f),path.join(rd,f)); } // タクシー乗り場の正確な位置（OpenStreetMap。scripts/build-ranks-jp.py）
fs.mkdirSync(path.join(out,"app"),{recursive:true}); fs.copyFileSync(path.join(root,"app","tester.js"),path.join(out,"app","tester.js")); // shim.js が app/tester.js を読む
console.log("driver/app ok →",out);
// 作り直したら、肝の答え（どこ行く・粘る・乗り場の回転・みんなの記録・引き継ぎ・地図の乗車地）が出るかを必ず確かめる。だめなら止める（12/8）
if(!process.env.SKIP_CORE){ const r=require("child_process").spawnSync(process.execPath,[path.join(__dirname,"core-check.js"),out],{stdio:"inherit"}); if(r.status!==0){ console.error("✗ 肝の確かめが通りません。直してから出してください"); process.exit(1); } }
// 乗務の流れの通し点検（12/28）：主なボタンが下の帯に隠れない・大きさ・押す回数・答えが最初の画面に出る。だめなら止める
if(!process.env.SKIP_FLOW){ const r=require("child_process").spawnSync(process.execPath,[path.join(__dirname,"flow-check.js"),out],{stdio:"inherit"}); if(r.status!==0){ console.error("✗ 乗務の流れの点検が通りません。直してから出してください"); process.exit(1); } }
if(!process.env.SKIP_ANSWERS){ const r=require("child_process").spawnSync(process.execPath,[path.join(__dirname,"answers-check.js")],{stdio:"inherit"}); if(r.status!==0){ console.error("✗ 答え（どこ行く・粘る・乗り場の回転）が日報と合いません。直してから出してください。"); process.exit(1); } }   // 12/28 日報の乗務で確かめる（日報のフォルダが無い環境では単体試験だけ）
