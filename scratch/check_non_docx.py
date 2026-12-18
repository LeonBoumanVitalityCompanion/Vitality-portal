import urllib.request
import json

supabase_url = 'https://iwqpalvbnhrbdilrieis.supabase.co'
anon_key = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Iml3cXBhbHZibmhyYmRpbHJpZWlzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzg1MTMxNzksImV4cCI6MjA5NDA4OTE3OX0.mM4Xpk2lQwjUj1PSx9-m-G91JZqLzeax-UX4tMNjqxk'
headers = { 'apikey': anon_key, 'Authorization': f'Bearer {anon_key}' }

# Get _index.json
req = urllib.request.Request(f"{supabase_url}/storage/v1/object/documents/_control/_index.json", headers=headers)
with urllib.request.urlopen(req) as r:
    idx = json.loads(r.read().decode())

print(f"Total entries in _index.json: {len(idx)}")
non_docx = []
for k, v in idx.items():
    name = v.get("documentName", "")
    if not name.endswith(".docx"):
        non_docx.append((k, name))

print("Non-docx documents in index:", non_docx)
