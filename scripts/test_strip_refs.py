import zipfile
import re
import os
import win32com.client as win32

def xml_escape(s):
    return s.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')

def test_clean_scaffold(src_docx, out_docx, code, title, version):
    with zipfile.ZipFile('test_sop.docx') as z_base, zipfile.ZipFile(src_docx) as z_target:
        files = {item.filename: z_base.read(item.filename) for item in z_base.infolist()}
        doc_xml = z_target.read('word/document.xml').decode('utf-8')

        # 1. Strip ALL existing header and footer references
        doc_xml = re.sub(r'<w:headerReference\b[^>]*/>', '', doc_xml)
        doc_xml = re.sub(r'<w:footerReference\b[^>]*/>', '', doc_xml)

        # 2. Add single pristine header/footer reference
        doc_xml = re.sub(r'<w:sectPr\b([^>]*)>', r'<w:sectPr\1><w:headerReference w:type="default" r:id="rId7"/><w:footerReference w:type="default" r:id="rId8"/>', doc_xml)

        files['word/document.xml'] = doc_xml.encode('utf-8')

        # Update header
        hdr_xml = files['word/header1.xml'].decode('utf-8')
        doc_info = xml_escape(f"{code} | {title}")
        hdr_xml = re.sub(r'<w:t xml:space="preserve">SOP-QMS-007[^<]*</w:t>', f'<w:t xml:space="preserve">{doc_info}</w:t>', hdr_xml)
        files['word/header1.xml'] = hdr_xml.encode('utf-8')

        # Update footer
        ftr_xml = files['word/footer1.xml'].decode('utf-8')
        ftr_info = xml_escape(f"Vertrouwelijk — Intern Document | {code} | Versie: {version} | Datum: 28-09-2026")
        ftr_xml = re.sub(r'<w:t xml:space="preserve">Vertrouwelijk[^<]*</w:t>', f'<w:t xml:space="preserve">{ftr_info}</w:t>', ftr_xml)
        files['word/footer1.xml'] = ftr_xml.encode('utf-8')

    with zipfile.ZipFile(out_docx, 'w', compression=zipfile.ZIP_DEFLATED) as zout:
        for fname, data in files.items():
            zout.writestr(fname, data)

test_clean_scaffold('test_fmea.docx', 'test_fmea_clean.docx', 'FMEA-VC01-001', 'Risicoanalyse FMEA Hardware', '0.1')

word = win32.Dispatch('Word.Application')
word.Visible = False
word.DisplayAlerts = 0
try:
    doc = word.Documents.Open(os.path.abspath('test_fmea_clean.docx'))
    print('SUCCESS! FMEA OPENS PERFECTLY!')
    doc.ExportAsFixedFormat(os.path.abspath('test_fmea_clean.pdf'), 17, False, 0)
    doc.Close(False)
    print('SUCCESS! FMEA EXPORTED TO PDF!')
except Exception as e:
    print('FAILED:', e)
finally:
    word.Quit()
