# PDFZero

<p align="center">
  <img src="PDFZero-logo.svg" alt="PDFZero logo" width="220" />
</p>

<p align="center"><strong>Everyday PDF tools. Right on your device.</strong></p>

PDFZero is a browser-based toolkit for organizing, converting, editing, and extracting content from documents. Its catalog has 44 tools, and all 44 now open a working local workflow. Selected files are processed on your device; PDFZero has no document upload endpoint.

## Tools

| Category | Tools |
| --- | --- |
| Organize | Merge PDF, Split PDF, Organize PDF, Rotate PDF, Delete Pages, Compare PDFs |
| Convert | PDF to JPG, PDF to PNG, Images to PDF, JPG to PDF, PNG to PDF, Word to PDF, Excel to PDF, HEIC to PDF, PDF to Word, PDF to Excel, PDF to PowerPoint, PDF to Markdown |
| Edit | Sign PDF, Annotate PDF, Page numbers, Watermark PDF, Crop PDF, Fill PDF Forms, Form Creator, Header & Footer |
| Security | Protect PDF, Remove metadata, Unlock PDF, Redact PDF, Flatten PDF, Bates Numbering |
| Extract | Extract text, OCR scanned PDF, Extract Images |
| Optimize | Compress PDF, Image Compressor, Image Resizer |
| Intelligence | Chat with PDF, PDF Reader, Translate PDF |
| On demand | Passport Photo, QR Generator, Repair PDF |

Search the catalog or filter by category. Tool descriptions explain the output and any limits before processing.

## Conversion and tool limits

- Word to PDF extracts paragraphs from DOCX files. It does not preserve complex layout, tables, images, or fonts. PDF to Word exports selectable text and may not preserve layout.
- Excel to PDF prints cell values. It does not preserve formulas, charts, or spreadsheet layout. PDF to Excel uses selectable text and spacing to estimate rows and columns; scanned pages need OCR first, and complex tables may need cleanup.
- PDF to PowerPoint creates image-based slides, so slide text is not editable. It supports up to 30 selected pages per file.
- HEIC conversion depends on the browser and operating system having a native HEIC decoder.
- Form Creator adds up to 20 interactive text fields to the first selected page of an existing PDF.
- Chat with PDF retrieves relevant passages from selectable text. It does not generate an AI answer.
- Translate PDF uses Chrome's on-device Translator API and saves translated text to DOCX. Language-model availability varies by device and language pair. Original page layout and images are not preserved.
- Passport Photo center-crops an image to 35 × 45 mm at 300 dpi. Adjust the focal point to position the subject. Background removal is not included.
- QR Generator creates SVG codes for up to 53 UTF-8 bytes.
- Redaction removes matching selectable text. Scanned pages need OCR first; review redacted output before sharing.

PDFZero jobs support up to 100 files, 100 MiB of combined input, 1,500 pages, and 128 MiB of output. Work with smaller files on memory-constrained devices. Compression targets are estimates. Cropping hides page content but does not remove it. Rewriting a PDF can affect digital signatures, links, or forms.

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

PDFZero has no document upload endpoint or analytics. Files selected for conversion and editing stay on the device. The host may log IP addresses and requests for application assets, and the browser may cache those assets. Chrome may download an on-device translation model the first time Translate PDF is used; document text is translated in the browser.

The app shell and PDF engines are cached for offline use. Large engines are loaded on demand, so open each tool you need while online before relying on it offline. Translation may need Chrome to download its language model. Browser storage eviction or clearing site data removes the cached app. Offline access depends on browser support and available storage.

## Checks

Run the JavaScript checks with:

```sh
npm test
```

The browser regression suite currently covers the original 34 PDF and image tools. It requires Python, Playwright, PyMuPDF, and Chromium:

```sh
python -m pip install playwright pymupdf
python -m playwright install chromium
python test.py
```

The newer document and utility workflows are not covered by that suite yet. Set `CHROME` to an existing Chrome or Chromium executable to skip the browser installation. Run offline, batch, route, and language checks with `python phase3_test.py` in the same Python environment.

## Languages and accessibility

Tool names are available in English, Hindi, and Spanish. Detailed controls and processing messages are currently in English. The interface includes keyboard focus indicators, a skip link, reduced-motion support, and responsive layouts. Drawing tools require pointer input.

## License

PDFZero is distributed under the GNU Affero General Public License v3.0; see [LICENSE](LICENSE). MuPDF is also provided under the AGPL. For network use, make the corresponding source available as required by the license. Review the licenses of bundled dependencies before redistribution or commercial distribution; notices are included in the generated `dist/` directory and downloadable archive.
