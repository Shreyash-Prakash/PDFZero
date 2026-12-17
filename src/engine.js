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
    if (id === "text") {
      const text = page.toStructuredText("preserve-whitespace");
      const value = text.asText();
      text.destroy();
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
    id !== "text" && selected.length > 1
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
    if (id === "text") {
      if (data.trim()) hasText = true;
      append(new TextEncoder().encode((index ? "\n\n" : "") + data));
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
  return [new Blob(chunks), zip ? "pages.zip" : "extracted.txt"];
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
  if (id === "images" || id === "merge") return combine(files, id === "images");
  progress("Opening document", 0, 1);
  const { doc, bytes } = await open(files[0]);
  const pdf = (doc, name) => [save(doc), name + ".pdf"];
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
    ["watermark", "number", "crop", "metadata", "sign", "annotate"].includes(id)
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
    validate(data.files, data.id === "images");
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
