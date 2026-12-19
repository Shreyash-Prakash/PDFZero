"""Generate synthetic, non-sensitive browser regression fixtures."""
from pathlib import Path
import pymupdf as fitz

root = Path('test-results/fixtures')
root.mkdir(parents=True, exist_ok=True)
doc = fitz.open()
for text in ['HELLO LOCAL WORLD', 'SECOND PAGE']:
    doc.new_page(width=420, height=300).insert_text((40, 90), text, fontsize=24)
doc.set_metadata({'title': 'Private fixture', 'author': 'Test Author'})
doc.save(root / 'demo.pdf')
doc.save(root / 'locked.pdf', encryption=fitz.PDF_ENCRYPT_AES_256, owner_pw='Test12345', user_pw='Test12345')
pix = doc[0].get_pixmap(matrix=fitz.Matrix(2, 2))
pix.save(root / 'photo.png')
pix.save(root / 'photo.jpg')
scan = fitz.open()
scan.new_page(width=420, height=300).insert_image(fitz.Rect(0, 0, 420, 300), pixmap=pix)
scan.save(root / 'scan.pdf')
form = fitz.open()
page = form.new_page()
widget = fitz.Widget()
widget.field_name = 'customer'
widget.field_type = fitz.PDF_WIDGET_TYPE_TEXT
widget.rect = fitz.Rect(40, 40, 240, 80)
page.add_widget(widget)
form.save(root / 'form.pdf')
(root / 'invalid.pdf').write_text('This is not a PDF')
