import HTMLtoDOCX from 'html-to-docx'
import fs from 'fs'

async function run() {
  const supabaseUrl = 'https://iwqpalvbnhrbdilrieis.supabase.co'
  const anonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Iml3cXBhbHZibmhyYmRpbHJpZWlzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzg1MTMxNzksImV4cCI6MjA5NDA4OTE3OX0.mM4Xpk2lQwjUj1PSx9-m-G91JZqLzeax-UX4tMNjqxk'
  
  const docId = '1c9f3c0d-b17f-4c60-ab3d-80944fc0d7c2' // RMP-VC01-001
  const res = await fetch(`${supabaseUrl}/storage/v1/object/documents/_control/${docId}.json`, {
    headers: { 'apikey': anonKey, 'Authorization': `Bearer ${anonKey}` }
  })
  const ctrl = await res.json()
  console.log('Fetched control for:', ctrl.documentName, 'version:', ctrl.version, 'content len:', ctrl.content.length)

  const docxBlob = await HTMLtoDOCX(ctrl.content, null, {
    table: { row: { cantSplit: true } },
    footer: true,
    pageNumber: true,
    title: ctrl.documentName
  })

  fs.writeFileSync('scratch/rmp_test.docx', Buffer.from(docxBlob))
  console.log('RMP DOCX written successfully, size:', fs.statSync('scratch/rmp_test.docx').size)
}

run().catch(console.error)
