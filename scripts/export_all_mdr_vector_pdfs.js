const { createClient } = require('@supabase/supabase-js');
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const supabase = createClient(
  'https://iwqpalvbnhrbdilrieis.supabase.co',
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Iml3cXBhbHZibmhyYmRpbHJpZWlzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzg1MTMxNzksImV4cCI6MjA5NDA4OTE3OX0.mM4Xpk2lQwjUj1PSx9-m-G91JZqLzeax-UX4tMNjqxk'
);

const userDownloads = path.join(process.env.USERPROFILE || 'C:\\Users\\LeonBoumanLNTrading', 'Downloads');
const targetDossierDir = path.join(userDownloads, 'Vitality_MDR_Compleet_Vector_PDF_Dossier');
const tempWorkDir = path.join(__dirname, '..', 'temp_docx_export');

async function main() {
  console.log('=== VITALITY COMPANION: MDR VECTOR PDF EXPORTER ===\n');

  if (fs.existsSync(targetDossierDir)) {
    fs.rmSync(targetDossierDir, { recursive: true, force: true });
  }
  fs.mkdirSync(targetDossierDir, { recursive: true });

  if (fs.existsSync(tempWorkDir)) {
    fs.rmSync(tempWorkDir, { recursive: true, force: true });
  }
  fs.mkdirSync(tempWorkDir, { recursive: true });

  // 1. Fetch folders
  const { data: allFolders, error: fErr } = await supabase.from('folders').select('*');
  if (fErr) throw fErr;

  const folderMap = new Map();
  allFolders.forEach(f => folderMap.set(f.id, f));

  // Find MDR root folder and all its descendants
  const mdrRoot = allFolders.find(f => f.name.includes('MDR-Certificering') || f.name.includes('1. MDR'));
  if (!mdrRoot) throw new Error('MDR-Certificering folder not found');

  const mdrFolderIds = new Set([mdrRoot.id]);
  let added = true;
  while (added) {
    added = false;
    for (const f of allFolders) {
      if (f.parent_id && mdrFolderIds.has(f.parent_id) && !mdrFolderIds.has(f.id)) {
        mdrFolderIds.add(f.id);
        added = true;
      }
    }
  }

  // 2. Fetch all documents in these folders
  const { data: docs, error: dErr } = await supabase
    .from('documents')
    .select('*')
    .in('folder_id', Array.from(mdrFolderIds))
    .order('name');
  if (dErr) throw dErr;

  console.log(`Gevonden MDR-documenten: ${docs.length} bestanden in ${mdrFolderIds.size} mappen.\n`);

  // Helper to build relative folder path
  function getFolderPath(folderId) {
    const parts = [];
    let cur = folderId;
    while (cur && cur !== mdrRoot.id) {
      const f = folderMap.get(cur);
      if (!f) break;
      parts.unshift(f.name);
      cur = f.parent_id;
    }
    return parts.join(path.sep);
  }

  const docxConversionQueue = [];

  for (let i = 0; i < docs.length; i++) {
    const doc = docs[i];
    const relFolder = getFolderPath(doc.folder_id);
    const destDir = path.join(targetDossierDir, relFolder);
    fs.mkdirSync(destDir, { recursive: true });

    const ext = path.extname(doc.name).toLowerCase();
    const baseName = path.basename(doc.name, ext);

    console.log(`[${i + 1}/${docs.length}] Verwerken: ${doc.name}`);

    try {
      const fetchUrl = `${doc.file_url}${doc.file_url.includes('?') ? '&' : '?'}t=${Date.now()}`;
      const res = await fetch(fetchUrl);
      const arrayBuf = await res.arrayBuffer();
      const buffer = Buffer.from(arrayBuf);

      if (ext === '.docx') {
        const tempDocxPath = path.join(tempWorkDir, `${i}_${doc.name}`);
        const destPdfPath = path.join(destDir, `${baseName}.pdf`);
        fs.writeFileSync(tempDocxPath, buffer);
        docxConversionQueue.push({
          docxPath: tempDocxPath,
          pdfPath: destPdfPath,
          name: doc.name
        });
      } else if (ext === '.pdf') {
        const destPdfPath = path.join(destDir, doc.name);
        fs.writeFileSync(destPdfPath, buffer);
      } else {
        // e.g. Excel spreadsheet: save as original file
        const destFilePath = path.join(destDir, doc.name);
        fs.writeFileSync(destFilePath, buffer);
      }
    } catch (err) {
      console.warn(`  Waarschuwing bij downloaden ${doc.name}:`, err.message);
    }
  }

  console.log(`\nWord Vector PDF conversie starten voor ${docxConversionQueue.length} documenten via Microsoft Word Engine...`);

  // Write a PowerShell batch conversion script for Word
  const psScriptPath = path.join(tempWorkDir, 'convert_batch.ps1');
  const psScript = `
$word = New-Object -ComObject Word.Application
$word.Visible = $false
$word.DisplayAlerts = 0

$items = @(
${docxConversionQueue.map(item => `  @{ Docx = "${item.docxPath.replace(/\\/g, '\\\\')}"; Pdf = "${item.pdfPath.replace(/\\/g, '\\\\')}"; Name = "${item.name}" }`).join(',\n')}
)

$count = 0
foreach ($item in $items) {
    $count++
    Write-Host "[$count/$($items.Count)] Converteer naar Vector PDF: $($item.Name)..."
    try {
        $doc = $word.Documents.Open($item.Docx)
        # 17 = wdExportFormatPDF
        $doc.ExportAsFixedFormat($item.Pdf, 17)
        $doc.Close($false)
    } catch {
        Write-Warning "Fout bij $($item.Name): $($_.Exception.Message)"
    }
}

$word.Quit()
Write-Host "Conversie voltooid!"
`;

  fs.writeFileSync(psScriptPath, psScript, 'utf8');

  execSync(`powershell -ExecutionPolicy Bypass -File "${psScriptPath}"`, { stdio: 'inherit' });

  // Clean up temp directory
  try {
    fs.rmSync(tempWorkDir, { recursive: true, force: true });
  } catch (e) {}

  // Create ZIP archive
  const zipPath = path.join(userDownloads, 'Vitality_MDR_Compleet_Vector_PDF_Dossier.zip');
  if (fs.existsSync(zipPath)) {
    fs.unlinkSync(zipPath);
  }

  console.log(`\nZIP archief genereren: ${zipPath}...`);
  const zipPsScript = `
Compress-Archive -Path "${targetDossierDir}\\*" -DestinationPath "${zipPath}" -Force
`;
  execSync(`powershell -ExecutionPolicy Bypass -Command "${zipPsScript.trim()}"`, { stdio: 'inherit' });

  console.log('\n======================================================');
  console.log('✅ SUCCESVOL AFGEROND!');
  console.log(`📁 Map: ${targetDossierDir}`);
  console.log(`📦 ZIP archief: ${zipPath}`);
  console.log('======================================================\n');
}

main().catch(err => {
  console.error('Fatale fout:', err);
  process.exit(1);
});
