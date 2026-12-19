import { editPDF } from "./pdf-edits.js";
import m from "./mupdf.js";
import { Zip, ZipPassThrough } from "./zip.js";
import { validate, checkSize, checkPages, pages, batchSize } from "./shared.js";

function save(doc, opts = "garbage=2,compress=yes") {
  const buf = doc.saveToBuffer(opts);
  try {
    const bytes = buf.asUint8Array();
    checkSize(bytes.length);
    return bytes.slice();
  } finally {
    buf.destroy();
  }
}
function progress(label, done, total) {
  postMessage({ progress: label, value: done / total });
}
async function open(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const doc = new m.PDFDocument(bytes);
  if (doc.needsPassword()) throw Error("Please use an unlocked PDF.");
  checkPages(doc.countPages());
  return { doc, bytes };
}
async function openUnlocked(file, password) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const doc = new m.PDFDocument(bytes);
  if (doc.needsPassword() && !doc.authenticatePassword(password || "")) {
    doc.destroy();
    throw Error("That password did not unlock this PDF.");
  }
  checkPages(doc.countPages());
  return { doc, bytes };
}
function imagePage(doc, bytes, w, h) {
  const img = new m.Image(bytes);
  if (img.getWidth() * img.getHeight() > 40000000)
    throw Error("Use images up to 40 megapixels.");
  w ||= img.getWidth() * 0.75;
  h ||= img.getHeight() * 0.75;
  const r = doc.addPage(
    [0, 0, w, h],
    0,
    { XObject: { Im: doc.addImage(img) } },
    "q " + w + " 0 0 " + h + " 0 0 cm /Im Do Q",
  );
  doc.insertPage(-1, r);
  img.destroy();
}
function render(page, scale, edge = 8000) {
  const [x, y, X, Y] = page.getBounds(),
    w = X - x,
    h = Y - y;
  if (!(w > 0 && h > 0 && Number.isFinite(w * h)))
    throw Error("Invalid page dimensions.");
  scale = Math.min(scale, Math.sqrt(12000000 / (w * h)), edge / Math.max(w, h));
  return {
    pix: page.toPixmap(
      m.Matrix.scale(scale, scale),
      m.ColorSpace.DeviceRGB,
      false,
    ),
    w,
    h,
  };
}

async function preview({ files, indices, detail }) {
  const { doc } = await open(files[0]);
  const count = doc.countPages();
  postMessage({ count });
  for (const i of (indices || pages("", count)).slice(0, batchSize)) {
    const page = doc.loadPage(i);
    const { pix, w } = render(page, detail ? 3 : 2, detail ? 1600 : 240);
    const thumb = pix.asJPEG(detail ? 92 : 80);
    postMessage({ i, thumb, w }, [thumb.buffer]);
    pix.destroy();
    page.destroy();
  }
  doc.destroy();
  postMessage({ complete: true });
}

function compress(doc, target, original, quality) {
  progress("Optimizing PDF", 0, 1);
  let best = original,
    flattened = false;
  const optimized = save(doc);
  if (optimized.length < best.length) best = optimized;
  const presets = {
    safe: [],
    high: [[2, 85]],
    balanced: [
      [2, 85],
      [1.5, 72],
      [1.2, 56],
    ],
    small: [
      [2, 85],
      [1.5, 72],
      [1.2, 56],
      [0.85, 38],
      [0.6, 26],
    ],
  };
  const attempts = presets[quality] || [];
  const count = doc.countPages();
  for (const [step, [scale, q]] of attempts.entries()) {
    if (best.length <= target) break;
    const result = new m.PDFDocument();
    let total = 0;
    for (let i = 0; i < count; i++) {
      progress(
        "JPEG " + q + "% · Page " + (i + 1) + " of " + count,
        step * count + i,
        attempts.length * count,
      );
      const page = doc.loadPage(i),
        { pix, w, h } = render(page, scale);
      const jpg = pix.asJPEG(q);
      pix.destroy();
      page.destroy();
      total += jpg.length;
      if (total > best.length) break;
      imagePage(result, jpg, w, h);
    }
    if (result.countPages() === count) {
      const candidate = save(result);
      if (candidate.length < best.length) {
        best = candidate;
        flattened = true;
      }
    }
    result.destroy();
  }
  return [
    best,
    "compressed.pdf",
    (best.length <= target ? "Target met. " : "Target missed. ") +
      (best === original
        ? "Original is smallest."
        : flattened
          ? "Flattened to images."
          : "Kept original text layer."),
  ];
}

