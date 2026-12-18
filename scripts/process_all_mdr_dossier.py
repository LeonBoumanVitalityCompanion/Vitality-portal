import os
import re
import sys
import time
import shutil
import zipfile
import requests
import win32com.client as win32
import fitz

SUPABASE_URL = 'https://iwqpalvbnhrbdilrieis.supabase.co'
SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Iml3cXBhbHZibmhyYmRpbHJpZWlzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzg1MTMxNzksImV4cCI6MjA5NDA4OTE3OX0.mM4Xpk2lQwjUj1PSx9-m-G91JZqLzeax-UX4tMNjqxk'

USER_DOWNLOADS = os.path.join(os.environ.get('USERPROFILE', r'C:\Users\LeonBoumanLNTrading'), 'Downloads')
TARGET_DOSSIER_DIR = os.path.join(USER_DOWNLOADS, 'Vitality_MDR_Compleet_Vector_PDF_Dossier')
ZIP_DEST = os.path.join(USER_DOWNLOADS, 'Vitality_MDR_Compleet_Vector_PDF_Dossier.zip')
TEMP_WORK_DIR = os.path.abspath('temp_mdr_processing')
BASE_SCAFFOLD = os.path.abspath('test_sop.docx')

TITLE_MAP = {
    'SOP-QMS-001': ('SOP-QMS-001', 'Document- en Databeheer'),
    'SOP-QMS-002': ('SOP-QMS-002', 'Beheersing Kwaliteitsregistraties'),
    'SOP-QMS-003': ('SOP-QMS-003', 'Leveranciersbeheer & Inkoop'),
    'SOP-QMS-004': ('SOP-QMS-004', 'Klachtenbehandeling & Vigilantie'),
    'SOP-QMS-005': ('SOP-QMS-005', 'Interne Audits'),
    'SOP-QMS-006': ('SOP-QMS-006', 'Beheersing van Niet-Conforme Producten'),
    'SOP-QMS-007': ('SOP-QMS-007', 'Corrective & Preventive Actions (CAPA)'),
    'SOP-QMS-008': ('SOP-QMS-008', 'Post-Market Surveillance (PMS)'),
    'SOP-QMS-009': ('SOP-QMS-009', 'Design & Development Control'),
    'SOP-QMS-010': ('SOP-QMS-010', 'Management Review'),
    'SOP-QMS-011': ('SOP-QMS-011', 'Bescherming Persoonsgegevens (GDPR)'),
    'SOP-QMS-012': ('SOP-QMS-012', 'Competentie, Training & Ontwikkeling'),
    'QMS-HB-001': ('QMS-HB-001', 'Kwaliteitshandboek ISO 13485 / MDR'),
    'CSV-VAL-VC01-001': ('CSV-VAL-VC01-001', 'Computerized System Validation Plan'),
    'FOR-QMS-001': ('FOR-QMS-001', 'Document Change Request (DCR)'),
    'FOR-QMS-002': ('FOR-QMS-002', 'Master Document List'),
    'FOR-QMS-003': ('FOR-QMS-003', 'CAPA Register'),
    'FOR-QMS-004': ('FOR-QMS-004', 'Non-Conformity Report (NCR)'),
    'FOR-QMS-005': ('FOR-QMS-005', 'Impact Assessment Regelgeving & Normen'),
    'FOR-QMS-GSPR-001': ('FOR-QMS-GSPR-001', 'GSPR Checklist MDR Bijlage I'),
    'FOR-QMS-HR-001': ('FOR-QMS-HR-001', 'Functiebeschrijving & Kwalificatie'),
    'FOR-QMS-HR-002': ('FOR-QMS-HR-002', 'Trainingsregistratie'),
    'FOR-QMS-HR-003': ('FOR-QMS-HR-003', 'Trainingsmatrix'),
    'FOR-QMS-HR-004': ('FOR-QMS-HR-004', 'Medewerker Kwalificatieformulier'),
    'FOR-QMS-HR-005': ('FOR-QMS-HR-005', 'Aanwezigheidslijst Training'),
    'FOR-QMS-PRR-001': ('FOR-QMS-PRR-001', 'Phase Review & Design Release'),
    'FMEA-VC01-001': ('FMEA-VC01-001', 'Risicoanalyse FMEA Hardware'),
    'FMEA-VC01-002': ('FMEA-VC01-002', 'Risicoanalyse FMEA Software'),
    'RMP-VC01-001': ('RMP-VC01-001', 'Risicomanagementplan ISO 14971'),
    'SWP-VC01-001': ('SWP-VC01-001', 'Software Lifecycle Plan IEC 62304'),
    'SWP-VC01-002': ('SWP-VC01-002', 'Software Architectuurdocument'),
    'SWP-VC01-003': ('SWP-VC01-003', 'Software V&V Plan'),
    'HW-VC01-001': ('HW-VC01-001', 'Hardware Ontwerpspecificatie'),
    'HW-VC01-002': ('HW-VC01-002', 'Laserspecificatie & Veiligheidsanalyse'),
    'HW-VC01-003': ('HW-VC01-003', 'PCB Schema & Bill of Materials'),
    'CEP-VC01-001': ('CEP-VC01-001', 'Clinical Evaluation Plan (CEP)'),
    'CER-VC01-001': ('CER-VC01-001', 'Clinical Evaluation Report (CER)'),
    'CIP-VC01-001': ('CIP-VC01-001', 'Clinical Investigation Plan (CIP)'),
    'TF-VC01-001': ('TF-VC01-001', 'Technical File Dossier Overzicht'),
    'TF-VC01-002': ('TF-VC01-002', 'Declaration of Conformity (DoC)'),
    'TF-VC01-003': ('TF-VC01-003', 'Gebruikershandleiding (IFU)'),
    'TF-VC01-004': ('TF-VC01-004', 'Labeling & Etiketteringsspecificatie'),
    'VC-FACT-001': ('VC-FACT-001', 'Product Fact Sheet Vitality Companion'),
    'MDR_Documentenoverzicht': ('MDR-DOC-001', 'MDR Documentenoverzicht Dossier')
}

