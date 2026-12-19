# PDFZero

<p align="center">
  <img src="PDFZero-logo.svg" alt="PDFZero logo" width="220" />
</p>

<p align="center"><strong>Everyday PDF tools. Right on your device.</strong></p>

PDFZero is a browser-based toolkit for working with PDF files. PDF and image processing runs locally in your browser; selected files are not sent to a PDFZero upload service. The searchable, filterable catalog contains 44 tools: 34 are available and 10 are marked as coming soon.

## Available tools

| Category | Tools |
| --- | --- |
| Organize | Merge PDF, Split PDF, Organize PDF, Rotate PDF, Delete Pages, Compare PDFs |
| Convert | PDF to JPG, PDF to PNG, Images to PDF, JPG to PDF, PNG to PDF, PDF to Word, PDF to Markdown |
| Edit | Sign PDF, Annotate PDF, Page numbers, Watermark PDF, Crop PDF, Fill PDF Forms, Header & Footer |
| Security | Protect PDF, Remove metadata, Unlock PDF, Redact PDF, Flatten PDF, Bates Numbering |
| Extract | Extract text, OCR scanned PDF, Extract Images |
| Optimize | Compress PDF, Image Compressor, Image Resizer |
| Intelligence | PDF Reader |
| On demand | Repair PDF |

Use the search field or category filters to find a tool. The remaining entries are Word to PDF, Excel to PDF, HEIC to PDF, PDF to Excel, PDF to PowerPoint, Form Creator, Chat with PDF, Translate PDF, Passport Photo, and QR Generator. They are labeled as coming soon and do not process files yet. PDF to Word exports selectable text and may not preserve layout. Compare checks selectable text and does not detect image-only changes. Redaction searches selectable text; scanned PDFs need OCR first.

## Run locally

Requirements: Node.js 22 or later and npm.

```sh
npm ci
npm run build
npm start
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000). Set the `PORT` environment variable to use a different port. After editing files in `src/`, run `npm run build` again.

The included server binds to loopback for local development. `vercel.json` configures Vercel to build the app, publish `dist/`, and apply browser security headers. For another host, serve the complete `dist/` directory over HTTPS, configure `.wasm` files with the `application/wasm` MIME type, and apply the response headers from `vercel.json`. Deploying the full directory preserves the static URLs for implemented tools.

## Privacy and offline use

PDFZero has no document upload endpoint or analytics. Selected files are processed in browser workers on your device. Your browser stores only the theme and language preferences. The site host may log IP addresses and requests for application assets; the browser may cache those assets. Security headers reduce common browser risks, but cannot make parsing an untrusted PDF risk-free or guarantee that every browser or dependency is vulnerability-free.

The app shell and its PDF engines are cached for offline use. Large engines are loaded on demand, so open each tool you need while online before relying on it offline. Browser storage eviction or clearing site data removes the cached app. Offline access depends on browser support and available storage.

## File limits and behavior

- Up to 100 files and 100 MiB of combined input per job.
- Up to 1,500 pages and 128 MiB of generated output per job.
- Input images are limited to 40 megapixels. Page previews scale down to about 12 megapixels and 8,000 pixels per edge.
- Multi-file jobs run sequentially and can create a ZIP. Merge PDF and Images to PDF combine inputs; Sign PDF and Annotate PDF work on one document at a time.
- Compression targets are estimates. Flattening removes selectable text, interactive forms, and links.
- Crop PDF changes visible page margins; hidden content remains in the document.
- OCR currently recognizes printed English on the device. Review the output for recognition errors.

Complex documents and constrained devices can still require more memory than these limits suggest. Rewriting a PDF may affect digital signatures, links, or forms. Work with files you are authorized to edit and review generated documents before sharing them.

## Checks

The complete catalog browser regression suite exercises all 34 available tools with synthetic PDFs and images, checks downloaded results, confirms coming-soon placeholders, and checks invalid inputs, batches, direct routes, mobile layout, preferences, and offline processing. It requires Node.js, Playwright, Chrome, and Python with PyMuPDF for fixture generation:

```sh
python fixtures_test.py
npm run build
node browser.test.mjs
```

Set `CHROME` to your Chrome executable and `PLAYWRIGHT_MODULE` to an installed Playwright module when needed. The runner also supports this workspace's bundled `.test-deps/playwright/driver/package`. Results and downloaded fixtures are saved under the ignored `test-results/` directory. Tests cover generated examples; complex real-world PDFs may behave differently.

Run the JavaScript checks with:

```sh
npm test
```

The browser suite uses generated files and requires Python, Playwright, PyMuPDF, and Chromium:

```sh
python -m pip install playwright pymupdf
python -m playwright install chromium
python test.py
```

Set `CHROME` to an existing Chrome or Chromium executable to use it instead of installing Chromium. Run the offline, batch, route, and language checks with `python phase3_test.py` in the same Python environment.

## Languages and accessibility

Tool names are available in English, Hindi, and Spanish. Detailed controls and processing messages are currently in English. The interface includes keyboard focus indicators, a skip link, reduced motion support, and responsive layouts. Drawing tools require pointer input.

## License

PDFZero is distributed under the GNU Affero General Public License v3.0; see [LICENSE](LICENSE). MuPDF is also provided under the AGPL. For network use, make the corresponding source available as required by the license. Review the licenses of bundled dependencies before redistribution or commercial distribution; their notices are included in the generated `dist/` directory and downloadable archive.
