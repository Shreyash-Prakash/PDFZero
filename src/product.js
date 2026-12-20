export function setupProduct(tools){
 const nav=document.querySelector("nav"),select=document.createElement("select")
 select.id="language";select.setAttribute("aria-label","Language")
 select.innerHTML='<option value=en>English</option><option value=hi>हिन्दी</option><option value=es>Español</option>'
 nav.append(select)
 const names={
 hi:["PDF जोड़ें","PDF अलग करें","PDF संपीड़ित करें","PDF से JPG","छवियों से PDF","टेक्स्ट निकालें","PDF से PNG","PDF घुमाएँ","पृष्ठ व्यवस्थित करें","पासवर्ड लगाएँ","वॉटरमार्क","पृष्ठ संख्या","PDF क्रॉप करें","हस्ताक्षर","टिप्पणियाँ","स्कैन से टेक्स्ट","मेटाडेटा हटाएँ"],
 es:["Unir PDF","Dividir PDF","Comprimir PDF","PDF a JPG","Imágenes a PDF","Extraer texto","PDF a PNG","Girar PDF","Organizar PDF","Proteger PDF","Marca de agua","Numerar páginas","Recortar PDF","Firmar PDF","Anotar PDF","Reconocer texto","Eliminar metadatos"]}
 const desc={en:tools.map(t=>t[2]),hi:["कई PDF जोड़ें।","पृष्ठों को अलग करें।","फ़ाइल का आकार घटाएँ।","पृष्ठ JPG बनाएँ।","चित्रों से PDF बनाएँ।","चयन योग्य टेक्स्ट निकालें।","पृष्ठ PNG बनाएँ।","पृष्ठ घुमाएँ।","पृष्ठ क्रम बदलें।","AES-256 पासवर्ड जोड़ें।","पारदर्शी टेक्स्ट जोड़ें।","पृष्ठ संख्या जोड़ें।","किनारे काटें।","हस्ताक्षर बनाएँ।","हाइलाइट और नोट जोड़ें।","स्कैन से टेक्स्ट पहचानें।","मेटाडेटा हटाएँ।"],es:["Combina PDF.","Separa páginas.","Reduce el tamaño.","Convierte a JPG.","Crea PDF con imágenes.","Extrae texto.","Convierte a PNG.","Gira páginas.","Reordena páginas.","Añade contraseña AES-256.","Añade texto translúcido.","Añade números.","Recorta bordes.","Dibuja una firma.","Añade notas y resaltados.","Reconoce texto escaneado.","Elimina metadatos."]}
 const labels={en:{privacy:"Local processing",privacyCopy:"Your selected files are processed on this device and are not sent to PDFZero. Translate PDF uses Chrome's on-device language model; Chrome may download that model when you first translate. Vercel may log your IP address and application asset requests. Only theme and language preferences are saved locally.",host:"PDFZero does not upload document contents or run analytics. Vercel may collect server logs, including IP addresses and asset paths. Your browser may cache app files.",close:"Close privacy information",search:"Search PDF tools",all:"View all →",fewer:"Show fewer ↑",popular:"Popular tools",allTools:"All tools",results:"Search results",offline:"Preparing offline access…",install:"Install app"},hi:{privacy:"स्थानीय प्रोसेसिंग",privacyCopy:"आपकी चुनी हुई फ़ाइलें इसी डिवाइस पर प्रोसेस होती हैं और PDFZero को नहीं भेजी जातीं। Vercel आपका IP पता और ऐप संसाधनों के अनुरोध लॉग कर सकता है। केवल थीम और भाषा की पसंद स्थानीय रूप से सहेजी जाती है।",host:"PDFZero दस्तावेज़ अपलोड नहीं करता और एनालिटिक्स नहीं चलाता। Vercel IP पते और ऐप संसाधनों के पथ सहित सर्वर लॉग रख सकता है। ब्राउज़र ऐप फ़ाइलें कैश कर सकता है।",close:"गोपनीयता जानकारी बंद करें",search:"PDF टूल खोजें",all:"सभी टूल →",fewer:"कम दिखाएँ ↑",popular:"लोकप्रिय टूल",allTools:"सभी टूल",results:"खोज परिणाम",offline:"ऑफ़लाइन पहुँच तैयार है।",install:"ऐप इंस्टॉल करें"},es:{privacy:"Procesamiento local",privacyCopy:"Los archivos seleccionados se procesan en este dispositivo y PDFZero no los recibe. Vercel puede registrar tu IP y las solicitudes de recursos de la aplicación. Solo se guardan localmente las preferencias de tema e idioma.",host:"PDFZero no sube el contenido de documentos ni usa analítica. Vercel puede guardar registros del servidor, incluidas direcciones IP y rutas de recursos. El navegador puede almacenar archivos de la aplicación en caché.",close:"Cerrar privacidad",search:"Buscar herramientas PDF",all:"Ver todas →",fewer:"Ver menos ↑",popular:"Herramientas populares",allTools:"Todas las herramientas",results:"Resultados",offline:"Acceso sin conexión listo.",install:"Instalar app"}}
 const translationOrder=["merge","split","compress","jpg","images","text","png","rotate","organize","protect","watermark","number","crop","sign","annotate","ocr","metadata"]
 let language="en",all=false,offline="Preparing offline access…"
 try { language=localStorage.getItem("pdfzero-language")||"en" } catch {}
 if(!Object.hasOwn(labels,language))language="en"
 select.value=language
 const apply=()=>{
 const x=labels[language]||labels.en
 document.documentElement.lang=language
 for(const [id,value] of [["privacy-title",x.privacy],["privacy-copy",x.privacyCopy],["privacy-host",x.host]])document.getElementById(id).textContent=value
 document.getElementById("privacy-close").setAttribute("aria-label",x.close)
 const query=document.getElementById("query");query.placeholder=x.search;query.setAttribute("aria-label",x.search)
 all=document.querySelectorAll("#grid .tool").length>6
 for(const tool of tools){
  const i=translationOrder.indexOf(tool[0])
  const span=document.querySelector("#"+tool[0]+" span")
  if(span){span.firstChild.textContent=names[language]?.[i]||tool[1];span.querySelector("small").textContent=language==="en"?tool[2]:(desc[language]?.[i]||tool[2])}
 }
 const s=document.getElementById("offline");if(s)s.textContent=offline
 }
 select.onchange=()=>{language=select.value;try { localStorage.setItem("pdfzero-language",language) } catch {};apply()}
 new MutationObserver(apply).observe(document.getElementById("grid"),{childList:true})
 const status=document.createElement("p");status.id="offline";status.role="status";document.querySelector("footer").append(status);apply()
 if("serviceWorker"in navigator){
 navigator.serviceWorker.addEventListener("message",e=>{if(e.data.type==="cache-progress"){offline=language==="hi"?`ऐप ऑफ़लाइन उपयोग के लिए ${e.data.done}/${e.data.total} फ़ाइलें सहेज रहा है।`:language==="es"?`Guardando ${e.data.done}/${e.data.total} archivos para uso sin conexión.`:`Saving app files for offline use · ${e.data.done}/${e.data.total}`;apply()}})
 navigator.serviceWorker.register("sw.js").then(async()=>{await navigator.serviceWorker.ready;offline="Offline access ready. PDF tools are saved on this device.";apply()}).catch(()=>{offline="Offline setup failed. Reconnect and reload to retry.";apply()})
 }else{offline="Offline access is unavailable in this browser.";apply()}
 let prompt;const install=document.createElement("button");install.textContent=labels[language].install;install.hidden=true;nav.append(install)
 window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();prompt=e;install.hidden=false})
 install.onclick=async()=>{if(prompt){await prompt.prompt();install.hidden=true}}
}
