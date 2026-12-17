import TesseractCore from "./ocr-core.js";
import { unzipSync } from "./zip.js";
import { checkSize } from "./shared.js";
import { overlay } from "./pdf-edits.js";

// Tesseract TSV word boxes are measured from the top-left of the raster.
function addWords(doc, page, rows, sx, sy) {
  const layer = overlay(doc, page);
  for (const row of rows.split("\n")) {
    const fields = row.split("\t");
    if (fields[0] !== "5") continue;
    const [left, top, width, height] = fields.slice(6, 10).map(Number);
    const word = fields[11]
      ?.trim()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[‘’]/g, "'")
      .replace(/[“”]/g, '"')
      .replace(/[–—]/g, "-")
      .replace(/[^ -~]/g, "?");
    if (!word || !width || !height) continue;
    layer.text(
      word,
      left * sx,
      (top + height * 0.93) * sy,
      height * sy,
      "left",
      0,
      "#000000",
      true,
      width * sx,
    );
  }
  layer.finish();
}
export async function recognize(doc, selected, options, progress, render) {
  progress("Loading English OCR on this device…", 0, 1);
  const [core, response] = await Promise.all([
    TesseractCore(),
    fetch("./english.zip"),
  ]);
  if (!response.ok)
    throw Error("The local English OCR data is missing. Rebuild PDFZero.");
  core.FS.writeFile(
    "/eng.traineddata",
    unzipSync(new Uint8Array(await response.arrayBuffer()))["eng.traineddata"],
  );
  const api = new core.TessBaseAPI();
  if (api.Init("/", "eng", 1) !== 0)
    throw Error("Cannot initialize English OCR.");
  api.SetPageSegMode(3);
  let found = false,
    total = 0;
  const chunks = [];
  for (const [index, i] of selected.entries()) {
    progress(
      "Reading page " +
        (i + 1) +
        " · " +
        (index + 1) +
        " of " +
        selected.length,
      index,
      selected.length,
    );
    const page = doc.loadPage(i);
    const { pix, w, h } = render(page, 3, 3600);
    const width = pix.getWidth(),
      height = pix.getHeight(),
      stride = pix.getStride();
    const pixels = pix.getPixels();
    const ptr = core._malloc(pixels.length);
    if (!ptr) throw Error("Insufficient memory for OCR.");
    try {
      core.HEAPU8.set(pixels, ptr);
      pix.destroy();
      api.SetImage(ptr, width, height, 3, stride);
      api.SetSourceResolution(Math.max(70, Math.round((72 * width) / w)));
      if (api.Recognize(null) !== 0)
        throw Error("Unable to read page " + (i + 1));
      const text = api.GetUTF8Text().trim();
      if (text) found = true;
      if (options.output === "pdf") {
        if (text) addWords(doc, page, api.GetTSVText(0), w / width, h / height);
      } else {
        const chunk = new TextEncoder().encode((index ? "\n\n" : "") + text);
        total += chunk.length;
        checkSize(total);
        chunks.push(chunk);
      }
    } finally {
      api.Clear();
      core._free(ptr);
      page.destroy();
    }
  }
  api.End();
  if (!found)
    throw Error("No words recognized. Try a clearer, upright English scan.");
  return options.output === "pdf"
    ? null
    : new Blob(chunks, { type: "text/plain;charset=utf-8" });
}
