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
fs.mkdirSync(path.join(out,"app"),{recursive:true}); fs.copyFileSync(path.join(root,"app","tester.js"),path.join(out,"app","tester.js")); // shim.js が app/tester.js を読む
console.log("driver/app ok →",out);