async function combine(files, images) {
  const out = new m.PDFDocument();
  for (const [index, file] of files.entries()) {
    progress(
      "File " + (index + 1) + " of " + files.length,
      index,
      files.length,
    );
    if (images) {
      imagePage(out, new Uint8Array(await file.arrayBuffer()));
      continue;
    }
    const { doc } = await open(file);
    const count = doc.countPages();
    checkPages(out.countPages() + count);
    const map = out.newGraftMap();
    for (let i = 0; i < count; i++) {
      if (i % 10 === 0)
        progress(
          "File " + (index + 1) + " · Page " + (i + 1) + " of " + count,
          index + i / count,
          files.length,
        );
      map.graftPage(-1, doc, i);
    }
    map.destroy();
    doc.destroy();
  }
  progress("Saving PDF", 1, 1);
  return [save(out), images ? "images.pdf" : "merged.pdf"];
}

async function processImage(file, id, options) {
  if (typeof OffscreenCanvas === "undefined" || typeof createImageBitmap === "undefined")
    throw Error("This browser does not support local image editing. Try the latest Chrome, Edge, Firefox or Safari.");
  const bitmap = await createImageBitmap(file);
  try {
    if (bitmap.width * bitmap.height > 40000000) throw Error("Use images up to 40 megapixels.");
    const width = id === "imageresize" ? options.width : bitmap.width;
    const height = id === "imageresize" ? options.height : bitmap.height;
    if (![width, height].every((n) => Number.isInteger(n) && n > 0 && n <= 12000) || width * height > 40000000)
      throw Error("Set dimensions up to 12,000 px per side and 40 megapixels total.");
    const canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext("2d", { alpha: false });
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(bitmap, 0, 0, width, height);
    const blob = await canvas.convertToBlob({ type: "image/jpeg", quality: (options.quality || 80) / 100 });
    checkSize(blob.size);
    if (id === "imagecompress" && blob.size >= file.size)
      return [new Uint8Array(await file.arrayBuffer()), file.name, "The original is already smaller than the compressed JPEG. Kept it unchanged."];
    return [new Uint8Array(await blob.arrayBuffer()), id === "imagecompress" ? "compressed.jpg" : "resized.jpg"];
  } finally { bitmap.close(); }
}

function exportPage(doc, i, id) {
  if (id === "split") {
    const one = new m.PDFDocument();
    one.graftPage(-1, doc, i);
    const bytes = save(one);
    one.destroy();
    return bytes;
  }
  const page = doc.loadPage(i);
  try {
    if (id === "text" || id === "markdown") {
      const text = page.toStructuredText("preserve-whitespace");
      const value = text.asText();
      text.destroy();
      if (id === "text") return value;
      return value;
    }
    const { pix } = render(page, 2);
    const bytes = id === "png" ? pix.asPNG() : pix.asJPEG(90);
    pix.destroy();
    return bytes;
  } finally {
    page.destroy();
  }
}

