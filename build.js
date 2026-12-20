import {createHash} from "node:crypto";
import { gunzipSync } from "node:zlib";
import {
  mkdirSync,
  readFileSync,
  writeFileSync,
  copyFileSync,
  readdirSync,
} from "node:fs";
import { zipSync } from "fflate";
mkdirSync("dist", { recursive: true });
copyFileSync("PDFZero-logo.svg", "dist/PDFZero-logo.svg");
const source = {};
source["PDFZero-logo.svg"] = readFileSync("PDFZero-logo.svg");
for (const name of [
  "build.js",
  "server.js",
  "build.sh",
  "package.json",
  "package-lock.json",
  "security-headers.js",
  "vercel.json",
  ".github/dependabot.yml",
  "README.md",
  "LICENSE",
  "test.py",
  "browser.test.mjs",
  "fixtures_test.py",
  "startup_test.py",
  "checks.test.js",
 "phase3_test.py",
]) {
  source[name] = readFileSync(name);
}
for (const name of readdirSync("src").filter((n) =>
  /\.(js|css|html)$/.test(n),
)) {
  source["src/" + name] = readFileSync("src/" + name);
  copyFileSync("src/" + name, "dist/" + name);
}
for (const name of ["mupdf.js", "mupdf-wasm.js", "mupdf-wasm.wasm"])
  copyFileSync("node_modules/mupdf/dist/" + name, "dist/" + name);
for (const [from, to] of Object.entries({
  "fflate/esm/browser.js": "zip.js",
  "lucide/dist/umd/lucide.min.js": "lucide.min.js",
  "@fontsource-variable/geist/files/geist-latin-wght-normal.woff2":
    "font.woff2",
}))
  copyFileSync("node_modules/" + from, "dist/" + to);
// Adapt the upstream UMD entry point for on-demand import in a module worker.
const core = "node_modules/tesseract.js-core/tesseract-core-lstm";
writeFileSync(
  "dist/ocr-core.js",
  readFileSync(core + ".js", "utf8") + "\nexport default TesseractCore;\n",
);
copyFileSync(core + ".wasm", "dist/tesseract-core-lstm.wasm");
const english = readFileSync(
  "node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz",
);
writeFileSync(
  "dist/english.zip",
  zipSync({ "eng.traineddata": gunzipSync(english) }),
);
source["licenses/english-package.json"] = readFileSync(
  "node_modules/@tesseract.js-data/eng/package.json",
);
for (const lib of [
  "tesseract.js-core",
  "mupdf",
  "fflate",
  "lucide",
  "@fontsource-variable/geist",
]) {
  const name = lib.split("/").pop() + "-LICENSE.txt";
  source["licenses/" + name] = readFileSync("node_modules/" + lib + "/LICENSE");
  writeFileSync("dist/" + name, source["licenses/" + name]);
}

const html=readFileSync("dist/index.html","utf8")
const ids=["merge","split","compress","jpg","images","text","png","rotate","organize","protect","watermark","number","crop","sign","annotate","ocr","metadata","jpgpdf","pngpdf","pdfword","markdown","extractimages","deletepages","compare","imagecompress","imageresize","fillforms","headerfooter","unlock","redact","flatten","bates","reader","repair","wordpdf","excelpdf","heic","pdfexcel","pptx","formcreator","chat","translate","passport","qr"]
for(const id of ids)writeFileSync("dist/"+id+".html",html.replace("<title>PDFZero",'<title>'+id[0].toUpperCase()+id.slice(1)+' PDF tools | PDFZero').replace('<meta charset="utf-8" />','<meta charset="utf-8" /><meta name="description" content="Use PDFZero '+id+' tools locally in your browser. Your documents stay on your device.">'))
writeFileSync("dist/manifest.webmanifest",JSON.stringify({name:"PDFZero",short_name:"PDFZero",start_url:"./",scope:"./",display:"standalone",background_color:"#02050a",theme_color:"#02050a",icons:[{src:"icon.svg",sizes:"any",type:"image/svg+xml",purpose:"any"}]}))
writeFileSync("dist/icon.svg",'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 192 192"><rect width="192" height="192" rx="36" fill="#0067e9"/><text x="96" y="140" text-anchor="middle" fill="white" font-size="135" font-family="sans-serif">0</text></svg>')
writeFileSync("dist/PDFZero.zip", zipSync(source));
const assets=["index.html","PDFZero-logo.svg","ui.css","startup.js","app.js","product.js","shared.js","preview.js","editing.js","formats.js","qr.js","lucide.min.js","font.woff2","manifest.webmanifest","icon.svg","engine.js","pdf-edits.js","mupdf.js","mupdf-wasm.js","mupdf-wasm.wasm","zip.js","ocr.js","ocr-core.js","tesseract-core-lstm.wasm","english.zip",...ids.map(id=>id+".html")]
const version=createHash("sha256").update(assets.map(n=>readFileSync("dist/"+n)).reduce((a,b)=>Buffer.concat([a,b]),Buffer.alloc(0))).digest("hex").slice(0,12)
writeFileSync("dist/sw.js",`
const cacheName="pdfzero-${version}";
const assets=${JSON.stringify(assets)};
self.addEventListener("install",event=>event.waitUntil((async()=>{
 const cache=await caches.open(cacheName);
 for(let i=0;i<assets.length;i++){
  const response=await fetch(assets[i],{cache:"no-cache"});
  if(!response.ok)throw Error("Offline asset failed: "+assets[i]);
  await cache.put(assets[i],response);
  const clients=await self.clients.matchAll();
  for(const client of clients)client.postMessage({type:"cache-progress",done:i+1,total:assets.length});
 }
 await self.skipWaiting();
})()));
self.addEventListener("message",event=>{if(event.data==="activate-update")self.skipWaiting()});
self.addEventListener("activate",event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith("pdfzero-")&&k!==cacheName).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",event=>{
 if(event.request.method!=="GET"||new URL(event.request.url).origin!==location.origin)return;
 const url=new URL(event.request.url);
 if(url.pathname.endsWith("/"))url.pathname+="index.html";
 event.respondWith((async()=>{
  const cache=await caches.open(cacheName),cached=await cache.match(url.href);
  if(cached && /\\.(wasm|zip|woff2)$/.test(url.pathname))return cached;
  try {
   const response=await fetch(event.request);
   if(response.ok && !response.redirected)await cache.put(url.href,response.clone());
   if(response.ok)return response;
   if(cached)return cached;
   return response;
  } catch(error) { if(cached)return cached; throw error; }
 })());
});
`);

console.log("Built PDFZero in dist/");
