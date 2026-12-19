import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname } from "node:path";
import { securityHeaders } from "./security-headers.js";
const types = {
  ".webmanifest":"application/manifest+json",
  ".svg":"image/svg+xml",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".woff2": "font/woff2",
  ".wasm": "application/wasm",
  ".zip": "application/zip",
  ".txt": "text/plain",
};
const port = Number(process.env.PORT || 3000);
createServer(async (req, res) => {
  const path = req.url.split("?")[0];
  const name = path === "/" ? "index.html" : path.slice(1);
  const type = types[extname(name)];
  if (!["GET", "HEAD"].includes(req.method) || !type || !/^[\w.-]+$/.test(name))
    return res.writeHead(404, securityHeaders).end();
  try {
    const data = await readFile("dist/" + name);
    res
      .writeHead(200, { ...securityHeaders, "Content-Type": type, "Cache-Control": "no-cache" })
      .end(data);
  } catch {
    res.writeHead(404, { ...securityHeaders, "Content-Type": "text/plain; charset=utf-8" }).end("Run npm run build first.");
  }
}).listen(port, "127.0.0.1", () =>
  console.log("PDFZero running at http://127.0.0.1:" + port),
);
