import {
  extraTools,
  settingsFor,
  createEditor,
  readOptions,
} from "./editing.js";
import { validate, pages, checkPages } from "./shared.js";
import { createPreview, reviewPDF } from "./preview.js";
const $ = (s) => document.querySelector(s),
  modal = $("dialog"),
  body = $("#body");
const privacyDialog = $("#privacy-dialog");
async function translateInPage(file, options, spec, output) {
  if (typeof Translator === "undefined") throw Error("On-device translation is available in supported Chrome versions. Open this tool in Chrome 138 or later and try again.");
  if (options.source === options.target) throw Error("Choose two different languages.");
  const availability = await Translator.availability({ sourceLanguage: options.source, targetLanguage: options.target });
  if (availability === "unavailable") throw Error("This device does not have an on-device model for that language pair.");
  output.textContent = availability === "downloadable" ? "Preparing the on-device translation model…" : "Loading on-device translator…";
  let timeoutId;
  let timedOut = false;
  const translator = await Promise.race([
    Translator.create({ sourceLanguage: options.source, targetLanguage: options.target }).then((instance) => { if (timedOut) instance.destroy(); return instance; }),
    new Promise((_, reject) => { timeoutId = setTimeout(() => { timedOut = true; reject(Error("The on-device translation model did not become ready. Check Chrome's model availability and try again.")); }, 60000); }),
  ]).finally(() => clearTimeout(timeoutId));
  let doc;
  try {
    const { default: mupdf } = await import("./mupdf.js");
    const { writeDocx } = await import("./formats.js");
    doc = new mupdf.PDFDocument(new Uint8Array(await file.arrayBuffer()));
    checkPages(doc.countPages());
    const selected = pages(spec, doc.countPages()), lines = [];
    for (const [index, pageIndex] of selected.entries()) {
      output.textContent = "Translating page " + (index + 1) + " of " + selected.length + "…";
      const page = doc.loadPage(pageIndex), structured = page.toStructuredText("preserve-whitespace"), text = structured.asText();
      structured.destroy(); page.destroy();
      if (!text.trim()) continue;
      const chunks = [];
      for (const paragraph of text.split(/\r?\n/)) {
        if (!paragraph.trim()) { chunks.push(""); continue; }
        const sentences = paragraph.match(/.{1,2800}(?:\s|$)|.{1,2800}/g) || [paragraph];
        for (const sentence of sentences) chunks.push(await translator.translate(sentence));
      }
      lines.push("Page " + (pageIndex + 1), ...chunks, "");
    }
    if (!lines.length) throw Error("No selectable text was found. Run OCR first for scanned pages.");
    return [new Blob([writeDocx(lines)], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }), "translated.docx"];
  } finally { doc?.destroy(); translator.destroy(); }
}
export const tools = [
  ["merge", "Merge PDF", "Combine files into one.", "files"],
  ["compress", "Compress PDF", "Aim for a target file size.", "minimize-2"],
  ["split", "Split PDF", "Separate pages into PDFs.", "scissors"],
  ["jpg", "PDF to JPG", "Save pages as photos.", "image"],
  ["png", "PDF to PNG", "Export crisp page images.", "scan"],
  ["images", "Images to PDF", "Combine JPG and PNG files.", "image-plus"],
  ["rotate", "Rotate PDF", "Turn selected pages.", "rotate-cw"],
  ["organize", "Organize PDF", "Reorder or delete pages.", "list-ordered"],
  ["protect", "Protect PDF", "Add an AES-256 password.", "lock-keyhole"],
  ["sign", "Sign PDF", "Draw your signature.", "pen-tool"],
  ["annotate", "Annotate PDF", "Highlight, draw or add notes.", "highlighter"],
  ["number", "Page numbers", "Number selected pages.", "list-ordered"],
  ["watermark", "Watermark PDF", "Add translucent text.", "droplets"],
  ["ocr", "OCR scanned PDF", "Recognize English text.", "scan-text"],
  ["text", "Extract text", "Save selectable text.", "text-select"],
  ["crop", "Crop PDF", "Trim visible page margins.", "crop"],
  ["metadata", "Remove metadata", "Clear document properties.", "eraser"],  ["jpgpdf", "JPG to PDF", "Turn JPG photos into a PDF.", "image-plus"], ["pngpdf", "PNG to PDF", "Convert PNG images to PDF.", "image-plus"],
  ["wordpdf", "Word to PDF", "Convert DOCX paragraphs to a PDF.", "file-text"], ["excelpdf", "Excel to PDF", "Print worksheet values to a PDF.", "sheet"], ["heic", "HEIC to PDF", "Convert HEIC photos using browser support.", "image"],
  ["pdfword", "PDF to Word", "Export selectable text to DOCX.", "file-text"], ["pdfexcel", "PDF to Excel", "Extract text rows into an XLSX workbook.", "sheet"], ["pptx", "PDF to PowerPoint", "Make one full-page slide per PDF page.", "presentation"], ["markdown", "PDF to Markdown", "Extract text with page headings.", "code-xml"], ["extractimages", "Extract Images", "Save images embedded in a PDF.", "images"],
  ["deletepages", "Delete Pages", "Remove selected pages from a PDF.", "file-minus-2"], ["compare", "Compare PDFs", "Compare selectable text page by page.", "git-compare"], ["imagecompress", "Image Compressor", "Reduce JPG, PNG, and WebP size.", "image-down"], ["imageresize", "Image Resizer", "Resize images to exact dimensions.", "scan"],
  ["fillforms", "Fill PDF Forms", "Fill supported text and choice fields.", "list-checks"], ["formcreator", "Form Creator", "Add fillable text fields to a PDF page.", "square-pen"], ["headerfooter", "Header & Footer", "Add text to every page.", "panel-top"],
  ["unlock", "Unlock PDF", "Remove a password you know.", "lock-open"], ["redact", "Redact PDF", "Permanently remove matching selectable text.", "scan-eye"], ["flatten", "Flatten PDF", "Flatten forms and annotations.", "layers-2"], ["bates", "Bates Numbering", "Add sequential legal page numbers.", "badge"],
  ["chat", "Chat with PDF", "Find relevant passages for a question.", "messages-square"], ["translate", "Translate PDF", "Translate text with Chrome on-device AI.", "languages"], ["reader", "PDF Reader", "Read PDFs with page navigation.", "book-open"], ["passport", "Passport Photo", "Crop an image to 35 × 45 mm.", "contact-round"], ["qr", "QR Generator", "Create a QR code as an SVG file.", "qr-code"], ["repair", "Repair PDF", "Rebuild and clean readable PDFs.", "file-warning"],
];
let category = "All tools",
  worker,
  fieldWorker,
  url,
  files = [],
  preview;
