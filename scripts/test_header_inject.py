import zipfile
import os
import re
import xml.etree.ElementTree as ET
import win32com.client as win32
import fitz

# Load good logo
with zipfile.ZipFile('test_sop.docx', 'r') as z_sop:
    good_logo = z_sop.read('word/media/0fba7970d1f20a34c64e514a525ac610e13bbd9f.png')

# Download SOP-QMS-002
import urllib.request
url = 'https://iwqpalvbnhrbdilrieis.supabase.co/storage/v1/object/public/documents/1789200830993-kqd1es.docx'
urllib.request.urlretrieve(url, 'test_sop2.docx')

HEADER_RELS_XML = '''<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId0" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/logo.png"/>
</Relationships>'''.strip()

def build_header_xml(doc_info):
    return f'''<?xml version="1.0" encoding="UTF-8"?>
<w:hdr xmlns:wpc="http://schemas.microsoft.com/office/word/2010/wordprocessingCanvas" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:wp14="http://schemas.microsoft.com/office/word/2010/wordprocessingDrawing" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:w10="urn:schemas-microsoft-com:office:word" xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml" xmlns:w15="http://schemas.microsoft.com/office/word/2012/wordml" xmlns:wpg="http://schemas.microsoft.com/office/word/2010/wordprocessingGroup" xmlns:wpi="http://schemas.microsoft.com/office/word/2010/wordprocessingInk" xmlns:wne="http://schemas.microsoft.com/office/word/2006/wordml" xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape">
  <w:p>
    <w:pPr>
      <w:pBdr>
        <w:bottom w:val="single" w:color="00B0A0" w:sz="6" w:space="6"/>
      </w:pBdr>
      <w:tabs>
        <w:tab w:val="right" w:pos="9026"/>
      </w:tabs>
      <w:spacing w:after="120"/>
    </w:pPr>
    <w:r>
      <w:drawing>
        <wp:inline distT="0" distB="0" distL="0" distR="0">
          <wp:extent cx="438150" cy="438150"/>
          <wp:effectExtent t="0" r="0" b="0" l="0"/>
          <wp:docPr id="1" name="" descr="" title=""/>
          <wp:cNvGraphicFramePr>
            <a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/>
          </wp:cNvGraphicFramePr>
          <a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
            <a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">
              <pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">
                <pic:nvPicPr>
                  <pic:cNvPr id="0" name="" descr=""/>
                  <pic:cNvPicPr>
                    <a:picLocks noChangeAspect="1" noChangeArrowheads="1"/>
                  </pic:cNvPicPr>
                </pic:nvPicPr>
                <pic:blipFill>
                  <a:blip r:embed="rId0" cstate="none"/>
                  <a:srcRect/>
                  <a:stretch><a:fillRect/></a:stretch>
                </pic:blipFill>
                <pic:spPr bwMode="auto">
                  <a:xfrm><a:off x="0" y="0"/><a:ext cx="438150" cy="438150"/></a:xfrm>
                  <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
                </pic:spPr>
              </pic:pic>
            </a:graphicData>
          </a:graphic>
        </wp:inline>
      </w:drawing>
    </w:r>
    <w:r>
      <w:rPr>
        <w:rFonts w:ascii="Poppins" w:cs="Poppins" w:eastAsia="Poppins" w:hAnsi="Poppins"/>
        <w:b/><w:bCs/><w:color w:val="1B3A6B"/><w:sz w:val="24"/><w:szCs w:val="24"/>
      </w:rPr>
      <w:t xml:space="preserve">   VITALITY COMPANION</w:t>
    </w:r>
    <w:r>
      <w:rPr>
        <w:rFonts w:ascii="Poppins" w:cs="Poppins" w:eastAsia="Poppins" w:hAnsi="Poppins"/>
        <w:sz w:val="24"/><w:szCs w:val="24"/>
      </w:rPr>
      <w:t xml:space="preserve">&#9;</w:t>
    </w:r>
    <w:r>
      <w:rPr>
        <w:rFonts w:ascii="Poppins" w:cs="Poppins" w:eastAsia="Poppins" w:hAnsi="Poppins"/>
        <w:color w:val="777777"/><w:sz w:val="17"/><w:szCs w:val="17"/>
      </w:rPr>
      <w:t xml:space="preserve">{doc_info}</w:t>
    </w:r>
  </w:p>
</w:hdr>'''.strip()

