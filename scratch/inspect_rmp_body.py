import urllib.request
import zipfile
import io
import json

supabase_url = 'https://iwqpalvbnhrbdilrieis.supabase.co'
anon_key = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Iml3cXBhbHZibmhyYmRpbHJpZWlzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzg1MTMxNzksImV4cCI6MjA5NDA4OTE3OX0.mM4Xpk2lQwjUj1PSx9-m-G91JZqLzeax-UX4tMNjqxk'
headers = { 'apikey': anon_key, 'Authorization': f'Bearer {anon_key}' }

# Get RMP row
req = urllib.request.Request(f"{supabase_url}/rest/v1/documents?id=eq.1c9f3c0d-b17f-4c60-ab3d-80944fc0d7c2", headers=headers)
with urllib.request.urlopen(req) as r:
    doc = json.loads(r.read().decode())[0]

print("File url:", doc['file_url'])
req_f = urllib.request.Request(doc['file_url'])
with urllib.request.urlopen(req_f) as r:
    docx_bytes = r.read()

with zipfile.ZipFile(io.BytesIO(docx_bytes)) as z:
    xml = z.read("word/document.xml").decode("utf-8")

print("XML length:", len(xml))
body_start = xml.find("<w:body>")
body_end = xml.rfind("</w:body>")
print("Body start:", body_start, "Body end:", body_end)
sectPr_idx = xml.rfind("<w:sectPr")
print("sectPr idx:", sectPr_idx)
print("Trailing part after sectPr:")
print(xml[sectPr_idx:sectPr_idx+300])