function theme(mode) {
  document.documentElement.dataset.theme = mode;
  const label = "Switch to " + (mode === "dark" ? "light" : "dark") + " theme";
  $("#theme").title = label;
  $("#theme").setAttribute("aria-label", label);
  $("#theme").innerHTML =
    '<i data-lucide="' + (mode === "dark" ? "sun" : "moon") + '"></i>';
  if(window.lucide)lucide.createIcons();
}
let initial = "dark";
try {
  initial = localStorage.getItem("pdfzero-theme") || initial;
} catch {}
theme(initial);
$("#theme").onclick = () => {
  const mode =
    document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  theme(mode);
  try {
    localStorage.setItem("pdfzero-theme", mode);
  } catch {}
};
const size = (n) =>
  n < 1024
    ? n + " B"
    : n < 1024 ** 2
      ? (n / 1024).toFixed(1) + " KB"
      : (n / 1024 ** 2).toFixed(1) + " MiB";
const categoryFor = {
  merge:"Organize",compress:"Optimize",split:"Organize",jpg:"Convert",png:"Convert",images:"Convert",rotate:"Organize",organize:"Organize",protect:"Security",sign:"Edit",annotate:"Edit",number:"Edit",watermark:"Edit",ocr:"Optimize",text:"Extract",crop:"Edit",metadata:"Security",
  jpgpdf:"Convert",pngpdf:"Convert",wordpdf:"Convert",excelpdf:"Convert",heic:"Convert",pdfword:"Convert",pdfexcel:"Convert",pptx:"Convert",markdown:"Convert",extractimages:"Extract",deletepages:"Organize",compare:"Organize",imagecompress:"Optimize",imageresize:"Optimize",fillforms:"Edit",formcreator:"Edit",headerfooter:"Edit",unlock:"Security",redact:"Security",flatten:"Security",bates:"Security",chat:"Intelligence",translate:"Intelligence",reader:"Intelligence",passport:"On Demand",qr:"On Demand",repair:"On Demand"
};
const implemented = new Set(["merge","compress","split","jpg","png","images","rotate","organize","protect","sign","annotate","number","watermark","ocr","text","crop","metadata","deletepages","headerfooter","bates","unlock","flatten","jpgpdf","pngpdf","markdown","reader","imagecompress","imageresize","compare","extractimages","fillforms","redact","repair","pdfword","wordpdf","excelpdf","heic","pdfexcel","pptx","formcreator","chat","translate","passport","qr"]);
function show() {
  const q = $("#query").value.trim().toLowerCase();
  const list = tools.filter((t) => (category === "All tools" || categoryFor[t[0]] === category) && t.join(" ").toLowerCase().includes(q));
  $("#tool-count").textContent = `${list.length} ${list.length === 1 ? "tool" : "tools"}`;
  $("#grid").innerHTML = list.map(([id,title,desc,icon]) =>
    `<button class="tool ${implemented.has(id) ? "" : "coming-soon"}" id="${id}" aria-label="${title}${implemented.has(id) ? "" : " (coming soon)"}"><b class="file"><i data-lucide="${icon}"></i></b><span>${title}<small>${desc}</small><em>${implemented.has(id) ? categoryFor[id] : "Coming soon"}</em></span><i data-lucide="${implemented.has(id) ? "arrow-up-right" : "clock-3"}"></i></button>`
  ).join("");
  $("#empty-state").hidden = list.length > 0;
  if(window.lucide)lucide.createIcons();
}
show();
document.querySelectorAll(".filter").forEach((button) => button.onclick = () => {
  category = button.dataset.category;
  document.querySelectorAll(".filter").forEach((item) => {
    const selected = item === button;
    item.classList.toggle("active", selected);
    item.setAttribute("aria-pressed", String(selected));
  });
  show();
});window.addEventListener("load",()=>{if(window.lucide)lucide.createIcons()},{once:true});
$("nav a").onclick = () => {
  $("#query").value = "";
  category = "All tools";
  document.querySelectorAll(".filter").forEach((item) => { const selected = item.dataset.category === category; item.classList.toggle("active", selected); item.setAttribute("aria-pressed", String(selected)); });
  show();
};
$("#query").oninput = show;
document.onkeydown = (e) => {
  if (!modal.open && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
    e.preventDefault();
    $("#query").focus();
  }
};
$("#privacy").onclick = $(".badge").onclick = () => {
  privacyDialog.showModal();
};
$("#privacy-close").onclick=()=>privacyDialog.close();