// Store one page at a time in Blob chunks, avoiding a second full ZIP buffer.
function exportPages(doc, selected, id) {
  const chunks = [];
  let size = 0,
    hasText = false;
  function append(data) {
    size += data.length;
    checkSize(size);
    chunks.push(new Blob([data]));
  }
  const zip =
    !["text", "markdown"].includes(id) && selected.length > 1
      ? new Zip((error, chunk) => {
          if (error) throw error;
          append(chunk);
        })
      : null;
  for (const [index, i] of selected.entries()) {
    progress(
      "Page " + (index + 1) + " of " + selected.length,
      index,
      selected.length,
    );
    const name =
      "page-" +
      String(i + 1).padStart(4, "0") +
      "." +
      (id === "split" ? "pdf" : id);
    const data = exportPage(doc, i, id);
    if (id === "text" || id === "markdown") {
      if (data.trim()) hasText = true;
      append(new TextEncoder().encode((index ? "\n\n" : "") + (id === "markdown" ? "## Page " + (i + 1) + "\n\n" : "") + data));
    } else if (zip) {
      checkSize(size + data.length);
      const entry = new ZipPassThrough(name);
      zip.add(entry);
      entry.push(data, true);
    } else {
      checkSize(data.length);
      return [data, name];
    }
  }
  if (zip) zip.end();
  else if (!hasText)
    throw Error("No text layer found. Scanned documents require OCR.");
  return [new Blob(chunks), zip ? "pages.zip" : id === "markdown" ? "document.md" : "extracted.txt"];
}

function comparePDFs(files) {
  return Promise.all(files.map(open)).then(([left, right]) => {
    try {
      const a = left.doc, b = right.doc;
      const total = Math.max(a.countPages(), b.countPages());
      const lines = ["PDFZero selectable-text comparison", ""];
      for (let i = 0; i < total; i++) {
        progress("Comparing page " + (i + 1) + " of " + total, i, total);
        if (i >= a.countPages()) { lines.push("Page " + (i + 1) + ": present only in the second PDF"); continue; }
        if (i >= b.countPages()) { lines.push("Page " + (i + 1) + ": present only in the first PDF"); continue; }
        const pa = a.loadPage(i), pb = b.loadPage(i);
        const sa = pa.toStructuredText("preserve-whitespace"), sb = pb.toStructuredText("preserve-whitespace");
        const ta = sa.asText().replace(/\s+/g, " ").trim();
        const tb = sb.asText().replace(/\s+/g, " ").trim();
        sa.destroy(); sb.destroy(); pa.destroy(); pb.destroy();
        lines.push("Page " + (i + 1) + ": " + (ta === tb ? "no selectable-text changes" : "text changed"));
      }
      return [new TextEncoder().encode(lines.join("\n") + "\n"), "comparison.txt", "Selectable text only; image-only changes are not detected."];
    } finally { left.doc.destroy(); right.doc.destroy(); }
  });
}

function extractImages(doc, selected) {
  const images = [];
  for (const [index, i] of selected.entries()) {
    progress("Scanning page " + (index + 1) + " of " + selected.length, index, selected.length);
    const page = doc.loadPage(i), text = page.toStructuredText("preserve-images");
    text.walk({ onImageBlock(_bbox, _transform, image) {
      if (images.length >= 200) throw Error("This PDF contains over 200 embedded images. Select fewer pages.");
      const pix = image.toPixmap();
      try { const png = pix.asPNG(); checkSize(images.reduce((n, item) => n + item.length, png.length)); images.push(png.slice()); }
      finally { pix.destroy(); }
    }});
    text.destroy(); page.destroy();
  }
  if (!images.length) throw Error("No embedded images were found on the selected pages.");
  if (images.length === 1) return [images[0], "image-001.png"];
  const chunks = []; let size = 0;
  const zip = new Zip((error, chunk) => { if (error) throw error; size += chunk.length; checkSize(size); chunks.push(new Blob([chunk])); });
  images.forEach((data, i) => { const entry = new ZipPassThrough("image-" + String(i + 1).padStart(3, "0") + ".png"); zip.add(entry); entry.push(data, true); });
  zip.end();
  return [new Blob(chunks), "images.zip"];
}

