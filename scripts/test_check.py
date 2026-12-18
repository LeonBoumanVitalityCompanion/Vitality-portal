import zipfile
import win32com.client as win32
import os
import re
import urllib.request

def xml_escape(s):
    return s.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')

with open('img_SOP_QMS_007.png', 'rb') as f:
    good_logo = f.read()

def create_scaffold_docx(target_docx_path, output_path, code, title, version, is_landscape=False):
    with zipfile.ZipFile('test_sop.docx') as z_base, zipfile.ZipFile(target_docx_path) as z_target:
        files = {item.filename: z_base.read(item.filename) for item in z_base.infolist()}
        
        # Take document.xml from target
        doc_xml = z_target.read('word/document.xml').decode('utf-8')
        
        # Ensure header/footer reference in sectPr
        # In test_sop: rId7 is header, rId8 is footer
        if 'r:id="rId7"' not in doc_xml:
            doc_xml = re.sub(r'<w:sectPr\b([^>]*)>', r'<w:sectPr\1><w:headerReference w:type="default" r:id="rId7"/><w:footerReference w:type="default" r:id="rId8"/>', doc_xml)
        
        tab_pos = 14500 if is_landscape else 9026
        if is_landscape:
            doc_xml = re.sub(r'<w:pgSz[^>]+/>', '<w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/>', doc_xml)
            doc_xml = doc_xml.replace('w:w="9500"', 'w:w="14500"')

        files['word/document.xml'] = doc_xml.encode('utf-8')

        # Update header
        hdr_xml = files['word/header1.xml'].decode('utf-8')
        doc_info = xml_escape(f"{code} | {title}")
        # Replace the right text
        hdr_xml = re.sub(r'<w:t xml:space="preserve">SOP-QMS-007[^<]*</w:t>', f'<w:t xml:space="preserve">{doc_info}</w:t>', hdr_xml)
        if is_landscape:
            hdr_xml = hdr_xml.replace('w:pos="9026"', 'w:pos="14500"')
        files['word/header1.xml'] = hdr_xml.encode('utf-8')

        # Update footer
        ftr_xml = files['word/footer1.xml'].decode('utf-8')
        ftr_info = xml_escape(f"Vertrouwelijk — Intern Document | {code} | Versie: {version} | Datum: 28-09-2026")
        ftr_xml = re.sub(r'<w:t xml:space="preserve">Vertrouwelijk[^<]*</w:t>', f'<w:t xml:space="preserve">{ftr_info}</w:t>', ftr_xml)
        if is_landscape:
            ftr_xml = ftr_xml.replace('w:pos="9026"', 'w:pos="14500"')
        files['word/footer1.xml'] = ftr_xml.encode('utf-8')

    with zipfile.ZipFile(output_path, 'w', compression=zipfile.ZIP_DEFLATED) as zout:
        for fname, data in files.items():
            zout.writestr(fname, data)

test_files = [
    ('test_for005.docx', 'out_for005.docx', 'FOR-QMS-005', 'Impact Assessment Regelgeving & Normen', '0.1', False),
    ('test_for.docx', 'out_for003.docx', 'FOR-QMS-HR-003', 'Trainingsmatrix', '0.1', True),
    ('test_sop2.docx', 'out_sop002.docx', 'SOP-QMS-002', 'Beheersing Kwaliteitsregistraties', '0.1', False),
]

word = win32.Dispatch('Word.Application')
word.Visible = False
word.DisplayAlerts = 0

for src, out, code, title, ver, land in test_files:
    create_scaffold_docx(src, out, code, title, ver, land)
    try:
        doc = word.Documents.Open(os.path.abspath(out))
        pdf_out = out.replace('.docx', '.pdf')
        doc.ExportAsFixedFormat(os.path.abspath(pdf_out), 17, False, 0)
        doc.Close(False)
        print(f"SUCCESS: {code} exported to PDF!")
    except Exception as e:
        print(f"FAILED {code}: {e}")

word.Quit()
