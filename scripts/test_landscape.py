import zipfile
import re
import os
import win32com.client as win32
import fitz

with zipfile.ZipFile('test_for_fixed.docx', 'r') as zin:
    with zipfile.ZipFile('test_for_landscape.docx', 'w') as zout:
        for item in zin.infolist():
            buf = zin.read(item.filename)
            if item.filename == 'word/document.xml':
                xml = buf.decode('utf-8')
                xml = re.sub(r'<w:pgSz[^>]+/>', '<w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/>', xml)
                xml = xml.replace('w:w="9500"', 'w:w="14500"')
                buf = xml.encode('utf-8')
            elif item.filename == 'word/header1.xml':
                xml = buf.decode('utf-8')
                xml = xml.replace('w:pos="9026"', 'w:pos="14500"')
                buf = xml.encode('utf-8')
            elif item.filename == 'word/footer1.xml':
                xml = buf.decode('utf-8')
                xml = xml.replace('w:pos="9026"', 'w:pos="14500"')
                buf = xml.encode('utf-8')
            zout.writestr(item, buf)

word = win32.Dispatch('Word.Application')
word.Visible = False
word.DisplayAlerts = 0

doc = word.Documents.Open(os.path.abspath('test_for_landscape.docx'))
doc.ExportAsFixedFormat(os.path.abspath('test_for_landscape.pdf'), 17, False, 0)
doc.Close(False)
word.Quit()

pdf = fitz.open('test_for_landscape.pdf')
page = pdf[0]
pix = page.get_pixmap(dpi=150)
pix.save('pdf_render_for_landscape.png')
print('Rendered landscape FOR-QMS-HR-003!')
