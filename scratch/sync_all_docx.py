import urllib.request
import zipfile
import io
import json
import os
import sys

sys.path.append(r'c:\Users\LeonBoumanLNTrading\LN-Trading\LN-Trading - Documenten\5. Vitality Group\2. Applicatie\vitality-portal\scratch')
from html_to_wordml import html_to_word_xml

supabase_url = 'https://iwqpalvbnhrbdilrieis.supabase.co'
anon_key = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Iml3cXBhbHZibmhyYmRpbHJpZWlzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzg1MTMxNzksImV4cCI6MjA5NDA4OTE3OX0.mM4Xpk2lQwjUj1PSx9-m-G91JZqLzeax-UX4tMNjqxk'
headers = { 'apikey': anon_key, 'Authorization': f'Bearer {anon_key}' }

# 1. Fetch _index.json
req_idx = urllib.request.Request(f"{supabase_url}/storage/v1/object/documents/_control/_index.json", headers=headers)
with urllib.request.urlopen(req_idx) as r:
    index_data = json.loads(r.read().decode())

print(f"Total documents in control index: {len(index_data)}")

# 2. Fetch all documents from documents table
req_docs = urllib.request.Request(f"{supabase_url}/rest/v1/documents?select=id,name,file_url", headers=headers)
with urllib.request.urlopen(req_docs) as r:
    all_docs = json.loads(r.read().decode())

docs_map = {d['id']: d for d in all_docs}

updated_count = 0
failed_count = 0

for doc_id, meta in index_data.items():
    doc = docs_map.get(doc_id)
    if not doc:
        print(f"[-] Doc {doc_id} not found in documents table, skipping")
        continue

    doc_name = meta.get('documentName', doc['name'])
    if not doc_name.lower().endswith('.docx'):
        print(f"[-] Skipping non-docx {doc_name}")
        continue

    # Fetch control JSON to get full HTML content
    req_c = urllib.request.Request(f"{supabase_url}/storage/v1/object/documents/_control/{doc_id}.json", headers=headers)
    try:
        with urllib.request.urlopen(req_c) as r:
            ctrl = json.loads(r.read().decode())
    except Exception as e:
        print(f"[-] Could not load control JSON for {doc_name}: {e}")
        continue

    html_content = ctrl.get('content')
    if not html_content or len(html_content.strip()) < 50:
        print(f"[-] Skipping empty content for {doc_name}")
        continue

    file_url = doc.get('file_url')
    if not file_url:
        print(f"[-] No file_url for {doc_name}")
        continue

    # Extract storage path from file_url
    # URL format: .../storage/v1/object/public/documents/<storage_path>
    storage_path = file_url.split('/storage/v1/object/public/documents/')[-1].split('?')[0]

    try:
        # Fetch original template docx
        req_f = urllib.request.Request(file_url)
        with urllib.request.urlopen(req_f) as r:
            orig_docx_bytes = r.read()

        in_zip = zipfile.ZipFile(io.BytesIO(orig_docx_bytes))
        orig_xml = in_zip.read('word/document.xml').decode('utf-8')

        body_idx = orig_xml.find('<w:body>')
        sectPr_idx = orig_xml.rfind('<w:sectPr')
        if body_idx == -1 or sectPr_idx == -1:
            print(f"[-] Malformed XML in original docx for {doc_name}")
            continue

        pre_body = orig_xml[:body_idx + len('<w:body>')]
        post_body = orig_xml[sectPr_idx:]

        new_body_xml = html_to_word_xml(html_content)
        full_new_xml = pre_body + new_body_xml + post_body

        out_buf = io.BytesIO()
        with zipfile.ZipFile(out_buf, 'w', zipfile.ZIP_DEFLATED) as out_zip:
            for item in in_zip.infolist():
                if item.filename == 'word/document.xml':
                    out_zip.writestr('word/document.xml', full_new_xml.encode('utf-8'))
                else:
                    out_zip.writestr(item, in_zip.read(item.filename))

        updated_docx_bytes = out_buf.getvalue()

        # Upload updated docx to Supabase Storage
        upload_url = f"{supabase_url}/storage/v1/object/documents/{storage_path}"
        up_headers = {
            'apikey': anon_key,
            'Authorization': f'Bearer {anon_key}',
            'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            'x-upsert': 'true'
        }
        up_req = urllib.request.Request(upload_url, data=updated_docx_bytes, headers=up_headers, method='POST')
        with urllib.request.urlopen(up_req) as up_resp:
            pass

        # Update name in documents table if version changed
        target_version = ctrl.get('version')
        if target_version:
            import re
            new_name = re.sub(r'_v\d+(?:\.\d+)+', f'_v{target_version}', doc['name'])
            if new_name != doc['name']:
                patch_url = f"{supabase_url}/rest/v1/documents?id=eq.{doc_id}"
                patch_data = json.dumps({'name': new_name}).encode('utf-8')
                patch_headers = {
                    'apikey': anon_key,
                    'Authorization': f'Bearer {anon_key}',
                    'Content-Type': 'application/json',
                    'Prefer': 'return=minimal'
                }
                patch_req = urllib.request.Request(patch_url, data=patch_data, headers=patch_headers, method='PATCH')
                with urllib.request.urlopen(patch_req) as pr:
                    pass
                print(f"[+] Updated {doc_name} -> {new_name} (version {target_version}) in storage & DB!")
            else:
                print(f"[+] Updated {doc_name} (version {target_version}) in storage!")
        else:
            print(f"[+] Updated {doc_name} in storage!")

        updated_count += 1

    except Exception as e:
        print(f"[!] Error updating {doc_name}: {e}")
        failed_count += 1

print(f"\nFINISHED SYNC! Updated {updated_count} documents, {failed_count} failures.")
