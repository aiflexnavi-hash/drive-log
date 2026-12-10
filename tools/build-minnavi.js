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
fs.writeFileSync(path.join(out,"index.html"),html);
for(const [f,from] of [["shim.js",root],["icon.svg",root],["bg.js",path.join(root,"app")],["ocr.js",path.join(root,"app")],["minnavi.js",path.join(root,"app")]]) fs.copyFileSync(path.join(from,f),path.join(out,f));
if(fs.existsSync(path.join(root,"tt","g"))){ const gd=path.join(out,"tt","g"); fs.mkdirSync(gd,{recursive:true}); for(const f of fs.readdirSync(gd)) fs.unlinkSync(path.join(gd,f)); for(const f of fs.readdirSync(path.join(root,"tt","g"))) if(f.endsWith(".json")) fs.copyFileSync(path.join(root,"tt","g",f),path.join(gd,f)); } // 駅の着の時刻表（公式の区間時刻表から。tools/tt）
if(fs.existsSync(path.join(root,"ranks"))){ const rd=path.join(out,"ranks"); fs.mkdirSync(rd,{recursive:true}); for(const f of fs.readdirSync(rd)) fs.unlinkSync(path.join(rd,f)); for(const f of fs.readdirSync(path.join(root,"ranks"))) if(f.endsWith(".json")) fs.copyFileSync(path.join(root,"ranks",f),path.join(rd,f)); } // タクシー乗り場の正確な位置（OpenStreetMap。scripts/build-ranks-jp.py）
fs.mkdirSync(path.join(out,"app"),{recursive:true}); fs.copyFileSync(path.join(root,"app","tester.js"),path.join(out,"app","tester.js")); // shim.js が app/tester.js を読む
console.log("driver/app ok →",out);
// 作り直したら、肝の答え（どこ行く・粘る・乗り場の回転・みんなの記録・引き継ぎ・地図の乗車地）が出るかを必ず確かめる。だめなら止める（12/8）
if(!process.env.SKIP_CORE){ const r=require("child_process").spawnSync(process.execPath,[path.join(__dirname,"core-check.js"),out],{stdio:"inherit"}); if(r.status!==0){ console.error("✗ 肝の確かめが通りません。直してから出してください"); process.exit(1); } }