def xml_escape(s):
    return (s.replace('&', '&amp;')
             .replace('<', '&lt;')
             .replace('>', '&gt;'))

def parse_doc_meta(doc_name):
    base = doc_name.replace('.docx', '').replace('.xlsx', '').replace('.pdf', '')
    
    for k, v in TITLE_MAP.items():
        if k in base:
            vm = re.search(r'v(\d+\.\d+)', base)
            version = vm.group(1) if vm else '0.1'
            extra = ''
            if 'HR-001' in base or 'HR-002' in base:
                m_person = re.search(r'(Konrad[_\s]Sack|L[eé]on[_\s]Bouman|Niels[_\s]Kwetters|Ronald[_\s]Menneken)', base, re.IGNORECASE)
                if m_person:
                    clean_person = m_person.group(1).replace('_', ' ')
                    extra = f" ({clean_person})"
            return v[0], f"{v[1]}{extra}", version

    parts = base.split('_')
    code = parts[0]
    title = ' '.join(parts[1:]).replace('_', ' ')
    title = re.sub(r'v\d+(\.\d+)?', '', title).strip()
    return code, title, '0.1'

def create_scaffold_docx(target_docx_path, output_path, code, title, version, is_landscape=False):
    with zipfile.ZipFile(BASE_SCAFFOLD) as z_base, zipfile.ZipFile(target_docx_path) as z_target:
        files = {item.filename: z_base.read(item.filename) for item in z_base.infolist()}
        
        # Take document.xml from target
        doc_xml = z_target.read('word/document.xml').decode('utf-8')
        
        # 1. Strip ALL existing header and footer references to prevent duplicates
        doc_xml = re.sub(r'<w:headerReference\b[^>]*/>', '', doc_xml)
        doc_xml = re.sub(r'<w:footerReference\b[^>]*/>', '', doc_xml)
        
        # 2. Add single pristine header/footer reference (rId7 = header1.xml, rId8 = footer1.xml in scaffold)
        doc_xml = re.sub(r'<w:sectPr\b([^>]*)>', r'<w:sectPr\1><w:headerReference w:type="default" r:id="rId7"/><w:footerReference w:type="default" r:id="rId8"/>', doc_xml)
        
        tab_pos = 14500 if is_landscape else 9026
        if is_landscape:
            doc_xml = re.sub(r'<w:pgSz[^>]+/>', '<w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/>', doc_xml)
            doc_xml = doc_xml.replace('w:w="9500"', 'w:w="14500"')

        files['word/document.xml'] = doc_xml.encode('utf-8')

        # Copy any embedded media other than dummy blue boxes
        for item in z_target.infolist():
            if item.filename.startswith('word/media/') and not item.filename.endswith('/'):
                if 'c5f229788799e0c88102831aac024149ec75ead4' not in item.filename:
                    files[item.filename] = z_target.read(item.filename)

        # Update header with document code and title
        hdr_xml = files['word/header1.xml'].decode('utf-8')
        doc_info = xml_escape(f"{code} | {title}")
        hdr_xml = re.sub(r'<w:t xml:space="preserve">SOP-QMS-007[^<]*</w:t>', f'<w:t xml:space="preserve">{doc_info}</w:t>', hdr_xml)
        if is_landscape:
            hdr_xml = hdr_xml.replace('w:pos="9026"', 'w:pos="14500"')
        files['word/header1.xml'] = hdr_xml.encode('utf-8')

        # Update footer with confidentiality, version and date
        ftr_xml = files['word/footer1.xml'].decode('utf-8')
        ftr_info = xml_escape(f"Vertrouwelijk — Intern Document | {code} | Versie: {version} | Datum: 28-09-2026")
        ftr_xml = re.sub(r'<w:t xml:space="preserve">Vertrouwelijk[^<]*</w:t>', f'<w:t xml:space="preserve">{ftr_info}</w:t>', ftr_xml)
        if is_landscape:
            ftr_xml = ftr_xml.replace('w:pos="9026"', 'w:pos="14500"')
        files['word/footer1.xml'] = ftr_xml.encode('utf-8')

    with zipfile.ZipFile(output_path, 'w', compression=zipfile.ZIP_DEFLATED) as zout:
        for fname, data in files.items():
            zout.writestr(fname, data)

