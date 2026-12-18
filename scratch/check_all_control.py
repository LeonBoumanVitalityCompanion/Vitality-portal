import urllib.request
import json

supabase_url = 'https://iwqpalvbnhrbdilrieis.supabase.co'
anon_key = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Iml3cXBhbHZibmhyYmRpbHJpZWlzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzg1MTMxNzksImV4cCI6MjA5NDA4OTE3OX0.mM4Xpk2lQwjUj1PSx9-m-G91JZqLzeax-UX4tMNjqxk'
headers = { 'apikey': anon_key, 'Authorization': f'Bearer {anon_key}' }

# Get all documents
req_docs = urllib.request.Request(f"{supabase_url}/rest/v1/documents?select=id,name,file_url,folder_id", headers=headers)
with urllib.request.urlopen(req_docs) as r:
    all_docs = json.loads(r.read().decode())

print("Total documents in database:", len(all_docs))

docs_with_control = 0
docs_with_content = 0

for d in all_docs:
    req_c = urllib.request.Request(f"{supabase_url}/storage/v1/object/documents/_control/{d['id']}.json", headers=headers)
    try:
        with urllib.request.urlopen(req_c) as r:
            c = json.loads(r.read().decode())
            docs_with_control += 1
            if c.get("content"):
                docs_with_content += 1
    except:
        pass

print(f"Docs with control file: {docs_with_control}")
print(f"Docs with HTML content: {docs_with_content}")
