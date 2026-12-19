export const MiB = 1024 ** 2,
  maxPages = 1500,
  batchSize = 12;
export function validate(files, images = false) {
  if (!files.length) throw Error("Select a file first.");
  if (files.length > 100) throw Error("Choose up to 100 files at once.");
  if (files.some((f) => !(images ? (images === "pdf-images" ? /\.(png|jpe?g)$/i : /\.(png|jpe?g|webp)$/i) : /\.pdf$/i).test(f.name)))
    throw Error("Unsupported file type.");
  if (files.some((f) => !f.size))
    throw Error("Empty file. Choose another file.");
  if (files.reduce((total, f) => total + f.size, 0) > 100 * MiB)
    throw Error("Choose up to 100 MiB of files per job.");
}
export function checkPages(n) {
  if (!n) throw Error("This file has no readable pages.");
  if (n > maxPages)
    throw Error(
      "Use a smaller document. The limit is " + maxPages + " pages per job.",
    );
}
export function checkSize(n) {
  if (n > 128 * MiB)
    throw Error("Output exceeds 128 MiB. Try fewer pages or smaller files.");
}
export function pages(spec, n) {
  if (!spec.trim()) return Array.from({ length: n }, (_, i) => i);
  const out = [];
  for (const token of spec.split(",")) {
    const pair = token.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/);
    if (!pair) throw Error("Use page numbers or ranges, like 1, 3-5.");
    const a = +pair[1],
      b = +(pair[2] || a);
    if (!a || b < a || b > n || out.length + b - a >= n)
      throw Error("Choose up to " + n + " pages, numbered 1 to " + n + ".");
    for (let p = a; p <= b; p++) out.push(p - 1);
  }
  if (new Set(out).size !== out.length)
    throw Error("Select each page only once.");
  return out;
}
