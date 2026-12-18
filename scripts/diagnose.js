const { createClient } = require('@supabase/supabase-js');
const fs = require('fs');
const JSZip = require('jszip');

const supabase = createClient(
  'https://iwqpalvbnhrbdilrieis.supabase.co',
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Iml3cXBhbHZibmhyYmRpbHJpZWlzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzg1MTMxNzksImV4cCI6MjA5NDA4OTE3OX0.mM4Xpk2lQwjUj1PSx9-m-G91JZqLzeax-UX4tMNjqxk'
);

async function check() {
  const { data: docs } = await supabase.from('documents').select('*').in('name', ['SOP-QMS-007_CAPA_v0.1.docx', 'FOR-QMS-HR-003_Trainingsmatrix_v0.1.docx']);
  for (const doc of docs) {
    const res = await fetch(doc.file_url);
    const buf = Buffer.from(await res.arrayBuffer());
    const zip = await JSZip.loadAsync(buf);
    console.log('=== ' + doc.name + ' ===');
    const ft = zip.file('word/fontTable.xml');
    if (ft) {
      const txt = await ft.async('text');
      const names = txt.match(/w:name="([^"]+)"/g);
      console.log('fontTable fonts:', names);
    } else {
      console.log('No fontTable.xml');
    }
    const docXml = zip.file('word/document.xml');
    if (docXml) {
      const txt = await docXml.async('text');
      const rFonts = txt.match(/w:ascii="([^"]+)"/g);
      console.log('document.xml rFonts:', [...new Set(rFonts)]);
    }
  }
}
check();
