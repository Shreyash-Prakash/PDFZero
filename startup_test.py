import os
from playwright.sync_api import sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3000')
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.environ['CHROME'])
 context=browser.new_context(service_workers='block')
 page=context.new_page()
 page.route('**/app.js',lambda route:route.abort())
 page.goto(base)
 page.get_by_role('alert').wait_for()
 assert 'could not load' in page.get_by_role('alert').inner_text()
 page.unroute('**/app.js')
 page.get_by_role('button',name='Repair app and reload').click()
 page.locator('.tool').first.wait_for()
 assert page.locator('.tool').count()==6
 context.close()
 context=browser.new_context()
 context.add_init_script("Object.defineProperty(window, 'localStorage', {get(){throw new DOMException('Blocked', 'SecurityError')}})")
 page=context.new_page()
 page.goto(base)
 page.locator('.tool').first.wait_for()
 page.select_option('#language','es')
 assert 'Comprimir PDF' in page.locator('#compress').inner_text()
 page.click('#more')
 assert page.locator('.tool').count()==17
 page.click('#merge')
 assert page.locator('#tool-dialog').is_visible()
 print('Failed-module repair, blocked storage, language mapping and responsive tools passed')
 browser.close()
