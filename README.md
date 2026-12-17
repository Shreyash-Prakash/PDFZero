# PDFZero

Seventeen browser-based PDF tools. Files are processed locally in Web Workers. The light or dark theme preference is stored in local storage. There are no upload endpoints, external fonts or analytics.

## Run locally

Use Node 22+ and npm on Windows, macOS or Linux.

    npm ci
    npm run build
    npm start

Open http://127.0.0.1:3000. Set PORT to change the development port. Rebuild after editing src/. For production, serve only dist/ using HTTPS with the application/wasm MIME type for .wasm files. The included Node server binds to loopback for development.

## Tool order

The home page ranks Merge, Compress, Split, PDF to JPG, PDF to PNG, and Images to PDF first. The remaining tools follow with rotate, organize, protect, sign, annotate, page numbers, watermark, OCR, extract text, crop, and metadata removal. This is a practical discovery order based on the frequently used tool groupings shown by [PDF24](https://tools.pdf24.org/en/all-tools) and the core tool sets emphasized by [iLovePDF](https://www.ilovepdf.com/). These sites do not publish per-tool usage counts, so treat the order as a qualitative estimate rather than measured usage data.

## Working with pages

Select a PDF to load thumbnails. Each preview batch contains at most 12 pages. Use the arrows beside the page count to change batches. Click a thumbnail to exclude or restore it. In Organize, drag pages, use the touch handle or move them with the arrows. Enter a list such as 3, 1-2 for larger moves. Blank selects all pages in their original order. Reset restores all pages. In Merge, use Preview on a file row to inspect it.

Compression preserves the text layer by default. High, Balanced and Smallest permit conversion to JPEG pages when optimization alone misses the requested size. Each preset sets a minimum JPEG quality of 85, 56 or 26 respectively. Flattening removes selectable text, interactive forms and links. A target size is never guaranteed. Check results before relying on them. Rewriting PDFs can invalidate signatures or affect links and forms. Use unlocked PDFs. Extract text requires a text layer.

## Editing, OCR and cleanup

Choose **View all** or search for a tool. Process locally creates a new file. **Preview result** displays unprotected PDF outputs up to 100 MiB before download.

- **Watermark PDF** adds centered horizontal or diagonal text with size, color and opacity controls. Use basic Latin or Latin-1 characters.
- **Page numbers** supports six positions, three formats, a starting number, size and color. Numbers follow the specified page order.
- **Crop PDF** sets visible margins as percentages. Hidden content remains in the file and can be recovered.
- **Sign PDF** draws vector strokes on the page. A drawn mark provides no certificate or identity verification.
- **Annotate PDF** creates PDF highlights, ink and note annotations. Use Undo or Clear page before processing. Added marks stay in memory until the file is replaced or the dialog closes. Save annotations in batches of up to 500.
- **OCR scanned PDF** runs Tesseract on-device for printed English. Choose plain text or a searchable copy of the original with invisible words on selected pages. Select only scanned pages to avoid duplicate text layers. Review the results for recognition errors. The PDF search layer approximates punctuation and accented letters. The OCR engine and English data are served locally on demand.
- **Remove metadata** clears the document Info dictionary and document and page XMP streams. Review comments, images, attachments, form values and visible content separately before sharing.

## Resource limits

Each job supports up to 100 files, 100 MiB total input, 1,500 pages and 128 MiB output. Individual input images are limited to 40 megapixels. Page rendering scales down to approximately 12 megapixels and 8,000 pixels per edge. ZIP exports accumulate page chunks locally. These limits reduce memory pressure but cannot cap the memory needed to decode a complex document. On constrained devices, use smaller files or export fewer pages at a time.

Progress reflects the current file, page or compression attempt. Loading and single-step operations may show an indeterminate bar. Cancel stops the job and keeps the selection. Closing the tool terminates workers and releases download and preview URLs. This does not securely erase memory or delete downloads. The host may log requests for app assets. Offline access is not guaranteed.

## Verify

Run `npm test` for the page parser and job limits. To run the browser suite, start the app on port 3000 and use a separate Python environment.

    python -m pip install playwright pymupdf
    python -m playwright install chromium
    python test.py

Set CHROME to an existing Chrome or Chromium executable to skip the browser installation. The tests use generated files.

## License

AGPL-3.0 under LICENSE. MuPDF is provided under the AGPL. Keep the corresponding source available for network users, including changes when applicable. Review licensing before commercial distribution. Dependency versions and sources are pinned in package-lock.json. The build adapts the Tesseract.js Core module entry point and packages the English data from @tesseract.js-data/eng for local use. The build copies library notices into dist/ and the licenses/ folder in PDFZero.zip.
## Offline app and batch jobs

The app caches its page, scripts, styles and icons first. Large PDF and OCR engines are cached on demand when their tool is used, which makes the first visit much faster. Wait for the app files to finish caching before relying on offline access. Browser storage eviction or clearing site data removes offline availability. Install app appears when supported by the browser.

Each tool has a static URL such as rotate.html. Deploy the full dist folder to preserve those URLs. Generated pages include tool titles and descriptions.

Select multiple PDFs in supported tools to apply the same options sequentially and receive a ZIP. Sign and Annotate edit one document at a time. Merge and Images to PDF combine the selected inputs. Batch output is limited to 128 MiB.

The language menu translates tool names into Hindi and Spanish. Detailed controls, help and processing messages currently use English. Keyboard focus indicators, a skip link and reduced-motion support are included. Drawing tools require pointer input.

Run phase3_test.py in the same Python test environment for offline, batch, route and language checks.
