from playwright.sync_api import sync_playwright, expect
import pymupdf as fitz
import tempfile, pathlib, zipfile, io, os
with tempfile.TemporaryDirectory() as folder,sync_playwright() as p:
 root=pathlib.Path(folder)
 doc=fitz.open()
 for title in ['Hello','World']:
  page=doc.new_page()
  page.insert_text((80,80), title)
 page.get_pixmap().save(str(root/'photo.png'))
 doc.save(str(root/'demo.pdf'))
 scanned=fitz.open()
 scanned.new_page(width=500,height=500).insert_image(fitz.Rect(0,0,500,500),pixmap=fitz.Pixmap(fitz.csRGB,500,500,os.urandom(750000),False))
 scanned.save(str(root/"scan.pdf"))
 b=p.chromium.launch(executable_path=os.getenv('CHROME'))
 t=b.new_page()
 errors=[]
 t.on('pageerror',lambda x:errors.append(str(x)))
 t.on('console',lambda x:print(x.text[:160]) if x.type=='error' else None)
 t.set_default_timeout(10000)
 req=[]
 t.on('request',lambda r:req.append((r.method,r.url)))
 t.goto(os.getenv('BASE_URL','http://127.0.0.1:3000'))
 t.locator('.tool').first.wait_for(timeout=30000)
 t.set_viewport_size({"width":390,"height":844})
 assert t.evaluate("document.body.scrollWidth")<=390
 t.set_viewport_size({"width":1366,"height":768})
 t.click('#more')
 doc[1].set_rotation(90)
 doc.set_metadata({"title":"Internal document","author":"Example Author"})
 doc.set_xml_metadata("<root>Test XMP</root>")
 doc.save(root/'marked.pdf')
 scan=fitz.open()
 source=fitz.open()
 sheet=source.new_page(width=420,height=220)
 sheet.insert_text((38,95),'HELLO LOCAL WORLD',fontsize=26)
 page=scan.new_page(width=420,height=220)
 page.insert_image(page.rect,pixmap=sheet.get_pixmap(matrix=fitz.Matrix(2,2)))
 scan.save(root/'words.pdf')
 assert t.locator('.tool').count()==17
 def process_file():
  t.click('#run')
  try:t.locator("output a").wait_for(timeout=45000)
  except:print(t.inner_text('output'));raise
  with t.expect_download() as d:t.click('output a')
  return d.value.path().read_bytes()
 for name in ['ocr','number','watermark','metadata','crop','sign','annotate']:
  t.set_viewport_size({"width":390,"height":844})
  t.click('#'+name)
  assert t.evaluate("document.querySelector('dialog').scrollWidth<=document.querySelector('dialog').clientWidth")
  t.set_viewport_size({"width":1366,"height":768})
  t.set_input_files('[type=file]',root/('words.pdf' if name=='ocr' else 'marked.pdf'))
  if name=='number':
   t.fill('[name=start]','7')
   t.fill('#spec','2')
  if name=='watermark':t.fill('[name=label]','DRAFT (A)')
  if name=='crop':
   t.fill('[name=left]','99')
   t.click('#run')
   assert '100%' in t.inner_text('output')
   t.fill('[name=left]','5')
  if name in ['sign','annotate']:
   c=t.locator('canvas')
   c.wait_for()
   def stroke():
    c.scroll_into_view_if_needed()
    box=c.bounding_box()
    x,y=box['x']+box['width']*.3, box['y']+box['height']*.5
    t.mouse.move(x,y)
    t.mouse.down()
    t.mouse.move(x+80,y+25,steps=8)
    t.mouse.up()
   stroke()
   t.click('#undo')
   stroke()
   if name=='annotate':
    t.select_option('#mode','pen')
    stroke()
    t.select_option('#mode','note')
    t.fill('#note','Check this')
    c.click()
   else:
    t.click('#next')
    c.wait_for()
    stroke()
    t.click('#erase')
  data=process_file()
  result=fitz.open(stream=data,filetype='pdf')
  first=result[0]
  if name=='ocr':
   assert 'LOCAL' in first.get_text(),first.get_text()
   assert first.get_pixmap().samples==scan[0].get_pixmap().samples
   t.select_option('[name=output]','txt')
   assert b'HELLO LOCAL WORLD' in process_file()
  if name=='number':
   t.click('#review')
   t.locator('.review img[src]').wait_for()
   t.click('#review-next')
   t.locator('.review img[src]').wait_for()
   assert '2 / 2' in t.inner_text('#review-position')
   t.get_by_role('button',name='Done').click()
   numbered=result[1]
   location=numbered.search_for('Page 7')[0]*numbered.rotation_matrix
   assert location.y0>numbered.rect.height*.8 and abs(location.x0+location.x1-numbered.rect.width)<5,location
   assert 'Page 7' in result[1].get_text() and 'Page 7' not in first.get_text()
  if name=='watermark':
   assert 'DRAFT (A)' in first.get_text() and 'Hello' in first.get_text(),first.get_text()
  if name=='metadata':
   assert not result.metadata['author'] and not result.metadata['title'] and not result.get_xml_metadata()
   assert 'World' in result[1].get_text()
  if name=='crop':assert abs(first.rect.width-doc[0].rect.width*.9)<.1
  if name=='sign':assert first.get_drawings() and not result[1].get_drawings()
  if name=='annotate':
   assert {a.type[1] for a in first.annots()}=={'Ink','Text','Highlight'}
   assert any(a.info['content']=='Check this' for a in first.annots())
  print(name,'passed')
  t.click('#close')
 for name in ['merge','split','rotate','organize','text','jpg','png','images','protect','compress']:
  t.click('#'+name)
  t.set_input_files('[type=file]',[root/('photo.png' if name=='images' else 'scan.pdf' if name=='compress' else 'demo.pdf')]*(2 if name=='merge' else 1))
  if name=='protect': t.fill('#pass','Test12345')
  if name=='organize':t.fill('#spec','2,1')
  if name=='compress':
   t.fill('#target','100')
   t.select_option('#quality','small')
  t.click('form .cta')
  try:t.locator("output a").wait_for(timeout=15000)
  except:print(t.inner_text("output"));raise
  print(name,t.inner_text('output')[:110])
  assert t.locator("output a").count()
  with t.expect_download() as d:t.click('output a')
  data=d.value.path().read_bytes()
  if name=='text':assert b'World' in data
  elif name in ['jpg','png','split']:
   z=zipfile.ZipFile(io.BytesIO(data));assert len(z.namelist())==2
   assert z.read(z.namelist()[0]).startswith(dict(jpg=b'\xff\xd8',png=b'\x89PNG',split=b'%PDF')[name])
  else:
   f=fitz.open(stream=data,filetype='pdf')
   if name=='protect':assert f.needs_pass and f.authenticate('Test12345')
   assert len(f)==dict(merge=4,images=1,compress=1).get(name,2)
   if name=='compress':assert len(data)<=102400
   if name=='rotate':assert f[0].rotation==90
   if name=='organize':assert 'World' in f[0].get_text()
  t.click('#close')
 t.click('#theme')
 t.reload()
 expect(t.locator("html")).to_have_attribute("data-theme", "light")
 t.click('#more')
 t.click('#organize')
 t.set_input_files('[type=file]',root/'demo.pdf')
 t.locator('.sheet img[src]').nth(1).wait_for()
 t.locator('.tile').first.drag_to(t.locator('.tile').last)
 assert t.input_value('#spec')=='2, 1'
 t.locator('.sheet').last.click()
 assert t.input_value('#spec')=='2'
 t.click('#reset')
 assert t.input_value('#spec')==''
 t.set_input_files('[type=file]',root/'photo.png')
 assert t.locator('.item').count()==0
 assert 'Unsupported' in t.inner_text('output')
 t.click('#close')
 t.click('#compress')
 t.set_input_files('[type=file]',root/'demo.pdf')
 t.fill('#target','1')
 assert t.input_value('#quality')=='safe'
 t.click('#run')
 with t.expect_download() as d:t.click('output a')
 assert 'Hello' in fitz.open(d.value.path(),filetype='pdf')[0].get_text()
 t.click('#close')
 large=fitz.open()
 for i in range(36):large.insert_pdf(doc)
 large.save(root/'large.pdf')
 t.click('#png')
 t.set_input_files('[type=file]',root/'large.pdf')
 t.locator('.sheet img[src]').nth(11).wait_for()
 t.click('#next')
 t.locator('[data-page="12"] img[src]').wait_for()
 t.set_viewport_size({"width":390,"height":844})
 assert t.evaluate("document.querySelector('dialog').scrollWidth<=document.querySelector('dialog').clientWidth")
 t.click('#run')
 t.locator('progress[value]').wait_for()
 t.click('#cancel')
 assert 'Cancelled' in t.inner_text('output')
 t.fill('#spec','2')
 t.click('#run')
 t.locator('output a').wait_for()
 assert 'page-0002.png' in t.inner_text('output')
 t.click('#close')
 t.click('#split')
 t.set_input_files('[type=file]',root/'large.pdf')
 t.click('#run')
 with t.expect_download() as download:t.click('output a')
 with zipfile.ZipFile(download.value.path()) as archive:
  assert len(archive.namelist())==72 and archive.testzip() is None
 t.click('#close')
 print('Theme, drag, selection, invalid replacement, text preservation, pagination, mobile dialog, cancel and retry passed')
 assert not errors,errors
 print(len(req),"local requests")
 assert all(m=='GET' and u.startswith((os.getenv('BASE_URL','http://127.0.0.1:3000')+'/', 'blob:'+os.getenv('BASE_URL','http://127.0.0.1:3000')+'/')) for m,u in req)