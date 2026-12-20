// Run npm run build, then generate fixtures with fixtures_test.py first.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import mupdf from 'mupdf';
import { unzipSync, zipSync } from 'fflate';
import { qrSvg } from './src/qr.js';
const require = createRequire(import.meta.url);
let playwright;
try { playwright = require(process.env.PLAYWRIGHT_MODULE || 'playwright'); }
catch (error) { if (process.env.PLAYWRIGHT_MODULE) throw error; playwright = require('./.test-deps/playwright/driver/package'); }
const { chromium } = playwright;
const port = process.env.TEST_PORT || '3025';
const server = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT: port }, stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((res, rej) => { server.stdout.once('data', res); server.once('exit', c => rej(Error('Server exited: '+c))); });
let browser;
const results = [];
const root = resolve('test-results/fixtures');
mkdirSync(root, { recursive: true });
mkdirSync('test-results/outputs', { recursive: true });
const fixture = n => resolve(root, n);
const enc = s => new TextEncoder().encode(s);
writeFileSync(fixture('sample.docx'), zipSync({
  '[Content_Types].xml': enc('<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'),
  '_rels/.rels': enc('<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'),
  'word/document.xml': enc('<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>HELLO LOCAL WORLD</w:t></w:r></w:p></w:body></w:document>')
}));
writeFileSync(fixture('sample.xlsx'), zipSync({
  '[Content_Types].xml': enc('<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'),
  '_rels/.rels': enc('<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'),
  'xl/workbook.xml': enc('<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets></workbook>'),
  'xl/_rels/workbook.xml.rels': enc('<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'),
  'xl/worksheets/sheet1.xml': enc('<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>HELLO LOCAL WORLD</t></is></c></row></sheetData></worksheet>')
}));
writeFileSync(fixture('unsupported.heic'), enc('not-a-real-heic-fixture'));
try {
  browser = await chromium.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const page = await browser.newPage({ acceptDownloads: true, serviceWorkers: 'block' });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const response = await page.goto(`http://127.0.0.1:${port}/`);
  assert.match(response.headers()['content-security-policy'], /frame-ancestors 'none'/);
  await page.locator('.tool').first().waitFor();
  const tools = await page.locator('.tool').evaluateAll(nodes => nodes.map(n => ({ id:n.id, soon:n.textContent.includes('COMING SOON') || n.getAttribute('aria-label')?.includes('coming soon') })));
  assert.equal(tools.length, 44);
  for (const {id, soon} of tools) {
    if(process.env.TEST_TOOLS && !process.env.TEST_TOOLS.split(',').includes(id)) continue;
    try {
      await page.goto(id==='qr' ? `http://127.0.0.1:${port}/qr.html` : `http://127.0.0.1:${port}/`);
      if (id!=='qr') await page.locator('#'+id).click();
      if (soon) { assert.match(await page.locator('#body').innerText(), /future update/); results.push({id,status:'coming soon confirmed'}); continue; }
      let input = ['jpgpdf','passport'].includes(id) ? 'photo.jpg' : ['images','pngpdf','imagecompress','imageresize'].includes(id) ? 'photo.png' : id==='unlock' ? 'locked.pdf' : id==='fillforms' ? 'form.pdf' : ['ocr','extractimages'].includes(id) ? 'scan.pdf' : id==='wordpdf' ? 'sample.docx' : id==='excelpdf' ? 'sample.xlsx' : id==='heic' ? 'unsupported.heic' : 'demo.pdf';
      const multi = ['merge','compare','images','jpgpdf','pngpdf'].includes(id);
      if (id !== 'qr') await page.locator('[type=file]').setInputFiles(multi ? [fixture(input),fixture(input)] : fixture(input));
      if (id==='reader') { await page.locator('.sheet img[src]').first().waitFor(); results.push({id,status:'passed'}); continue; }
      if (id==='protect') await page.locator('#pass').fill('Test12345');
      if (id==='unlock') await page.locator('#unlock-password').fill('Test12345');
      if (id==='redact') await page.locator('[name=redact]').fill('HELLO');
      if (id==='headerfooter') await page.locator('[name=header]').fill('TEST HEADER');
      if (id==='fillforms') { await page.locator('[name="field:customer"]').waitFor(); await page.locator('[name="field:customer"]').fill('Alice Test'); }
      if (id==='organize') await page.locator('#spec').fill('2,1');
      if (id==='deletepages') await page.locator('#spec').fill('2');
      if (id==='imageresize') { await page.locator('[name=width]').fill('200'); await page.locator('[name=height]').fill('100'); }
      if (id==='formcreator') await page.locator('[name=fields]').fill('Full name, Email');
      if (id==='chat') await page.locator('[name=question]').fill('What does HELLO LOCAL WORLD say?');
      if (id==='qr') await page.locator('[name=value]').fill('https://pdfzero.test');
      if (id==='qr') {
        assert.equal(await page.locator('#run').count(),1);
        const svg=qrSvg(await page.locator('[name=value]').inputValue());
        assert.match(svg,/^<svg xmlns=/);
        assert.throws(()=>qrSvg('x'.repeat(54)),/up to 53 UTF-8 bytes/);
      }
      if (id==='translate') {
        if (process.env.FULL_TRANSLATE === '1') {
          await page.locator('#run').click();
          await page.waitForFunction(() => !document.querySelector('#run').hidden && document.querySelector('output').textContent.length>0, null, {timeout:120000});
          const link=page.locator('output a');
          if (await link.count()) {
            const event=page.waitForEvent('download'); await link.click(); const file=await event;
            const data=new Uint8Array(readFileSync(await file.path()));
            assert(new TextDecoder().decode(unzipSync(data)['word/document.xml']).includes('HELLO'));
            results.push({id,status:'full on-device translation passed'});
          } else {
            assert.match(await page.locator('output').innerText(),/unavailable|Chrome 138 or later|model did not become ready/i);
            results.push({id,status:'device language model unavailable or timed out (handled)'});
          }
          console.log(JSON.stringify(results.at(-1))); continue;
        }
        await page.locator('[name=target]').selectOption('en');
        await page.locator('#run').click();
        await page.waitForFunction(() => !document.querySelector('#run').hidden && document.querySelector('output').textContent.length>0, null, {timeout:30000});
        assert.match(await page.locator('output').innerText(), /two different languages/);
        await page.evaluate(() => { window.Translator = { availability: async () => 'available', create: async () => ({ translate: async text => 'TRANSLATED ' + text, destroy() {} }) }; });
        await page.locator('[name=target]').selectOption('es');
        await page.locator('#run').click();
        const translationLink=page.locator('output a'); await translationLink.waitFor({timeout:30000});
        const translationEvent=page.waitForEvent('download'); await translationLink.click(); const translationFile=await translationEvent;
        const translated=new TextDecoder().decode(unzipSync(new Uint8Array(readFileSync(await translationFile.path())))['word/document.xml']);
        assert.match(translated,/TRANSLATED HELLO LOCAL WORLD/);
        results.push({id,status:'validation and translated DOCX export passed with local API stub'}); console.log(JSON.stringify(results.at(-1))); continue;
      }
      if (id==='heic') {
        await page.locator('#run').click();
        await page.waitForFunction(() => !document.querySelector('#run').hidden && document.querySelector('output').textContent.length>0, null, {timeout:30000});
        assert.match(await page.locator('output').innerText(), /cannot decode HEIC/i);
        results.push({id,status:'unsupported codec handled'}); console.log(JSON.stringify(results.at(-1))); continue;
      }
      if (['sign','annotate'].includes(id)) {
        const canvas = page.locator('canvas'); await canvas.waitFor(); await canvas.scrollIntoViewIfNeeded();
        const b = await canvas.boundingBox(); await page.mouse.move(b.x+60,b.y+60); await page.mouse.down(); await page.mouse.move(b.x+140,b.y+90,{steps:8}); await page.mouse.up();
      }
      await page.locator('#run').click();
      await page.locator('output a').waitFor({timeout:90000});
      const downloadEvent = page.waitForEvent('download'); await page.locator('output a').click(); const download = await downloadEvent;
      const bytes = new Uint8Array(readFileSync(await download.path())); const name = download.suggestedFilename();
      writeFileSync(`test-results/outputs/${id}-${name}`, bytes);
      assert(bytes.length > 0);
      if (['images','jpgpdf','pngpdf'].includes(id)) assert(name.endsWith('.pdf'), 'Multiple images must combine into one PDF');
      if (name.endsWith('.pdf')) {
        const d = new mupdf.PDFDocument(bytes);
        try {
          if(id==='protect') { assert(d.needsPassword()); assert(d.authenticatePassword('Test12345')); }
          if(id==='unlock') assert(!d.needsPassword());
          assert.equal(d.countPages(), id==='merge'?4:['images','jpgpdf','pngpdf'].includes(id)?2:['deletepages','ocr','fillforms','wordpdf','excelpdf','passport'].includes(id)?1:2);
          const p=d.loadPage(0), text=p.toStructuredText().asText();
          if(id==='redact') assert(!text.includes('HELLO'));
          if(id==='ocr') assert(text.includes('LOCAL'),text);
          if(id==='headerfooter') assert(text.includes('TEST HEADER'));
          if(id==='bates') assert(text.includes('PDF-000001'));
          if(id==='organize'||id==='deletepages') assert(text.includes('SECOND PAGE'));
          if(id==='flatten') assert.equal(text.trim(),'');
          if(id==='fillforms') assert.equal(p.getWidgets()[0].getValue(),'Alice Test');
          if(id==='formcreator') assert.equal(p.getWidgets().length,2);
          if(id==='rotate') assert.equal(p.getObject().getInheritable('Rotate').asNumber(),90);
          if(id==='crop') assert(Math.abs(p.getBounds()[2]-p.getBounds()[0]-378)<1);
          if(id==='metadata') assert(!d.getMetaData('info:Author') && !d.getMetaData('info:Title'));
          if(id==='number') assert(text.includes('Page 1'));
          if(id==='watermark') assert(text.includes('CONFIDENTIAL'));
          if(id==='annotate') assert(p.getAnnotations().length>0);
          if(id==='sign') assert(bytes.length>readFileSync(fixture('demo.pdf')).length);
          p.destroy();
        } finally { d.destroy(); }
      }
      if(name.endsWith('.zip') && id==='extractimages') assert(Object.keys(unzipSync(bytes)).length>0);
      if(id==='pdfword') assert(new TextDecoder().decode(unzipSync(bytes)['word/document.xml']).includes('HELLO LOCAL WORLD'));
      if(id==='pdfexcel') assert(new TextDecoder().decode(unzipSync(bytes)['xl/worksheets/sheet1.xml']).includes('HELLO LOCAL WORLD'));
      if(id==='pptx') assert(unzipSync(bytes)['ppt/slides/slide1.xml']);
      if(id==='qr') assert(new TextDecoder().decode(bytes).includes('<svg'));
      if(id==='chat') assert(new TextDecoder().decode(bytes).includes('HELLO LOCAL WORLD'));
      if(id==='text'||id==='markdown') assert(new TextDecoder().decode(bytes).includes('HELLO LOCAL WORLD'));
      if(id==='compare') assert(new TextDecoder().decode(bytes).includes('no selectable-text changes'));
      if(id==='imageresize') { const image = new mupdf.Image(bytes); assert.equal(image.getWidth(),200); assert.equal(image.getHeight(),100); image.destroy(); }
      results.push({id,status:'passed'});
    } catch(e) { results.push({id,status:'FAILED',error:String(e),output:await page.locator('output').textContent().catch(()=>null)}); }
    console.log(JSON.stringify(results.at(-1)));
  }
  for (const [id,input,settings,expected] of [
    ['text','scan.pdf',{},'No text layer'],
    ['text','invalid.pdf',{},''],
    ['unlock','locked.pdf',{'#unlock-password':'WrongPassword'},'password'],
    ['redact','demo.pdf',{'[name=redact]':'ABSENT_TEXT'},'No matching'],
    ['organize','demo.pdf',{'#spec':'99'},''],
  ]) {
    await page.goto(`http://127.0.0.1:${port}/${id}.html`);
    await page.locator('[type=file]').setInputFiles(fixture(input));
    for(const [selector,value] of Object.entries(settings)) await page.locator(selector).fill(value);
    await page.locator('#run').click();
    await page.waitForFunction(() => !document.querySelector('#run').hidden && document.querySelector('output').textContent.length>0);
    assert.equal(await page.locator('output a').count(),0);
    if(expected) assert((await page.locator('output').innerText()).includes(expected));
    results.push({id:id+' invalid input',status:'passed'});
  }
  // Batch conversion must still produce one result per source PDF.
  await page.goto(`http://127.0.0.1:${port}/rotate.html`);
  await page.locator('[type=file]').setInputFiles([fixture('demo.pdf'),fixture('demo.pdf')]);
  await page.locator('#run').click(); await page.locator('output a').waitFor();
  assert.match(await page.locator('output a').innerText(), /batch-results.zip/);
  results.push({id:'PDF batch processing',status:'passed'});
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.setViewportSize({width:390,height:844});
  assert(await page.evaluate(() => document.body.scrollWidth<=390));
  await page.locator('#query').fill('watermark');
  assert.equal(await page.locator('.tool').count(),1);
  await page.locator('#query').fill('');
  await page.locator('#language').selectOption('es');
  assert.match(await page.locator('#merge').innerText(),/Unir PDF/);
  assert.match(await page.locator('#pdfword').innerText(),/Export selectable text/);
  await page.locator('#theme').click(); await page.reload();
  assert.equal(await page.locator('html').getAttribute('data-theme'),'light');
  results.push({id:'mobile layout, search, language, theme persistence',status:'passed'});
  const offlineContext=await browser.newContext();
  const offlinePage=await offlineContext.newPage();
  await offlinePage.goto(`http://127.0.0.1:${port}/`);
  await offlinePage.getByText('Offline access ready.',{exact:false}).waitFor({timeout:90000});
  await offlineContext.setOffline(true);
  await offlinePage.goto(`http://127.0.0.1:${port}/crop.html`);
  await offlinePage.locator('[type=file]').setInputFiles(fixture('demo.pdf'));
  await offlinePage.locator('#run').click(); await offlinePage.locator('output a').waitFor({timeout:30000});
  await offlineContext.close();
  results.push({id:'offline direct route and PDF processing',status:'passed'});
  writeFileSync('test-results/browser-results.json',JSON.stringify({results,errors},null,2));
  assert(!results.some(r=>r.status==='FAILED'), JSON.stringify(results.filter(r=>r.status==='FAILED')));
  assert.deepEqual(errors,[]);
} finally { await browser?.close(); server.kill(); }
