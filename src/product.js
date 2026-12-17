export function setupProduct(tools){
 const nav=document.querySelector("nav")
 const select=document.createElement("select")
 select.id="language";select.setAttribute("aria-label","Language")
 select.innerHTML='<option value=en>English</option><option value=hi>हिन्दी</option><option value=es>Español</option>'
 nav.append(select)
 const translations={
 hi:["PDF जोड़ें","PDF अलग करें","PDF संपीड़ित करें","PDF से JPG","छवियों से PDF","टेक्स्ट निकालें","PDF से PNG","PDF घुमाएँ","पृष्ठ व्यवस्थित करें","पासवर्ड लगाएँ","वॉटरमार्क","पृष्ठ संख्या","PDF क्रॉप करें","हस्ताक्षर","टिप्पणियाँ","स्कैन से टेक्स्ट","मेटाडेटा हटाएँ"],
 es:["Unir PDF","Dividir PDF","Comprimir PDF","PDF a JPG","Imágenes a PDF","Extraer texto","PDF a PNG","Girar PDF","Organizar PDF","Proteger PDF","Marca de agua","Numerar páginas","Recortar PDF","Firmar PDF","Anotar PDF","Reconocer texto","Eliminar metadatos"]}
 let language=localStorage.getItem("pdfzero-language")||"en"
 select.value=language
 const apply=()=>{
 document.documentElement.lang=language
 for(const [i,tool] of tools.entries()){
 const span=document.querySelector("#"+tool[0]+" span")
 const title=translations[language]?.[i]||tool[1]
 if(span&&span.firstChild.textContent!==title)span.firstChild.textContent=title
 }
 }
 select.onchange=()=>{language=select.value;localStorage.setItem("pdfzero-language",language);apply()}
 new MutationObserver(apply).observe(document.querySelector("#grid"),{childList:true,subtree:true})
 apply()
 const status=document.createElement("p")
 status.id="offline";status.setAttribute("role","status")
 status.textContent="Preparing offline access…"
 document.querySelector("footer").append(status)
 if("serviceWorker" in navigator){
 navigator.serviceWorker.register("sw.js").then(async reg=>{
 await navigator.serviceWorker.ready
 status.textContent="Offline access ready · Includes English OCR"
 }).catch(()=>status.textContent="Offline setup unavailable. Try again online.")
 }else status.textContent="Offline installation is unavailable in this browser."
 let prompt
 const install=document.createElement("button")
 install.textContent="Install app";install.hidden=true
 nav.append(install)
 window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();prompt=e;install.hidden=false})
 install.onclick=async()=>{await prompt.prompt();install.hidden=true}
}