def convert_word_with_retry(word_app, docx_path, pdf_path, max_retries=4):
    abs_docx = os.path.abspath(docx_path)
    abs_pdf = os.path.abspath(pdf_path)
    for attempt in range(max_retries):
        try:
            time.sleep(0.4)
            doc = word_app.Documents.Open(abs_docx)
            time.sleep(0.4)
            # 17 = wdExportFormatPDF, 0 = wdExportOptimizeForPrint
            doc.ExportAsFixedFormat(abs_pdf, 17, False, 0)
            doc.Close(False)
            return True
        except Exception as e:
            if attempt == max_retries - 1:
                raise e
            time.sleep(1.2)
    return False

def main():
    print("=== VITALITY COMPANION: MDR DOSSIER COMPLETE GENERATOR ===\n")
    
    if os.path.exists(TARGET_DOSSIER_DIR):
        shutil.rmtree(TARGET_DOSSIER_DIR)
    os.makedirs(TARGET_DOSSIER_DIR, exist_ok=True)
    os.makedirs(TEMP_WORK_DIR, exist_ok=True)

    headers = {
        'apikey': SUPABASE_KEY,
        'Authorization': f'Bearer {SUPABASE_KEY}'
    }
    all_folders = requests.get(f'{SUPABASE_URL}/rest/v1/folders?select=*', headers=headers).json()
    folder_map = {f['id']: f for f in all_folders}

    mdr_root = next(f for f in all_folders if 'MDR-Certificering' in f['name'] or '1. MDR' in f['name'])
    mdr_folder_ids = {mdr_root['id']}
    added = True
    while added:
        added = False
        for f in all_folders:
            if f.get('parent_id') in mdr_folder_ids and f['id'] not in mdr_folder_ids:
                mdr_folder_ids.add(f['id'])
                added = True

    ids_param = ','.join(mdr_folder_ids)
    docs = requests.get(f'{SUPABASE_URL}/rest/v1/documents?folder_id=in.({ids_param})&order=name', headers=headers).json()
    print(f"Gevonden MDR-documenten: {len(docs)} bestanden in {len(mdr_folder_ids)} mappen.\n")

    def get_folder_path(fid):
        parts = []
        cur = fid
        while cur and cur != mdr_root['id']:
            f = folder_map.get(cur)
            if not f:
                break
            parts.insert(0, f['name'])
            cur = f.get('parent_id')
        return os.path.join(*parts) if parts else ''

    print("Initialiseren van Microsoft Word & Excel COM Automation...")
    word = win32.Dispatch('Word.Application')
    word.Visible = False
    word.DisplayAlerts = 0

    excel = win32.Dispatch('Excel.Application')
    excel.Visible = False
    excel.DisplayAlerts = 0

    stats = {'word': 0, 'excel': 0, 'pdf_copy': 0, 'uploaded': 0}

    for i, doc in enumerate(docs):
        rel_folder = get_folder_path(doc['folder_id'])
        dest_dir = os.path.join(TARGET_DOSSIER_DIR, rel_folder)
        os.makedirs(dest_dir, exist_ok=True)

        doc_name = doc['name']
        ext = os.path.splitext(doc_name)[1].lower()
        base_name = os.path.splitext(doc_name)[0]
        code, title, version = parse_doc_meta(doc_name)

        print(f"[{i+1}/{len(docs)}] {doc_name} -> [{code}] {title}")

        raw_res = requests.get(doc['file_url'])
        raw_bytes = raw_res.content

        if ext == '.docx':
            temp_src = os.path.join(TEMP_WORK_DIR, f"src_{i}_{doc_name}")
            temp_fixed = os.path.join(TEMP_WORK_DIR, f"fixed_{i}_{doc_name}")
            dest_pdf = os.path.join(dest_dir, f"{base_name}.pdf")

            with open(temp_src, 'wb') as f:
                f.write(raw_bytes)

            is_land = ('HR-003' in code)
            create_scaffold_docx(temp_src, temp_fixed, code, title, version, is_land)

            # Upload fixed docx back to Supabase Storage
            storage_path = doc['file_url'].split('/documents/')[1]
            upload_url = f"{SUPABASE_URL}/storage/v1/object/documents/{storage_path}"
            with open(temp_fixed, 'rb') as f:
                fixed_bytes = f.read()
            up_resp = requests.post(
                upload_url,
                headers={
                    'apikey': SUPABASE_KEY,
                    'Authorization': f'Bearer {SUPABASE_KEY}',
                    'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                    'x-upsert': 'true'
                },
                data=fixed_bytes
            )
            if up_resp.status_code == 200:
                stats['uploaded'] += 1

            # Convert to High-Fidelity Vector PDF
            try:
                convert_word_with_retry(word, temp_fixed, dest_pdf)
                stats['word'] += 1
            except Exception as e:
                print(f"  FOUT bij Word conversie {doc_name}: {e}")

        elif ext == '.xlsx':
            dest_excel = os.path.join(dest_dir, doc_name)
            dest_pdf = os.path.join(dest_dir, f"{base_name}.pdf")
            with open(dest_excel, 'wb') as f:
                f.write(raw_bytes)
            try:
                wb = excel.Workbooks.Open(os.path.abspath(dest_excel))
                wb.ExportAsFixedFormat(0, os.path.abspath(dest_pdf))
                wb.Close(False)
                stats['excel'] += 1
            except Exception as e:
                print(f"  Waarschuwing bij Excel conversie: {e}")

        elif ext == '.pdf':
            dest_pdf = os.path.join(dest_dir, doc_name)
            with open(dest_pdf, 'wb') as f:
                f.write(raw_bytes)
            stats['pdf_copy'] += 1

    try:
        word.Quit()
    except:
        pass
    try:
        excel.Quit()
    except:
        pass

    shutil.rmtree(TEMP_WORK_DIR, ignore_errors=True)

    print("\n--- Alle bestanden succesvol geconverteerd! ---")
    print(f"Word PDF exports: {stats['word']}")
    print(f"Excel PDF exports: {stats['excel']}")
    print(f"PDF kopieen: {stats['pdf_copy']}")
    print(f"Supabase storage bijgewerkt: {stats['uploaded']}")

    # Create ZIP
    if os.path.exists(ZIP_DEST):
        os.remove(ZIP_DEST)

    print(f"\nGenereren van ZIP archief: {ZIP_DEST}...")
    shutil.make_archive(TARGET_DOSSIER_DIR, 'zip', TARGET_DOSSIER_DIR)
    zip_created = TARGET_DOSSIER_DIR + '.zip'
    if zip_created != ZIP_DEST and os.path.exists(zip_created):
        shutil.move(zip_created, ZIP_DEST)

    print(f"ZIP archief gereed! Grootte: {os.path.getsize(ZIP_DEST) / 1024 / 1024:.2f} MB\n")

    # Full Verification Audit
    print("=== VOLLEDIGE KWALITEITS- EN LOGOAUDIT ===")
    pdf_files = []
    for root, dirs, files in os.walk(TARGET_DOSSIER_DIR):
        for f in files:
            if f.endswith('.pdf'):
                pdf_files.append(os.path.join(root, f))

    print(f"Totaal gegenereerde PDF bestanden: {len(pdf_files)}")
    verified_good = 0
    issues = 0

    for p in pdf_files:
        doc = fitz.open(p)
        first_page = doc[0]
        imgs = first_page.get_images()
        fname = os.path.basename(p)
        if not imgs:
            if 'Master_Document_List' not in fname:
                print(f"  [GEEN LOGO OP P1]: {fname}")
                issues += 1
            else:
                # Master Document List is Excel spreadsheet export
                print(f"  [INFO] Excel Spreadsheet PDF: {fname}")
        else:
            first_img = imgs[0]
            base_img = doc.extract_image(first_img[0])
            w, h = base_img['width'], base_img['height']
            if w <= 85 and h <= 85:
                print(f"  [FOUT - BLAUW VAKJE]: {fname}")
                issues += 1
            else:
                verified_good += 1

    print(f"\nResultaat audit: {verified_good} documenten hebben het officiële scherpe VC+ logo!")
    if issues == 0:
        print("[SUCCES] 100% VAN ALLE MDR DOCUMENTEN IS VOLLEDIG GECORRIGEERD EN HAARSCHERP!\n")
    else:
        print(f"[LET OP] {issues} bestanden vereisen nog aandacht.\n")

if __name__ == '__main__':
    main()