def build_footer_xml(footer_info):
    return f'''<?xml version="1.0" encoding="UTF-8"?>
<w:ftr xmlns:wpc="http://schemas.microsoft.com/office/word/2010/wordprocessingCanvas" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:wp14="http://schemas.microsoft.com/office/word/2010/wordprocessingDrawing" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:w10="urn:schemas-microsoft-com:office:word" xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml" xmlns:w15="http://schemas.microsoft.com/office/word/2012/wordml" xmlns:wpg="http://schemas.microsoft.com/office/word/2010/wordprocessingGroup" xmlns:wpi="http://schemas.microsoft.com/office/word/2010/wordprocessingInk" xmlns:wne="http://schemas.microsoft.com/office/word/2006/wordml" xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape">
  <w:p>
    <w:pPr>
      <w:pBdr>
        <w:top w:val="single" w:color="00B0A0" w:sz="4" w:space="4"/>
      </w:pBdr>
      <w:tabs>
        <w:tab w:val="right" w:pos="9026"/>
      </w:tabs>
      <w:spacing w:before="100"/>
    </w:pPr>
    <w:r>
      <w:rPr>
        <w:rFonts w:ascii="Poppins" w:cs="Poppins" w:eastAsia="Poppins" w:hAnsi="Poppins"/>
        <w:color w:val="777777"/><w:sz w:val="16"/><w:szCs w:val="16"/>
      </w:rPr>
      <w:t xml:space="preserve">Vertrouwelijk — Intern Document | {footer_info}</w:t>
    </w:r>
    <w:r>
      <w:rPr>
        <w:rFonts w:ascii="Poppins" w:cs="Poppins" w:eastAsia="Poppins" w:hAnsi="Poppins"/>
        <w:sz w:val="16"/><w:szCs w:val="16"/>
      </w:rPr>
      <w:t xml:space="preserve">&#9;</w:t>
    </w:r>
    <w:r>
      <w:rPr>
        <w:rFonts w:ascii="Poppins" w:cs="Poppins" w:eastAsia="Poppins" w:hAnsi="Poppins"/>
        <w:color w:val="777777"/><w:sz w:val="16"/><w:szCs w:val="16"/>
      </w:rPr>
      <w:t xml:space="preserve">Pagina </w:t>
    </w:r>
    <w:r>
      <w:rPr>
        <w:rFonts w:ascii="Poppins" w:cs="Poppins" w:eastAsia="Poppins" w:hAnsi="Poppins"/>
        <w:color w:val="1B3A6B"/><w:sz w:val="16"/><w:szCs w:val="16"/>
      </w:rPr>
      <w:fldChar w:fldCharType="begin"/>
      <w:instrText xml:space="preserve">PAGE</w:instrText>
      <w:fldChar w:fldCharType="separate"/>
      <w:fldChar w:fldCharType="end"/>
    </w:r>
  </w:p>
</w:ftr>'''.strip()

def process_docx(src_path, dest_path, doc_info, footer_info):
    with zipfile.ZipFile(src_path, 'r') as zin:
        files = {item.filename: zin.read(item.filename) for item in zin.infolist()}

    # 1. Ensure logo image
    files['word/media/logo.png'] = good_logo
    # Also overwrite any dummy box if present
    for k in list(files.keys()):
        if 'c5f229788799e0c88102831aac024149ec75ead4' in k:
            files[k] = good_logo

    # 2. Header and footer files
    files['word/header1.xml'] = build_header_xml(doc_info).encode('utf-8')
    files['word/_rels/header1.xml.rels'] = HEADER_RELS_XML.encode('utf-8')
    files['word/footer1.xml'] = build_footer_xml(footer_info).encode('utf-8')

    # 3. Content Types
    ct_xml = files.get('[Content_Types].xml', b'').decode('utf-8')
    if 'PartName="/word/header1.xml"' not in ct_xml:
        ct_xml = ct_xml.replace('</Types>', '<Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/></Types>')
    if 'Extension="png"' not in ct_xml:
        ct_xml = ct_xml.replace('</Types>', '<Default Extension="png" ContentType="image/png"/></Types>')
    files['[Content_Types].xml'] = ct_xml.encode('utf-8')

    # 4. Document rels
    doc_rels_xml = files.get('word/_rels/document.xml.rels', b'').decode('utf-8')
    hdr_id = 'rIdHdrVC'
    ftr_id = 'rIdFtrVC'
    
    # Check if header relationship already exists
    m_h = re.search(r'Id="([^"]+)"[^>]+Target="header1\.xml"', doc_rels_xml)
    if m_h:
        hdr_id = m_h.group(1)
    else:
        doc_rels_xml = doc_rels_xml.replace('</Relationships>', f'<Relationship Id="{hdr_id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/></Relationships>')

    m_f = re.search(r'Id="([^"]+)"[^>]+Target="footer1\.xml"', doc_rels_xml)
    if m_f:
        ftr_id = m_f.group(1)
    else:
        doc_rels_xml = doc_rels_xml.replace('</Relationships>', f'<Relationship Id="{ftr_id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/></Relationships>')

    files['word/_rels/document.xml.rels'] = doc_rels_xml.encode('utf-8')

    # 5. Document.xml - header/footer reference in sectPr
    doc_xml = files.get('word/document.xml', b'').decode('utf-8')
    if f'r:id="{hdr_id}"' not in doc_xml:
        # Prepend headerReference and footerReference to <w:sectPr>
        hdr_ref = f'<w:headerReference w:type="default" r:id="{hdr_id}"/><w:footerReference w:type="default" r:id="{ftr_id}"/>'
        doc_xml = re.sub(r'<w:sectPr\b([^>]*)>', r'<w:sectPr\1>' + hdr_ref, doc_xml)
    files['word/document.xml'] = doc_xml.encode('utf-8')

    # Write out
    with zipfile.ZipFile(dest_path, 'w', compression=zipfile.ZIP_DEFLATED) as zout:
        for fname, data in files.items():
            zout.writestr(fname, data)

process_docx('test_sop2.docx', 'test_sop2_fixed.docx', 'SOP-QMS-002 | Beheersing Kwaliteitsregistraties', 'SOP-QMS-002 | Versie: 0.1 | Datum: 28-09-2026')

word = win32.Dispatch('Word.Application')
word.Visible = False
word.DisplayAlerts = 0

doc = word.Documents.Open(os.path.abspath('test_sop2_fixed.docx'))
doc.ExportAsFixedFormat(os.path.abspath('test_sop2_fixed.pdf'), 17, False, 0)
doc.Close(False)
word.Quit()

pdf = fitz.open('test_sop2_fixed.pdf')
page = pdf[0]
pix = page.get_pixmap(dpi=150)
pix.save('pdf_render_sop2_fixed.png')
print('Successfully fixed and rendered SOP-QMS-002!')