function clear() {
  worker?.terminate();
  worker = null;
  fieldWorker?.terminate();
  fieldWorker = null;
  if (url) URL.revokeObjectURL(url);
  url = null;
  if ($("output")) {
    $("output").replaceChildren();
    $("#busy").hidden = true;
    $("fieldset").disabled = false;
    $("#run").hidden = false;
  }
}
modal.onclose = () => {
  clear();
  preview?.dispose();
  preview = null;
  files = [];
  history.replaceState(null,"","./");
  body.replaceChildren();
};
$("#close").onclick = () => modal.close();
$("#grid").onclick = (e) => {
  const id = e.target.closest("button")?.id;
  if (!id) return;
  if (!implemented.has(id)) {
    const tool = tools.find((item) => item[0] === id);
    body.innerHTML = `<h2 id="dialog-title">${tool[1]}</h2><p>This tool is in the PDFZero catalog and will be added in a future update. It does not process files yet.</p>`;
    modal.showModal();
    return;
  }
  history.replaceState(null,"",id+".html");
  if (id === "reader") {
    history.replaceState(null, "", "reader.html");
    body.innerHTML = `<h2 id="dialog-title">PDF Reader</h2><small>Local processing · Your file stays on this device</small><form><fieldset><label class=drop tabindex=0 role=button>Choose a PDF<input hidden type=file accept="application/pdf"></label><div id=list></div><div id=preview hidden></div></fieldset><output aria-live=polite></output></form>`;
    modal.showModal();
    const picker = $("input[type=file]");
    const drop = $(".drop");
    const openFile = (items) => {
      try { validate(Array.from(items)); files = [items[0]]; $("#list").textContent = files[0].name; preview = createPreview($("#preview"), files[0], null, false, clear); }
      catch (err) { $("output").textContent = err.message; }
    };
    picker.onchange = () => { openFile(picker.files); picker.value = ""; };
    drop.onkeydown = (e) => { if (["Enter", " "].includes(e.key)) { e.preventDefault(); picker.click(); } };
    drop.ondragover = (e) => e.preventDefault();
    drop.ondrop = (e) => { e.preventDefault(); openFile(e.dataTransfer.files); };
    return;
  }
  const imageTools = ["images", "jpgpdf", "pngpdf", "heic", "passport"];
  const imageOptimizers = ["imagecompress", "imageresize"];
  const acceptFor = { wordpdf:".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document", excelpdf:".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", heic:".heic,.heif,image/heic,image/heif", passport:"image/jpeg,image/png" };
  const acceptsImages = imageTools.includes(id) || imageOptimizers.includes(id);
  const multiple = ["merge", "images", "jpgpdf", "pngpdf", "compare"].includes(id),
    images = imageTools.includes(id) || imageOptimizers.includes(id),
    batchAllowed = !["merge", "images", "jpgpdf", "pngpdf", "heic", "passport", "wordpdf", "excelpdf", "compare", "sign", "annotate"].includes(id);
  const settings = {
    merge:
      "Arrange files with the arrows. Forms, links and signatures may change.",
    images: "Arrange images with the arrows.",
    compress:
      "<label>Target size (KB)<input id=target type=number value=500 min=1 required></label><label>Quality<select id=quality><option value=safe>Preserve text · no rasterization</option><option value=high>High · JPEG 85%</option><option value=balanced>Balanced · JPEG 56–85%</option><option value=small>Smallest · JPEG 26–85%</option></select></label><span id=warning></span>",
    protect:
      "<label>New password<input id=pass type=password required autocomplete=new-password></label>8–32 printable ASCII characters. No spaces, commas or equals signs.",
    rotate:
      "<label>Clockwise rotation<select id=angle><option value=90>90°</option><option value=180>180°</option><option value=270>270°</option></select></label>",
    organize:
      "List pages to keep in the desired order. Omitted pages are deleted.",
    deletepages: "Select the pages to keep; all other pages are removed.",
    unlock: "Enter a password you know to remove encryption. This cannot recover a forgotten password.",
    flatten: "Selected pages become images. Searchable text and interactive fields on those pages are removed.",
    text: "Requires a text layer. Scanned pages are skipped.",
    split: "Each selected page becomes a separate PDF.",
    compare: "Select two PDFs. This checks selectable text page by page; image-only differences are not detected.",
    imagecompress: "Output is JPEG to reduce file size. Transparent areas become white.",
    imageresize: "Set exact pixel dimensions. The image is stretched to fit.",
    extractimages: "Embedded page images are exported as PNG files. Decorative vectors and logos made from text are not images.",
    fillforms: "Fill text boxes and choice fields. Buttons, signatures and JavaScript form logic are not supported yet.",
    redact: "Searches selectable text only. Scanned pages need OCR first. Review the output carefully; this permanently removes matching text and may affect images underneath.",
    repair: "Attempts to rebuild a readable PDF and save a clean copy. Severely damaged or unreadable files may not be recoverable.",
    wordpdf: "Converts readable DOCX paragraphs to PDF. Complex tables, images, fonts and page layout are not preserved.",
    excelpdf: "Prints workbook cell values to PDF. Formulas, charts and original spreadsheet layout are not preserved.",
    heic: "Uses the browser's built-in image decoder. HEIC support depends on the browser and operating system.",
    pdfexcel: "Extracts selectable text and arranges it into XLSX rows. Scans need OCR first; complex tables may need cleanup.",
    pptx: "Creates image-based slides from the selected PDF pages. Slide text is not editable.",
    formcreator: "Adds up to 20 interactive text fields to the first selected page of an existing PDF.",
    chat: "Searches selectable text locally and returns matching passages. It does not generate an AI answer.",
    translate: "Uses Chrome's on-device Translator API. Saves translated text as DOCX without the original layout or images.",
    passport: "Creates a 35 × 45 mm print-sized photo with a white background. The subject is center-cropped; adjust the focal point if needed.",
    qr: "Generates a local QR code for text or URLs up to 53 UTF-8 bytes.",
  };
  if (id === "imagecompress") settings.imagecompress = '<label>JPEG quality<select name=quality><option value=80>Balanced · 80%</option><option value=65>Smaller · 65%</option><option value=45>Smallest · 45%</option></select></label>';
  if (id === "imageresize") settings.imageresize = '<div class=fields><label>Width (px)<input name=width type=number min=1 max=12000 value=1200 required></label><label>Height (px)<input name=height type=number min=1 max=12000 value=1200 required></label></div>';
  if (id === "fillforms") settings.fillforms = '<span id=formStatus role=status>Choose a PDF to inspect its form fields.</span><div id=formFields></div>';
  if (id === "redact") settings.redact = '<label>Exact text to redact<input name=redact maxlength=200 required></label>' + settings.redact;
  const optionsFor = {
    wordpdf:"DOCX file", excelpdf:"XLSX workbook", heic:"HEIC or HEIF image", passport:"JPG or PNG image", qr:"", formcreator:"PDF to add fields to", translate:"PDF to translate", chat:"PDF to search",
  };
  const accepts = acceptFor[id] || (acceptsImages ? (imageTools.includes(id) ? "image/jpeg,image/png" : "image/jpeg,image/png,image/webp") : "application/pdf");
  const needsFile = id !== "qr";
  const filePicker = needsFile ? `<label class=drop tabindex=0 role=button>Choose ${optionsFor[id] || (images ? imageOptimizers.includes(id) ? "JPG, PNG or WebP" : "JPG or PNG" : multiple ? id === "compare" ? "two PDFs" : "PDFs" : "a PDF")} or drop here<input hidden type=file accept="${accepts}" ${multiple || batchAllowed ? "multiple" : ""}></label>` : "";
  const pageSelector = ["merge","images","jpgpdf","pngpdf","imagecompress","imageresize","passport","heic","qr","wordpdf","excelpdf"].includes(id) || ["compress", "protect", "metadata", "sign", "annotate","compare","fillforms"].includes(id) ? "" : '<label>Pages<input id=spec placeholder="All pages or e.g. 3, 1-2"></label>';
  body.innerHTML = `<h2 id=dialog-title>${tools.find((t) => t[0] === id)[1]}</h2><small>Local processing · Up to 100 MiB and 1,500 pages</small><form><fieldset>${filePicker}<div id=list></div><div class="options">${id === "qr" ? '<label>Text or URL<input name=value maxlength=53 required placeholder="https://example.com"></label>' : id === "wordpdf" || id === "excelpdf" ? "" : id === "chat" ? '<label>Your question<input name=question maxlength=300 required placeholder="What does the document say about…?"></label>' : id === "translate" ? '<div class=fields><label>From<select name=source><option value=en>English</option><option value=es>Spanish</option><option value=fr>French</option><option value=de>German</option><option value=hi>Hindi</option></select></label><label>To<select name=target><option value=es>Spanish</option><option value=fr>French</option><option value=de>German</option><option value=hi>Hindi</option><option value=en>English</option></select></label></div>' : id === "passport" ? '<div class=fields><label>Horizontal subject position (%)<input name=focusX type=number min=0 max=100 value=50></label><label>Vertical subject position (%)<input name=focusY type=number min=0 max=100 value=50></label></div>' : id === "formcreator" ? '<label>Field names (one per line or comma-separated)<textarea name=fields required rows=5 placeholder="Full name&#10;Email&#10;Date"></textarea></label>' : settingsFor(id) || settings[id] || ""}</div>${pageSelector}<div id=preview hidden></div></fieldset><div class=actions><button class=cta id=run>Process locally</button><div id=busy hidden><progress aria-label="Processing progress" max=1></progress><button type=button id=cancel>Cancel</button></div><output aria-live=polite></output></div></form>`;
  modal.showModal();
  const out = $("output"),
    drop = $(".drop"),
    picker = $("input[type=file]");

  const spec = $("#spec");
  if (id === "unlock") { const label=document.createElement("label"); label.textContent="Known password"; const input=document.createElement("input"); input.id="unlock-password"; input.type="password"; input.autocomplete="current-password"; input.required=true; label.append(input); document.querySelector(".options").append(label); }
  if (id === "compress") {
    const quality = $("#quality");
    quality.onchange = () =>
      ($("#warning").textContent =
        quality.value === "safe"
          ? "Keeps selectable text. The result may exceed the target."
          : "If needed, pages will become JPEG images. This removes selectable text, links and forms. The result may exceed the target.");
    quality.onchange();
  }
  function draw() {
    clear();
    preview?.dispose();
    preview = null;
    if (spec) spec.value = "";
    $("#list").replaceChildren();
    files.forEach((file, i) => {
      const row = document.createElement("div");
      row.className = "item";
      const label = document.createElement("span");
      label.textContent = file.name + " · " + size(file.size);
      row.append(label);
      if (id === "merge") {
        const view = document.createElement("button");
        view.type = "button";
        view.textContent = "Preview";
        view.onclick = () => showPreview(i);
        row.append(view);
      }
      for (const [delta, symbol, title] of [
        [-1, "↑", "Move up"],
        [1, "↓", "Move down"],
        [0, "×", "Remove"],
      ]) {
        if (!files[i + delta]) continue;
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = symbol;
        b.title = title;
        b.onclick = () => {
          files.splice(i, 1);
          if (delta) files.splice(i + delta, 0, file);
          draw();
        };
        row.append(b);
      }
      $("#list").append(row);
    });
    if (files.length && !images && id !== "compare" && !["wordpdf", "excelpdf"].includes(id)) showPreview(0);
  }

  function showPreview(i) {
    preview?.dispose();
    if (["sign", "annotate"].includes(id)) {
      preview = createEditor($("#preview"), files[i], id, clear);
      return;
    }
    preview = createPreview(
      $("#preview"),
      files[i],
      spec,
      id === "organize",
      clear,
    );
    if (id === "merge") $("#preview strong").textContent = "File " + (i + 1);
  }
  function loadFormFields(file) {
    fieldWorker?.terminate();
    const task = (fieldWorker = new Worker("engine.js", { type: "module" }));
    const status = $("#formStatus"), fieldsRoot = $("#formFields");
    task.onerror = () => { if (fieldWorker === task) { task.terminate(); fieldWorker = null; status.textContent = "Unable to inspect PDF form fields."; } };
    task.onmessage = ({ data }) => {
      if (task !== fieldWorker) return;
      if (data.ready) { task.postMessage({ files: [file], id: "fields" }); return; }
      if (data.error) { status.textContent = data.error; task.terminate(); fieldWorker = null; return; }
      if (!data.fields) return;
      task.terminate(); fieldWorker = null;
      fieldsRoot.replaceChildren();
      if (!data.fields.length) { status.textContent = "No supported text, choice or checkbox fields were found."; return; }
      status.textContent = data.fields.length + " supported fields found.";
      for (const field of data.fields) {
        const label = document.createElement("label"); label.textContent = field.label;
        let input;
        if (field.type === "choice") {
          input = document.createElement("select");
          for (const value of field.options) { const option = document.createElement("option"); option.value = option.textContent = value; input.append(option); }
          input.value = field.value;
        } else {
          input = document.createElement("input"); input.type = field.type === "checkbox" ? "checkbox" : "text";
          if (input.type === "checkbox") input.checked = field.value; else input.value = field.value || "";
        }
        input.name = "field:" + field.name; label.append(input); fieldsRoot.append(label);
      }
    };
  }
  function add(items) {
    if (worker) return;
    const incoming = Array.from(items);
    if (!incoming.length) return;
    const next = multiple ? files.concat(incoming) : incoming;
    try {
      if (id === "compare" && next.length > 2) throw Error("Choose exactly two PDFs.");
      if (!multiple && !batchAllowed && next.length > 1)
        throw Error("Choose one file at a time.");
      if (id === "wordpdf" || id === "excelpdf") {
        const ext = id === "wordpdf" ? /\.docx$/i : /\.xlsx$/i;
        if (next.some((file) => !ext.test(file.name))) throw Error(id === "wordpdf" ? "Choose a DOCX file." : "Choose an XLSX workbook.");
        if (next.some((file) => !file.size) || next.reduce((total, file) => total + file.size, 0) > 100 * 1024 ** 2) throw Error("Choose a non-empty file up to 100 MiB.");
      } else if (id === "heic") {
        if (next.some((file) => !/\.(heic|heif)$/i.test(file.name))) throw Error("Choose a HEIC or HEIF image.");
        if (next.some((file) => !file.size || file.size > 100 * 1024 ** 2)) throw Error("Choose a non-empty image up to 100 MiB.");
      } else {
        validate(next, imageTools.includes(id) ? "pdf-images" : images);
      }
      files = next;
      draw();
      if (id === "fillforms") loadFormFields(files[0]);
    } catch (err) {
      if (!["merge","images"].includes(id)) {
        files = [];
        draw();
      } else clear();
      out.textContent =
        err.message + (files.length ? " Existing files kept." : "");
    }
  }
  if (picker && drop) {
    picker.onchange = () => {
      add(picker.files);
      picker.value = "";
    };
    drop.onkeydown = (e) => {
      if (["Enter", " "].includes(e.key)) {
        e.preventDefault();
        picker.click();
      }
    };
    drop.ondragover = (e) => {
      e.preventDefault();
      drop.classList.add("over");
    };
    drop.ondragleave = () => drop.classList.remove("over");
    drop.ondrop = (e) => {
      e.preventDefault();
      drop.ondragleave();
      add(e.dataTransfer.files);
    };
  }

  $("form").oninput = clear;
  $("#cancel").onclick = () => {
    clear();
    out.textContent = "Cancelled. Your selection is unchanged.";
    preview?.resume();
  };
  $("form").onsubmit = async (e) => {
    e.preventDefault();
    if (worker) return;
    clear();
    if (id !== "qr" && files.length < (id === "merge" ? 2 : 1)) {
      out.textContent =
        id === "merge" ? "Select at least two PDFs." : "Select a file first.";
      return;
    }
    if (id === "compare" && files.length !== 2) { out.textContent = "Select exactly two PDFs to compare."; return; }
    const options = readOptions(id, preview);
    if (id === "unlock") options.password = $("#unlock-password").value;
    if (options.error) {
      out.textContent = options.error;
      return;
    }
    if (id === "translate") {
      if (options.source === options.target) { out.textContent = "Choose two different languages."; return; }
      preview?.pause();
      $("#busy").hidden = false;
      $("#run").hidden = true;
      $("fieldset").disabled = true;
      try {
        const [blob, name] = await translateInPage(files[0], options, spec?.value ?? "", out);
        url = URL.createObjectURL(blob);
        out.textContent = "Translated on this device. Review the translation before relying on it.";
        const link = document.createElement("a");
        link.href = url; link.download = name; link.className = "cta";
        link.textContent = "Download " + name + " · " + size(blob.size);
        out.append(link);
      } catch (error) {
        out.textContent = error.message || "Translation could not be completed.";
      } finally {
        $("#busy").hidden = true;
        $("#run").hidden = false;
        $("fieldset").disabled = false;
        preview?.resume();
      }
      return;
    }
    preview?.pause();
    $("#busy").hidden = false;
    $("#run").hidden = true;
    $("fieldset").disabled = true;
    const bar = $("progress");
    bar.removeAttribute("value");
    out.textContent = "Loading local PDF engine…";
    let jobIndex=0;
    const batch=!["merge","images","jpgpdf","pngpdf","compare"].includes(id)&&files.length>1;
    const results={};
    let batchBytes=0;
    const task = (worker = new Worker("engine.js", { type: "module" }));
    function finish() {
      clear();
      preview?.resume();
    }
    task.onerror = () => {
      if (task !== worker) return;
      finish();
      out.textContent =
        "The PDF engine stopped. Try a smaller document in a current browser.";
    };
    task.onmessage = async ({ data }) => {
      if (task !== worker) return;
      if (data.ready) return startJob();
      if (data.progress) {
        if (data.value === 0 || data.value === 1) bar.removeAttribute("value");
        else bar.value = data.value;
        out.textContent = (batch?"File "+(jobIndex+1)+" of "+files.length+" · ":"")+data.progress;
        return;
      }
      if(batch&&!data.error){
 batchBytes+=data.blob.size;
 if(batchBytes>128*1024**2){finish();out.textContent="Batch output exceeds 128 MiB. Use fewer files.";return}
 results[String(jobIndex+1).padStart(3,"0")+"-"+files[jobIndex].name.replace(/[^a-zA-Z0-9.-]/g,"_")+"-"+data.name]=new Uint8Array(await data.blob.arrayBuffer());
 jobIndex++;
 if(jobIndex<files.length){startJob();return}
 const {zipSync}=await import("./zip.js")
 data={blob:new Blob([zipSync(results,{level:0})]),name:"batch-results.zip",note:files.length+" files processed."}
 }
      finish();
      if (data.error) {
        out.textContent = data.error;
        return;
      }
      const { blob, name, note } = data;
      url = URL.createObjectURL(blob);
      out.textContent = note || "Ready on your device.";
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      a.className = "cta";
      a.textContent = "Download " + name + " · " + size(blob.size);
      if (
        name.endsWith(".pdf") &&
        id !== "protect" &&
        blob.size <= 100 * 1024 ** 2
      ) {
        const review = document.createElement("button");
        review.type = "button";
        review.id = "review";
        review.textContent = "Preview result";
        review.onclick = () => reviewPDF(blob, name);
        out.append(review);
      }
      out.append(a);
    };
    const startJob = () =>
      task.postMessage({
        files:batch?[files[jobIndex]]:files,
        id,
        options,
        spec: spec?.value ?? "",
        angle: Number($("#angle")?.value),
        target: Number($("#target")?.value) * 1024,
        pass: $("#pass")?.value,
        quality: $("#quality")?.value,
      });
  };
};
const route=location.pathname.split("/").pop().replace(".html","");
if(tools.some(t=>t[0]===route)){show();$("#"+route).click()}
import {setupProduct} from "./product.js";
setupProduct(tools);
