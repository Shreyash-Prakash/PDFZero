import {
  extraTools,
  settingsFor,
  createEditor,
  readOptions,
} from "./editing.js";
import { validate } from "./shared.js";
import { createPreview, reviewPDF } from "./preview.js";
const $ = (s) => document.querySelector(s),
  modal = $("dialog"),
  body = $("#body");
const privacyDialog = $("#privacy-dialog");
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
  ["wordpdf", "Word to PDF", "Convert DOCX files to PDF.", "file-text"], ["excelpdf", "Excel to PDF", "Convert spreadsheets to PDF.", "sheet"], ["heic", "HEIC to PDF", "Convert iPhone photos to PDF.", "image"],
  ["pdfword", "PDF to Word", "Export PDF documents to DOCX.", "file-text"], ["pdfexcel", "PDF to Excel", "Extract tables to spreadsheets.", "sheet"], ["pptx", "PDF to PowerPoint", "Turn PDF pages into slides.", "presentation"], ["markdown", "PDF to Markdown", "Extract structured Markdown text.", "code-xml"], ["extractimages", "Extract Images", "Save images embedded in a PDF.", "images"],
  ["deletepages", "Delete Pages", "Remove selected pages from a PDF.", "file-minus-2"], ["compare", "Compare PDFs", "Find visual differences between files.", "git-compare"], ["imagecompress", "Image Compressor", "Reduce JPG, PNG, and WebP size.", "image-down"], ["imageresize", "Image Resizer", "Resize images to exact dimensions.", "scan"],
  ["fillforms", "Fill PDF Forms", "Fill interactive PDF form fields.", "list-checks"], ["formcreator", "Form Creator", "Add fillable fields to a PDF.", "square-pen"], ["headerfooter", "Header & Footer", "Add text to every page.", "panel-top"],
  ["unlock", "Unlock PDF", "Remove a password you know.", "lock-open"], ["redact", "Redact PDF", "Permanently cover sensitive details.", "scan-eye"], ["flatten", "Flatten PDF", "Flatten forms and annotations.", "layers-2"], ["bates", "Bates Numbering", "Add sequential legal page numbers.", "badge"],
  ["chat", "Chat with PDF", "Ask questions about a document.", "messages-square"], ["translate", "Translate PDF", "Translate document text.", "languages"], ["reader", "PDF Reader", "Read PDFs with page navigation.", "book-open"], ["passport", "Passport Photo", "Make passport and visa photos.", "contact-round"], ["qr", "QR Generator", "Create QR codes for links and Wi-Fi.", "qr-code"], ["repair", "Repair PDF", "Recover damaged PDF documents.", "file-warning"],
];
let category = "All tools",
  worker,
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
const implemented = new Set(["merge","compress","split","jpg","png","images","rotate","organize","protect","sign","annotate","number","watermark","ocr","text","crop","metadata"]);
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
  const multiple = ["merge","images"].includes(id),
    images = id === "images",
    batchAllowed = !["merge", "images", "sign", "annotate"].includes(id);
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
    text: "Requires a text layer. Scanned pages are skipped.",
    split: "Each selected page becomes a separate PDF.",
  };
  body.innerHTML = `<h2 id=dialog-title>${tools.find((t) => t[0] === id)[1]}</h2><small>Local processing · Up to 100 MiB and 1,500 pages</small><form><fieldset><label class=drop tabindex=0 role=button>Choose ${images ? "JPG or PNG" : multiple ? "PDFs" : "a PDF"} or drop here<input hidden type=file accept="${images ? "image/jpeg,image/png" : "application/pdf"}" ${multiple || batchAllowed ? "multiple" : ""}></label><div id=list></div><div class="options">${settingsFor(id) || settings[id] || ""}</div>${["merge","images"].includes(id) || ["compress", "protect", "metadata", "sign", "annotate"].includes(id) ? "" : '<label>Pages<input id=spec placeholder="All pages or e.g. 3, 1-2"></label>'}<div id=preview hidden></div></fieldset><div class=actions><button class=cta id=run>Process locally</button><div id=busy hidden><progress aria-label="Processing progress" max=1></progress><button type=button id=cancel>Cancel</button></div><output aria-live=polite></output></div></form>`;
  modal.showModal();
  const out = $("output"),
    drop = $(".drop"),
    picker = $("input[type=file]");

  const spec = $("#spec");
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
    if (files.length && !images) showPreview(0);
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
  function add(items) {
    if (worker) return;
    const incoming = Array.from(items);
    if (!incoming.length) return;
    const next = multiple ? files.concat(incoming) : incoming;
    try {
      if (!multiple && !batchAllowed && next.length > 1)
        throw Error("Choose one file at a time.");
      validate(next, images);
      files = next;
      draw();
    } catch (err) {
      if (!["merge","images"].includes(id)) {
        files = [];
        draw();
      } else clear();
      out.textContent =
        err.message + (files.length ? " Existing files kept." : "");
    }
  }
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

  $("form").oninput = clear;
  $("#cancel").onclick = () => {
    clear();
    out.textContent = "Cancelled. Your selection is unchanged.";
    preview?.resume();
  };
  $("form").onsubmit = (e) => {
    e.preventDefault();
    if (worker) return;
    clear();
    if (files.length < (id === "merge" ? 2 : 1)) {
      out.textContent =
        id === "merge" ? "Select at least two PDFs." : "Select a file first.";
      return;
    }
    const options = readOptions(id, preview);
    if (options.error) {
      out.textContent = options.error;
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
    const batch=!["merge","images"].includes(id)&&files.length>1;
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
if(tools.some(t=>t[0]===route)){all=true;show();$("#"+route).click()}
import {setupProduct} from "./product.js";
setupProduct(tools);