async function exportWord(doc, selected) {
  const xmlEscape = (text) => text.replace(/[^\u0009\u000A\u000D\u0020-\uD7FF\uE000-\uFFFD]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const body = [];
  for (const [index, i] of selected.entries()) {
    progress("Extracting page " + (index + 1) + " of " + selected.length, index, selected.length);
    const page = doc.loadPage(i), structured = page.toStructuredText("preserve-whitespace");
    body.push(`<w:p><w:pPr><w:keepNext/></w:pPr><w:r><w:rPr><w:b/></w:rPr><w:t>Page ${i + 1}</w:t></w:r></w:p>`);
    for (const line of structured.asText().split(/\r?\n/))
      body.push(`<w:p><w:r><w:t xml:space="preserve">${xmlEscape(line)}</w:t></w:r></w:p>`);
    structured.destroy(); page.destroy();
  }
  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body.join("")}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr></w:body></w:document>`;
  const contentTypes = `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`;
  const relationships = `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`;
  const { zipSync } = await import("./zip.js");
  const bytes = zipSync({ "[Content_Types].xml": new TextEncoder().encode(contentTypes), "_rels/.rels": new TextEncoder().encode(relationships), "word/document.xml": new TextEncoder().encode(documentXml) });
  checkSize(bytes.length);
  return [bytes, "converted.docx", "Extracted text and page breaks. Original page layout, tables and images may differ."];
}

async function listFormFields(file) {
  const { doc } = await open(file), fields = [];
  try {
    for (let i = 0; i < doc.countPages(); i++) {
      const page = doc.loadPage(i);
      for (const widget of page.getWidgets() || []) {
        if (widget.isReadOnly() || widget.isPushButton()) continue;
        const type = widget.isText() ? "text" : widget.isChoice() ? "choice" : widget.isCheckbox() ? "checkbox" : "unsupported";
        if (type === "unsupported") continue;
        fields.push({ name: widget.getName(), label: widget.getLabel() || widget.getName(), type, value: type === "checkbox" ? widget.getValue() !== "Off" && !!widget.getValue() : widget.getValue(), options: type === "choice" ? widget.getOptions(true) : [] });
      }
      page.destroy();
    }
    return fields;
  } finally { doc.destroy(); }
}
async function process({
  files,
  id,
  spec,
  pass,
  target,
  angle,
  quality,
  options,
}) {
  if (id === "imagecompress" || id === "imageresize") return processImage(files[0], id, options);
  if (["images", "jpgpdf", "pngpdf", "merge"].includes(id)) return combine(files, id !== "merge");
  if (id === "compare") return comparePDFs(files);
  progress("Opening document", 0, 1);
  const { doc, bytes } = id === "unlock" ? await openUnlocked(files[0], options.password) : await open(files[0]);
  const pdf = (doc, name) => [save(doc), name + ".pdf"];
  if (id === "repair") return [save(doc, "garbage=4,compress=yes,clean=yes"), "repaired.pdf", "Readable pages were rebuilt into a clean PDF. Check page order, text and images."];
  if (id === "protect") {
    if (!/^[!-~]{8,32}$/.test(pass) || /[,=]/.test(pass))
      throw Error(
        "Use 8–32 printable ASCII characters without spaces, commas or equals signs.",
      );
    const owner = Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) =>
      x.toString(16).padStart(2, "0"),
    ).join("");
    return [
      save(
        doc,
        "encrypt=aes-256,user-password=" + pass + ",owner-password=" + owner,
      ),
      "protected.pdf",
    ];
  }
  if (id === "compress") return compress(doc, target, bytes, quality);
  const selected = pages(spec, doc.countPages());
  if (id === "pdfword") return exportWord(doc, selected);
  if (id === "deletepages") {
    const keep = new Set(selected);
    for (let i = doc.countPages() - 1; i >= 0; i--) if (!keep.has(i)) doc.deletePage(i);
    return pdf(doc, "pages-removed");
  }
  if (id === "unlock") return [save(doc, "garbage=2,compress=yes,encrypt=none"), "unlocked.pdf"];
  if (id === "flatten") {
    const out = new m.PDFDocument();
    const flattenThese = new Set(selected);
    for (let i = 0; i < doc.countPages(); i++) {
      progress("Flattening page " + (i + 1) + " of " + doc.countPages(), i, doc.countPages());
      if (!flattenThese.has(i)) { out.graftPage(-1, doc, i); continue; }
      const page = doc.loadPage(i), { pix, w, h } = render(page, 1.5);
      const image = pix.asPNG(); pix.destroy(); page.destroy(); imagePage(out, image, w, h);
    }
    return [save(out), "flattened.pdf"];
  }
  if (id === "extractimages") return extractImages(doc, selected);
  if (id === "fillforms") {
    let filled = 0;
    for (let i = 0; i < doc.countPages(); i++) {
      const page = doc.loadPage(i);
      for (const widget of page.getWidgets() || []) {
        const key = "field:" + widget.getName();
        if (!(key in options) || widget.isReadOnly() || widget.isPushButton()) continue;
        if (widget.isText()) widget.setTextValue(String(options[key]));
        else if (widget.isChoice()) widget.setChoiceValue(String(options[key]));
        else if (widget.isCheckbox() && Boolean(options[key]) !== (widget.getValue() !== "Off" && !!widget.getValue())) widget.toggle();
        filled++;
      }
      page.update(); page.destroy();
    }
    if (!filled) throw Error("No supported form fields were changed.");
    return [save(doc, "garbage=2,compress=yes,appearance=yes"), "filled-forms.pdf", filled + " form fields updated."];
  }
  if (id === "redact") {
    const phrase = String(options.redact || "").trim();
    if (!phrase) throw Error("Enter the exact text to redact.");
    let hits = 0;
    for (const [index, i] of selected.entries()) {
      progress("Scanning page " + (index + 1) + " of " + selected.length, index, selected.length);
      const page = doc.loadPage(i);
      for (const quads of page.search(phrase)) {
        const annotation = page.createAnnotation("Redact");
        annotation.setQuadPoints(quads);
        hits++;
      }
      if (page.getAnnotations().some((annot) => annot.getType() === "Redact"))
        page.applyRedactions(true, m.PDFPage.REDACT_IMAGE_PIXELS, m.PDFPage.REDACT_LINE_ART_REMOVE_IF_COVERED, m.PDFPage.REDACT_TEXT_REMOVE);
      page.destroy();
    }
    if (!hits) throw Error("No matching selectable text was found on the selected pages.");
    return [save(doc, "garbage=4,compress=yes"), "redacted.pdf", hits + " matching text areas permanently removed. Review the result before sharing."];
  }
  if (id === "ocr") {
    const { recognize } = await import("./ocr.js");
    const text = await recognize(doc, selected, options, progress, render);
    return text
      ? [text, "recognized.txt"]
      : [
          save(doc),
          "searchable.pdf",
          "Searchable PDF ready. Review recognized text for errors.",
        ];
  }
  if (
    ["watermark", "number", "crop", "metadata", "sign", "annotate", "headerfooter", "bates"].includes(id)
  ) {
    const name = editPDF(doc, id, selected, options, progress);
    return pdf(doc, name);
  }
  if (id === "organize") {
    progress("Reordering pages", 1, 2);
    doc.rearrangePages(selected);
    return pdf(doc, "organized");
  }
  if (id === "rotate") {
    for (const [index, i] of selected.entries()) {
      progress(
        "Rotating page " + (index + 1) + " of " + selected.length,
        index,
        selected.length,
      );
      const p = doc.findPage(i);
      p.put("Rotate", (p.getInheritable("Rotate").asNumber() + angle) % 360);
      p.destroy();
    }
    return pdf(doc, "rotated");
  }

  return exportPages(doc, selected, id);
}
onmessage = async ({ data }) => {
  try {
    validate(data.files, ["images", "jpgpdf", "pngpdf"].includes(data.id) ? "pdf-images" : ["imagecompress", "imageresize"].includes(data.id));
    if (data.id === "fields") { postMessage({ fields: await listFormFields(data.files[0]) }); return; }
    if (data.id === "preview") {
      await preview(data);
      return;
    }
    const [result, name, note] = await process(data);
    const blob = result instanceof Blob ? result : new Blob([result]);
    checkSize(blob.size);
    postMessage({ blob, name, note });
  } catch (err) {
    postMessage({ error: err.message || "Unable to process this file." });
  }
};
// Wait for MuPDF’s asynchronous WebAssembly initialization before sending jobs.
postMessage({ ready: true });
