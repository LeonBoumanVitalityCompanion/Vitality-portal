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

doc_id = '9ce9618a-f551-4972-96b2-2ebf067b3585' # QMS-HB-001

req_doc = urllib.request.Request(f"{supabase_url}/rest/v1/documents?id=eq.{doc_id}", headers=headers)
with urllib.request.urlopen(req_doc) as r:
    doc = json.loads(r.read().decode())[0]

req_f = urllib.request.Request(doc['file_url'])
with urllib.request.urlopen(req_f) as r:
    orig_docx_bytes = r.read()

req_c = urllib.request.Request(f"{supabase_url}/storage/v1/object/documents/_control/{doc_id}.json", headers=headers)
with urllib.request.urlopen(req_c) as r:
    ctrl = json.loads(r.read().decode())

html_content = ctrl.get('content', '')
print("Fetched QMS HTML content length:", len(html_content))

in_zip = zipfile.ZipFile(io.BytesIO(orig_docx_bytes))
orig_xml = in_zip.read('word/document.xml').decode('utf-8')

body_idx = orig_xml.find('<w:body>')
sectPr_idx = orig_xml.rfind('<w:sectPr')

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

with open('scratch/qms_test.docx', 'wb') as f:
    f.write(out_buf.getvalue())

print("Created scratch/qms_test.docx! Size:", os.path.getsize('scratch/qms_test.docx'))
