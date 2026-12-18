import HTMLtoDOCX from 'html-to-docx'
import fs from 'fs'

async function run() {
  const html = `
    <!DOCTYPE html>
    <html>
      <head><meta charset="utf-8"></head>
      <body>
        <h1>Vitality Companion - QMS Handboek</h1>
        <p>Dit is een test van <strong>versie 0.2</strong> met bijgewerkte inhoud.</p>
        <table border="1">
          <tr><th>Document ID</th><th>Status</th></tr>
          <tr><td>QMS-HB-001</td><td>In Review</td></tr>
        </table>
      </body>
    </html>
  `
  const docxBlob = await HTMLtoDOCX(html, null, {
    table: { row: { cantSplit: true } },
    footer: true,
    pageNumber: true
  })
  fs.writeFileSync('test_output.docx', Buffer.from(docxBlob))
  console.log('Success! test_output.docx written, size:', fs.statSync('test_output.docx').size)
}

run().catch(console.error)
