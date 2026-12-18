'use server'

import { createClient } from '@/utils/supabase/server'
import { revalidatePath } from 'next/cache'
import crypto from 'crypto'
import JSZip from 'jszip'
import { cleanHtmlEntities } from '@/lib/utils'
import { rebuildDocxWithHtml } from './docxSync'
import { getAccess, requireInternal } from '@/lib/access'
import { STORAGE_BUCKET, storagePathFromUrl, fileProxyUrl } from '@/lib/storageUrls'

// ----------------------------------------------------------------------
// Opslag-helpers: lezen uit de privé bucket met de sessie van de gebruiker
// (Supabase Storage RLS bepaalt wat iemand mag lezen; auditors alleen hun scope)
// ----------------------------------------------------------------------
type ServerSupabase = Awaited<ReturnType<typeof createClient>>

function encodeStoragePath(path: string): string {
  return path.split('/').map(encodeURIComponent).join('/')
}

async function storageFetch(supabase: ServerSupabase, path: string): Promise<Response | null> {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    const { data } = await supabase.auth.getSession()
    const token = data.session?.access_token
    if (!supabaseUrl || !anonKey || !token) return null

    const url = `${supabaseUrl}/storage/v1/object/${STORAGE_BUCKET}/${encodeStoragePath(path)}?t=${Date.now()}`
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${token}`,
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        Pragma: 'no-cache'
      },
      cache: 'no-store'
    })
    return res.ok ? res : null
  } catch (e) {
    console.warn(`[storage] Kon ${path} niet ophalen:`, e)
    return null
  }
}

async function storageFetchByFileUrl(supabase: ServerSupabase, fileUrl?: string | null): Promise<ArrayBuffer | null> {
  const path = storagePathFromUrl(fileUrl)
  if (!path) return null
  const res = await storageFetch(supabase, path)
  return res ? await res.arrayBuffer() : null
}

export interface DocumentSignature {
  signerName: string
  signerRole: string
  signerEmail?: string
  signedAt: string
  signatureHash: string
  notes?: string
}

export interface DocumentVersionEntry {
  version: string
  status: 'draft' | 'in_review' | 'released' | 'dcr_pending'
  updatedAt: string
  updatedBy: string
  changeReason?: string
  snapshotPath?: string
  signature?: DocumentSignature
}

export interface DocumentControlMetadata {
  documentId: string
  documentName: string
  status: 'draft' | 'in_review' | 'released' | 'dcr_pending'
  version: string
  author: string
  lastModifiedBy: string
  lastModifiedAt: string
  docDate?: string // Official document version date (e.g. '28-09-2026')
  docCode?: string
  isoRef?: string
  content?: string
  releasedAt?: string
  releasedBy?: string
  reviewer?: string
  approver?: string
  signature?: DocumentSignature
  activeDcr?: {
    dcrNumber: string
    requestedBy: string
    requestedAt: string
    reason: string
    changeType: 'minor' | 'major'
    targetVersion: string
  }
  history: DocumentVersionEntry[]
}

export async function getFileManagerData(folderId?: string) {
  const supabase = await createClient()
  
  // Single parallel fetch for subfolders, files, full folder tree, and total count
  const [foldersRes, filesRes, allFoldersRes, totalDocsRes] = await Promise.all([
    folderId 
      ? supabase.from('folders').select('*').eq('parent_id', folderId).order('name')
      : supabase.from('folders').select('*').is('parent_id', null).order('name'),
    folderId
      ? supabase.from('documents').select('*').eq('folder_id', folderId).order('name')
      : supabase.from('documents').select('*').is('folder_id', null).order('name'),
    supabase.from('folders').select('id, name, parent_id').order('name'),
    supabase.from('documents').select('*', { count: 'exact', head: true })
  ])
  
  if (foldersRes.error) return { error: `Folder Error: ${foldersRes.error.message}` }
  if (filesRes.error) return { error: `File Error: ${filesRes.error.message}` }

  const folders = foldersRes.data || []
  const files = filesRes.data || []
  const allFolders = allFoldersRes.data || []
  const totalGlobalDocs = totalDocsRes.count || 0

  // Instant in-memory breadcrumb resolution (0ms, 0 extra queries)
  const folderMap = new Map<string, { id: string; name: string; parent_id: string | null }>()
  for (const f of allFolders) {
    folderMap.set(f.id, f)
  }

  const breadcrumbs: { id: string; name: string }[] = []
  let currentFolderId = folderId
  while (currentFolderId) {
    const f = folderMap.get(currentFolderId)
    if (!f) break
    breadcrumbs.unshift({ id: f.id, name: f.name })
    currentFolderId = f.parent_id || undefined
  }

  return { 
    folders, 
    files,
    allFolders,
    breadcrumbs,
    totalGlobalDocs
  }
}

export async function createFolder(name: string, parentId?: string) {
  const supabase = await createClient()
  await requireInternal(supabase)
  const { data, error } = await supabase
    .from('folders')
    .insert({ name, parent_id: parentId || null })
    .select()
    .single()

  if (error) throw error
  revalidatePath('/dashboard/documents')
  return data
}

export async function getOrCreateFolder(name: string, parentId?: string | null) {
  const supabase = await createClient()
  await requireInternal(supabase)
  
  let query = supabase.from('folders').select('id, name, parent_id').eq('name', name)
  if (parentId) {
    query = query.eq('parent_id', parentId)
  } else {
    query = query.is('parent_id', null)
  }
  
  const { data: existing } = await query.maybeSingle()
  if (existing) {
    return existing
  }
  
  const { data: created, error } = await supabase
    .from('folders')
    .insert({ name, parent_id: parentId || null })
    .select('id, name, parent_id')
    .single()
    
  if (error) {
    console.error('Error creating folder in getOrCreateFolder:', error)
    const { data: retryExisting } = await query.maybeSingle()
    if (retryExisting) return retryExisting
    throw error
  }
  
  return created
}


export async function renameFolder(id: string, newName: string) {
  const supabase = await createClient()
  await requireInternal(supabase)
  const { data, error } = await supabase
    .from('folders')
    .update({ name: newName, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select()
    .single()

  if (error) throw error
  revalidatePath('/dashboard/documents')
  return data
}

export async function renameFile(id: string, newName: string) {
  const supabase = await createClient()
  await requireInternal(supabase)
  const { data, error } = await supabase
    .from('documents')
    .update({ name: newName })
    .eq('id', id)
    .select()
    .single()

  if (error) throw error
  revalidatePath('/dashboard/documents')
  return data
}

export async function uploadFile(formData: FormData) {
  const supabase = await createClient()
  const access = await getAccess(supabase)
  if (!access.isInternal) return { error: 'Geen rechten om bestanden te uploaden.' }
  const file = formData.get('file') as File
  const folderId = formData.get('folderId') as string
  
  console.log('Received on server:', { name: file?.name, size: file?.size, type: file?.type })

  if (!file || !file.name || file.name === 'undefined') {
    return { error: 'Geen geldig bestand ontvangen (leeg of corrupt)' }
  }

  const fileNameParts = file.name.split('.')
  const fileExt = fileNameParts.length > 1 ? fileNameParts.pop() : 'bin'
  const fileName = `${Date.now()}-${Math.random().toString(36).substring(7)}.${fileExt}`
  const filePath = `${fileName}`

  try {
    const { error: uploadError } = await supabase.storage
      .from('documents')
      .upload(filePath, file, {
        cacheControl: '3600',
        upsert: false
      })

    if (uploadError) {
      console.error('Supabase Storage Error:', uploadError)
      return { error: `Storage error: ${uploadError.message}` }
    }

    const { data: { publicUrl } } = supabase.storage
      .from('documents')
      .getPublicUrl(filePath)

    const { data, error: dbError } = await supabase
      .from('documents')
      .insert({
        name: file.name,
        file_url: publicUrl,
        folder_id: folderId || null,
        file_type: file.type
      })
      .select()
      .single()

    if (dbError) {
      console.error('Database Insert Error:', dbError)
      return { error: `Database error: ${dbError.message}` }
    }
    
    revalidatePath('/dashboard/documents')
    return { success: true, data }
  } catch (err: any) {
    console.error('Unexpected upload error:', err)
    return { error: err.message || 'Onbekende serverfout' }
  }
}

export async function deleteItem(id: string, type: 'file' | 'folder') {
  const supabase = await createClient()
  await requireInternal(supabase)
  if (type === 'file') {
    const { error } = await supabase.from('documents').delete().eq('id', id)
    if (error) throw error
  } else {
    const { error } = await supabase.from('folders').delete().eq('id', id)
    if (error) throw error
  }
  revalidatePath('/dashboard/documents')
  return { success: true }
}

export async function getDocumentUrl(storagePath: string) {
  // Privé bucket: altijd via de beveiligde route (login + RLS)
  return fileProxyUrl(`/api/storage/${storagePath}`)
}

export async function getAllFoldersList() {
  const supabase = await createClient()
  const { data, error } = await supabase.from('folders').select('id, name, parent_id').order('name')
  if (error) throw error
  return data || []
}

export async function bulkDeleteItems(items: { id: string, type: 'file' | 'folder' }[]) {
  const supabase = await createClient()
  await requireInternal(supabase)
  const fileIds = items.filter(i => i.type === 'file').map(i => i.id)
  const folderIds = items.filter(i => i.type === 'folder').map(i => i.id)

  if (fileIds.length > 0) {
    const { error: fErr } = await supabase.from('documents').delete().in('id', fileIds)
    if (fErr) throw fErr
  }

  if (folderIds.length > 0) {
    const { error: foErr } = await supabase.from('folders').delete().in('id', folderIds)
    if (foErr) throw foErr
  }

  revalidatePath('/dashboard/documents')
  return { success: true, deletedCount: items.length }
}

export async function bulkMoveItems(items: { id: string, type: 'file' | 'folder' }[], targetFolderId: string | null) {
  const supabase = await createClient()
  await requireInternal(supabase)
  const fileIds = items.filter(i => i.type === 'file').map(i => i.id)
  const folderIds = items.filter(i => i.type === 'folder').map(i => i.id)

  if (fileIds.length > 0) {
    const { error: fErr } = await supabase.from('documents').update({ folder_id: targetFolderId }).in('id', fileIds)
    if (fErr) throw fErr
  }

  if (folderIds.length > 0) {
    const { error: foErr } = await supabase.from('folders').update({ parent_id: targetFolderId, updated_at: new Date().toISOString() }).in('id', folderIds)
    if (foErr) throw foErr
  }

  revalidatePath('/dashboard/documents')
  return { success: true, movedCount: items.length }
}

export async function getItemsForDownload(items: { id: string, type: 'file' | 'folder' }[]) {
  const supabase = await createClient()
  const allControl = await getAllControlMetadata().catch(() => ({} as Record<string, DocumentControlMetadata>))
  const downloadFiles: { name: string, file_url: string, relativePath: string }[] = []

  // 1. Fetch direct files
  const fileIds = items.filter(i => i.type === 'file').map(i => i.id)
  if (fileIds.length > 0) {
    const { data: files } = await supabase
      .from('documents')
      .select('id, name, file_url')
      .in('id', fileIds)

    if (files) {
      for (const f of files) {
        if (f.file_url) {
          const ctrl = allControl[f.id]
          let fileName = f.name
          if (ctrl?.version) {
            fileName = fileName.replace(/_v\d+(?:\.\d+)+/i, `_v${ctrl.version}`)
          }
          downloadFiles.push({
            name: fileName,
            file_url: f.file_url,
            relativePath: fileName
          })
        }
      }
    }
  }

  // 2. Recursively fetch all folders and subfolders
  const folderIds = items.filter(i => i.type === 'folder').map(i => i.id)
  if (folderIds.length > 0) {
    // Helper to fetch all files and subfolders under a given folder
    const collectFolder = async (folderId: string, currentPath: string) => {
      // Get files in this folder
      const { data: files } = await supabase
        .from('documents')
        .select('id, name, file_url')
        .eq('folder_id', folderId)

      if (files) {
        for (const f of files) {
          if (f.file_url) {
            const ctrl = allControl[f.id]
            let fileName = f.name
            if (ctrl?.version) {
              fileName = fileName.replace(/_v\d+(?:\.\d+)+/i, `_v${ctrl.version}`)
            }
            downloadFiles.push({
              name: fileName,
              file_url: f.file_url,
              relativePath: `${currentPath}/${fileName}`
            })
          }
        }
      }

      // Get subfolders in this folder
      const { data: subfolders } = await supabase
        .from('folders')
        .select('id, name')
        .eq('parent_id', folderId)

      if (subfolders) {
        for (const sub of subfolders) {
          await collectFolder(sub.id, `${currentPath}/${sub.name}`)
        }
      }
    }

    for (const folderId of folderIds) {
      const { data: folder } = await supabase
        .from('folders')
        .select('id, name')
        .eq('id', folderId)
        .single()

      if (folder) {
        await collectFolder(folder.id, folder.name)
      }
    }
  }

  return downloadFiles
}

// ----------------------------------------------------------------------
// MDR / ISO 13485 Document Control & Lifecycle Engine
// ----------------------------------------------------------------------

function convertDocxXmlToHtml(docXml: string): string {
  let html = ''
  const bodyMatch = docXml.match(/<w:body>([\s\S]*?)<\/w:body>/)
  if (!bodyMatch) return docXml
  const bodyContent = bodyMatch[1]

  const blockRegex = /(<w:tbl\b[\s\S]*?<\/w:tbl>|<w:p\b[\s\S]*?<\/w:p>)/g
  let match
  while ((match = blockRegex.exec(bodyContent)) !== null) {
    const block = match[0]
    if (block.startsWith('<w:tbl')) {
      html += parseDocxTable(block)
    } else if (block.startsWith('<w:p')) {
      html += parseDocxParagraph(block)
    }
  }

  return html
}

function parseDocxTable(tblXml: string): string {
  let tableHtml = '<table class="word-table" style="width: 100%; table-layout: fixed; border-collapse: collapse; margin: 18px 0; font-size: 13.5px; border: 1px solid #cbd5e1; font-family: inherit;">\n'
  const rowMatches = tblXml.match(/<w:tr\b[\s\S]*?<\/w:tr>/g) || []

  for (const rowXml of rowMatches) {
    tableHtml += '  <tr>\n'
    const cellMatches = rowXml.match(/<w:tc\b[\s\S]*?<\/w:tc>/g) || []

    for (const cellXml of cellMatches) {
      const gridSpanMatch = cellXml.match(/<w:gridSpan\b[^>]*w:val="([^"]+)"/)
      const colSpan = gridSpanMatch ? ` colspan="${gridSpanMatch[1]}"` : ''

      const shdMatch = cellXml.match(/<w:shd\b[^>]*w:fill="([^"]+)"/)
      const fill = shdMatch ? shdMatch[1].toUpperCase() : null
      const isHeaderCell = fill === '1B3A6B' || fill === '003366' || fill === '0F2B54' || fill === '1E3A8A' || fill === '1E40AF'
      const isGrayCell = fill === 'F1F5F9' || fill === 'F8FAFC' || fill === 'E2E8F0' || fill === 'F2F2F2'

      const pMatches = cellXml.match(/<w:p\b[\s\S]*?<\/w:p>/g) || []
      const cellParagraphs = []
      for (const pXml of pMatches) {
        const pInner = parseDocxParagraphInner(pXml)
        if (pInner.trim()) {
          cellParagraphs.push(pInner)
        }
      }
      const cellContent = cellParagraphs.length > 0 ? cellParagraphs.join('<br/>') : '&nbsp;'

      if (isHeaderCell) {
        tableHtml += `    <th${colSpan} style="background-color: #1B3A6B; color: #FFFFFF; border: 1px solid #0f2b54; padding: 10px 14px; text-align: left; font-weight: 700; font-size: 12.5px; letter-spacing: 0.02em; word-break: break-word;">${cellContent}</th>\n`
      } else if (isGrayCell) {
        tableHtml += `    <td${colSpan} style="border: 1px solid #cbd5e1; padding: 9px 12px; background-color: #f8fafc; vertical-align: top; color: #1e293b; font-weight: 600; word-break: break-word;">${cellContent}</td>\n`
      } else {
        tableHtml += `    <td${colSpan} style="border: 1px solid #cbd5e1; padding: 9px 12px; background-color: #ffffff; vertical-align: top; color: #1e293b; word-break: break-word;">${cellContent}</td>\n`
      }
    }
    tableHtml += '  </tr>\n'
  }
  tableHtml += '</table>\n'
  return tableHtml
}

function parseDocxParagraph(pXml: string): string {
  const inner = parseDocxParagraphInner(pXml)
  if (!inner.trim()) return '<p style="margin-bottom: 0.5rem; min-height: 0.8em;">&nbsp;</p>\n'

  const pStyleMatch = pXml.match(/<w:pStyle\b[^>]*w:val="([^"]+)"/)
  const pStyle = pStyleMatch ? pStyleMatch[1] : ''

  if (pStyle === 'Heading1' || pStyle.includes('Heading1') || pStyle.includes('Kop1') || pStyle === 'Title' || pStyle.includes('Titel')) {
    return `<h2 style="color: #1B3A6B; font-size: 1.25rem; font-weight: 700; margin-top: 2rem; margin-bottom: 0.6rem; border-bottom: 2px solid #1B3A6B; padding-bottom: 5px; letter-spacing: -0.01em;">${inner}</h2>\n`
  }
  if (pStyle === 'Heading2' || pStyle.includes('Heading2') || pStyle.includes('Kop2')) {
    return `<h3 style="color: #1B3A6B; font-size: 1.05rem; font-weight: 700; margin-top: 1.4rem; margin-bottom: 0.4rem;">${inner}</h3>\n`
  }
  if (pStyle === 'Heading3' || pStyle.includes('Heading3') || pStyle.includes('Kop3')) {
    return `<h4 style="color: #1B3A6B; font-size: 0.95rem; font-weight: 700; margin-top: 1.1rem; margin-bottom: 0.3rem;">${inner}</h4>\n`
  }

  if (pXml.includes('<w:numPr>')) {
    return `<li style="margin-left: 1.5rem; margin-bottom: 0.4rem; list-style-type: disc; line-height: 1.7; color: #1e293b;">${inner}</li>\n`
  }

  if (inner.includes('⚠ OPEN ACTIE') || inner.includes('OPEN ACTIE:')) {
    return `<div style="background-color: #fef2f2; border-left: 4px solid #ef4444; padding: 12px 16px; margin: 14px 0; border-radius: 0 8px 8px 0; color: #991b1b; font-weight: 500; font-size: 13.5px; line-height: 1.6;">${inner}</div>\n`
  }

  return `<p style="margin-bottom: 0.55rem; line-height: 1.5; color: #1e293b;">${inner}</p>\n`
}

function parseDocxParagraphInner(pXml: string): string {
  const runMatches = pXml.match(/<w:r\b[\s\S]*?<\/w:r>/g) || []
  let result = ''

  for (const rXml of runMatches) {
    const isBold = rXml.includes('<w:b/>') || rXml.includes('<w:b ')
    const isItalic = rXml.includes('<w:i/>') || rXml.includes('<w:i ')
    const isUnderline = rXml.includes('<w:u ') || rXml.includes('<w:u/>')
    const colorMatch = rXml.match(/<w:color\b[^>]*w:val="([^"]+)"/)
    const color = colorMatch ? colorMatch[1].toUpperCase() : null

    const tMatches = rXml.match(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g) || []
    let text = tMatches.map(t => t.replace(/<[^>]+>/g, '')).join('')

    if (!text) continue
    // Word XML text is already XML entity encoded (&amp;, &lt;, &gt;, &quot;, &apos;).
    // Decode XML entities first, then cleanly re-encode for HTML.
    text = text
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'")
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')

    const isRed = color === 'CC0000' || color === 'FF0000' || color === 'C00000' || color === 'ED1C24'
    const isPlaceholderFormat = /^\[+([A-Z0-9_\s\-\.\:\/]+)\]+$/.test(text.trim())

    if (isRed || isPlaceholderFormat) {
      text = `<span data-placeholder="true" class="doc-placeholder" style="color: #CC0000; font-weight: 700; background-color: #fef2f2; padding: 2px 6px; border-radius: 4px; border: 1px dashed #f87171; cursor: pointer;">${text}</span>`
    } else if (color === '1B3A6B' || color === '003366' || color === '0F2B54') {
      text = `<span style="color: #1B3A6B; font-weight: 700;">${text}</span>`
    } else if (color === '00B0A0' || color === '0D9488') {
      text = `<span style="color: #00B0A0; font-weight: 600;">${text}</span>`
    } else if (color === 'FFFFFF') {
      text = `<span style="color: #FFFFFF;">${text}</span>`
    }

    if (isBold) text = `<strong>${text}</strong>`
    if (isItalic) text = `<em>${text}</em>`
    if (isUnderline) text = `<u>${text}</u>`

    result += text
  }

  return result
}

function normalizeQmsHeaderHtml(html: string, docName: string): string {
  if (!html || !html.includes('Document ID:') || html.slice(0, 800).includes('<table class="word-table"')) {
    return html
  }

  const getField = (fieldName: string) => {
    const re = new RegExp(`(?:<strong>)?(?:<span[^>]*>)?${fieldName}:?(?:<\\/span>)?(?:<\\/strong>)?\\s*<\\/p>\\s*<p[^>]*>(?:<strong>)?(?:<span[^>]*>)?([\\s\\S]*?)(?:<\\/span>)?(?:<\\/strong>)?<\\/p>`, 'i')
    const m = html.match(re)
    if (m) {
      return m[1].replace(/<[^>]+>/g, '').trim()
    }
    return ''
  }

  const getTitleBlock = () => {
    const m = html.match(/<p[^>]*>(?:<strong>)?(?:<span[^>]*>)?([A-Z0-9_\-]+)\s*(?:\||–|-)\s*([\s\S]*?)(?:<\/span>)?(?:<\/strong>)?<\/p>/i)
    if (m) {
      return {
        code: m[1].replace(/<[^>]+>/g, '').trim(),
        title: m[2].replace(/<[^>]+>/g, '').trim()
      }
    }
    return null
  }

  const titleInfo = getTitleBlock()
  let docCode = getField('Document ID') || titleInfo?.code || ''
  let docTitle = titleInfo?.title || ''
  
  if (!docCode && docName) {
    const nameMatch = docName.match(/^([A-Z0-9]+-[A-Z0-9]+-\d+|[A-Z0-9]+-[A-Z0-9]+|[A-Z]{2,4}-\d+)/i)
    if (nameMatch) docCode = nameMatch[1]
  }
  if (!docTitle && docName) {
    docTitle = docName.replace(/^[A-Z0-9_\-]+_/, '').replace(/_v\d+\.\d+\.docx$/i, '').replace(/_/g, ' ')
  }

  const isoRef = getField('ISO-referentie') || 'ISO 13485:2016 / MDR 2017/745'
  const version = getField('Versie') || '0.1'
  const date = getField('Datum') || '28-09-2026'
  const author = getField('Opgesteld door') || 'Léon Bouman'
  const status = getField('Status') || 'CONCEPT'
  const reviewer = getField('Beoordeeld door') || 'Léon Bouman (QA Manager ad interim)'
  const approver = getField('Goedgekeurd door') || 'Konrad Sack'

  const folderMatch = html.match(/<p[^>]*>(Map:[^<]+)<\/p>/i)
  const folderText = folderMatch ? folderMatch[1].trim() : 'Map: 01_QMS_ISO13485'

  const headerTableHtml = `<p style="margin-bottom: 0.5rem; min-height: 0.8em;">&nbsp;</p>
<p style="margin-bottom: 0.85rem; line-height: 1.8; color: #1e293b;"><strong><span style="color: #1B3A6B; font-weight: 700;">VITALITY COMPANION B.V.</span></strong></p>
<p style="margin-bottom: 0.85rem; line-height: 1.8; color: #1e293b;">${folderText}</p>
<table class="word-table" style="width: 100%; border-collapse: collapse; margin: 18px 0; font-size: 13.5px; border: 1px solid #cbd5e1; font-family: inherit;">
  <tbody><tr>
    <th style="background-color: #1B3A6B; color: #FFFFFF; border: 1px solid #0f2b54; padding: 10px 14px; text-align: left; font-weight: 700; font-size: 12.5px; letter-spacing: 0.02em;"><strong><span style="color: #00B0A0; font-weight: 600;">${docCode}</span></strong><br><strong><span style="color: #FFFFFF;">${docTitle}</span></strong></th>
  </tr>
</tbody></table>
<p style="margin-bottom: 0.5rem; min-height: 0.8em;">&nbsp;</p>
<table class="word-table" style="width: 100%; border-collapse: collapse; margin: 18px 0; font-size: 13.5px; border: 1px solid #cbd5e1; font-family: inherit;">
  <tbody><tr>
    <td colspan="1" style="border: 1px solid #cbd5e1; padding: 9px 12px; background-color: #ffffff; vertical-align: top; color: #1e293b; width: 20%;"><strong><span style="color: #1B3A6B; font-weight: 700;">Document ID:</span></strong></td>
    <td colspan="1" style="border: 1px solid #cbd5e1; padding: 9px 12px; background-color: #ffffff; vertical-align: top; color: #1e293b; width: 30%;"><strong>${docCode}</strong></td>
    <td colspan="1" style="border: 1px solid #cbd5e1; padding: 9px 12px; background-color: #ffffff; vertical-align: top; color: #1e293b; width: 20%;"><strong><span style="color: #1B3A6B; font-weight: 700;">ISO-referentie:</span></strong></td>
    <td colspan="1" style="border: 1px solid #cbd5e1; padding: 9px 12px; background-color: #ffffff; vertical-align: top; color: #1e293b; width: 30%;"><strong>${isoRef}</strong></td>
  </tr>
  <tr>
    <td colspan="1" style="border: 1px solid #cbd5e1; padding: 9px 12px; background-color: #ffffff; vertical-align: top; color: #1e293b;"><strong><span style="color: #1B3A6B; font-weight: 700;">Versie:</span></strong></td>
    <td colspan="1" style="border: 1px solid #cbd5e1; padding: 9px 12px; background-color: #ffffff; vertical-align: top; color: #1e293b;"><strong>${version}</strong></td>
    <td colspan="1" style="border: 1px solid #cbd5e1; padding: 9px 12px; background-color: #ffffff; vertical-align: top; color: #1e293b;"><strong><span style="color: #1B3A6B; font-weight: 700;">Datum:</span></strong></td>
    <td colspan="1" style="border: 1px solid #cbd5e1; padding: 9px 12px; background-color: #ffffff; vertical-align: top; color: #1e293b;"><strong>${date}</strong></td>
  </tr>
  <tr>
    <td colspan="1" style="border: 1px solid #cbd5e1; padding: 9px 12px; background-color: #ffffff; vertical-align: top; color: #1e293b;"><strong><span style="color: #1B3A6B; font-weight: 700;">Opgesteld door:</span></strong></td>
    <td colspan="1" style="border: 1px solid #cbd5e1; padding: 9px 12px; background-color: #ffffff; vertical-align: top; color: #1e293b;">${author}</td>
    <td colspan="1" style="border: 1px solid #cbd5e1; padding: 9px 12px; background-color: #ffffff; vertical-align: top; color: #1e293b;"><strong><span style="color: #1B3A6B; font-weight: 700;">Status:</span></strong></td>
    <td colspan="1" style="border: 1px solid #cbd5e1; padding: 9px 12px; background-color: #ffffff; vertical-align: top; color: #1e293b;"><strong><span style="color: #d97706; font-weight: 600;">${status}</span></strong></td>
  </tr>
  <tr>
    <td colspan="1" style="border: 1px solid #cbd5e1; padding: 9px 12px; background-color: #ffffff; vertical-align: top; color: #1e293b;"><strong><span style="color: #1B3A6B; font-weight: 700;">Beoordeeld door:</span></strong></td>
    <td colspan="1" style="border: 1px solid #cbd5e1; padding: 9px 12px; background-color: #ffffff; vertical-align: top; color: #1e293b;">${reviewer}</td>
    <td colspan="1" style="border: 1px solid #cbd5e1; padding: 9px 12px; background-color: #ffffff; vertical-align: top; color: #1e293b;"><strong><span style="color: #1B3A6B; font-weight: 700;">Goedgekeurd door:</span></strong></td>
    <td colspan="1" style="border: 1px solid #cbd5e1; padding: 9px 12px; background-color: #ffffff; vertical-align: top; color: #1e293b;">${approver}</td>
  </tr>
</tbody></table>
<p style="margin-bottom: 0.5rem; min-height: 0.8em;">&nbsp;</p>
`

  const firstHeadingIdx = html.search(/<h[1-6]\b/i)
  if (firstHeadingIdx === -1) return cleanHtmlEntities(html)

  let restOfDoc = html.slice(firstHeadingIdx)
  restOfDoc = cleanHtmlEntities(restOfDoc)

  return cleanHtmlEntities(headerTableHtml + restOfDoc)
}

function extractMetadataFromHtml(html: string): {
  version?: string
  docCode?: string
  date?: string
  author?: string
  status?: 'draft' | 'in_review' | 'released'
  reviewer?: string
  approver?: string
} {
  if (!html) return {}
  const getCellAfter = (label: string) => {
    const re = new RegExp(label + '[:\\s\\S]{0,150}?</td>\\s*<td[^>]*>([\\s\\S]*?)</td>', 'i')
    const m = html.match(re)
    if (m) {
      return m[1].replace(/<[^>]+>/g, '').trim()
    }
    return null
  }
  
  const versionRaw = getCellAfter('Versie')
  let version: string | undefined
  if (versionRaw) {
    const vm = versionRaw.match(/(\d+(?:\.\d+)+)/)
    if (vm) version = vm[1]
  }
  
  const docCode = getCellAfter('Document ID') || undefined
  const date = getCellAfter('Datum') || undefined
  const author = getCellAfter('Opgesteld door') || undefined
  const statusRaw = getCellAfter('Status')
  const reviewer = getCellAfter('Beoordeeld door') || undefined
  const approver = getCellAfter('Goedgekeurd door') || undefined
  
  let status: 'draft' | 'in_review' | 'released' | undefined
  if (statusRaw) {
    const sLower = statusRaw.toLowerCase()
    if (sLower.includes('vrijgegeven') || sLower.includes('released')) status = 'released'
    else if (sLower.includes('review')) status = 'in_review'
    else if (sLower.includes('concept') || sLower.includes('draft')) status = 'draft'
  }
  
  return { version, docCode, date, author, status, reviewer, approver }
}

async function extractHtmlFromDocxUrl(fileUrl: string, supabase: ServerSupabase): Promise<string> {
  try {
    const arrayBuffer = await storageFetchByFileUrl(supabase, fileUrl)
    if (!arrayBuffer) return ''
    const zip = new JSZip()
    const zipContent = await zip.loadAsync(arrayBuffer)
    const docXml = await zipContent.file('word/document.xml')?.async('text')
    if (!docXml) return ''

    return convertDocxXmlToHtml(docXml)
  } catch (err) {
    console.warn('Could not extract docx html:', err)
    return ''
  }
}

function inferInitialMetadata(docId: string, docName: string): DocumentControlMetadata {
  const versionMatch = docName.match(/_v(\d+\.\d+)/i)
  const codeMatch = docName.match(/^([A-Z0-9]+-[A-Z0-9]+-\d+|[A-Z0-9]+-[A-Z0-9]+|[A-Z]{2,4}-\d+)/i)
  
  const inferredVersion = versionMatch ? versionMatch[1] : '0.1'
  const defaultStatus = 'draft'
  const inferredDocCode = codeMatch ? codeMatch[1].toUpperCase() : undefined

  return {
    documentId: docId,
    documentName: docName,
    status: defaultStatus,
    version: inferredVersion,
    author: 'Leon Bouman / Claude',
    lastModifiedBy: 'Leon Bouman',
    lastModifiedAt: new Date().toISOString(),
    docDate: '28-09-2026',
    docCode: inferredDocCode,
    history: [
      {
        version: inferredVersion,
        status: defaultStatus,
        updatedAt: new Date().toISOString(),
        updatedBy: 'Systeem (Claude Initiatie)',
        changeReason: 'Initiële documentopzet conform MDR 2017/745 & ISO 13485:2016'
      }
    ]
  }
}

async function fetchControlFile(docId: string, supabase: ServerSupabase): Promise<DocumentControlMetadata | null> {
  try {
    const res = await storageFetch(supabase, `_control/${docId}.json`)
    if (!res) return null
    const text = await res.text()
    if (!text || text.trim() === '') return null
    return JSON.parse(text)
  } catch (e) {
    console.warn(`Error fetching control file for ${docId}:`, e)
    return null
  }
}

export async function getDocumentControl(docId: string, docName: string, fileUrl?: string): Promise<DocumentControlMetadata> {
  const supabase = await createClient()
  const controlPath = `_control/${docId}.json`
  // Alleen interne gebruikers schrijven metadata terug; auditors lezen alleen
  const canWrite = (await getAccess(supabase)).isInternal

  // 1. Try cache-busting direct fetch first
  const existing = await fetchControlFile(docId, supabase)
  if (existing) {
    let modified = false
    if (existing.content) {
      const extracted = extractMetadataFromHtml(existing.content)
      if (extracted.version && extracted.version !== existing.version) {
        existing.version = extracted.version
        modified = true
      }
      if (extracted.date && extracted.date !== existing.docDate) {
        existing.docDate = extracted.date
        modified = true
      }
      if (!existing.docDate && extracted.date) {
        existing.docDate = extracted.date
        modified = true
      }
      if (extracted.docCode && !existing.docCode) {
        existing.docCode = extracted.docCode
        modified = true
      }
      const cleaned = cleanHtmlEntities(existing.content)
      if (cleaned !== existing.content) {
        existing.content = cleaned
        modified = true
      }
    }
    // If content is empty or missing, extract initial Word HTML from file
    if ((!existing.content || existing.content.trim() === '') && fileUrl && docName.toLowerCase().endsWith('.docx')) {
      const extractedHtml = await extractHtmlFromDocxUrl(fileUrl, supabase)
      if (extractedHtml) {
        existing.content = cleanHtmlEntities(normalizeQmsHeaderHtml(extractedHtml, docName))
        modified = true
      }
    } else if (existing.content && existing.content.includes('Document ID:') && !existing.content.slice(0, 800).includes('<table class="word-table"')) {
      existing.content = cleanHtmlEntities(normalizeQmsHeaderHtml(existing.content, docName))
      modified = true
    }

    if (modified && canWrite) {
      const metaBuffer = Buffer.from(JSON.stringify(existing, null, 2), 'utf-8')
      await supabase.storage.from('documents').upload(controlPath, metaBuffer, { upsert: true, contentType: 'application/json', cacheControl: '0' })
    }
    return existing
  }

  // 2. Generate initial metadata if not found
  const initial = inferInitialMetadata(docId, docName)
  if (fileUrl && docName.toLowerCase().endsWith('.docx')) {
    const extractedHtml = await extractHtmlFromDocxUrl(fileUrl, supabase)
    if (extractedHtml) {
      initial.content = cleanHtmlEntities(normalizeQmsHeaderHtml(extractedHtml, docName))
    }
  }

  if (canWrite) {
    try {
      const metaBuffer = Buffer.from(JSON.stringify(initial, null, 2), 'utf-8')
      await supabase.storage.from('documents').upload(controlPath, metaBuffer, { upsert: true, contentType: 'application/json', cacheControl: '0' })
    } catch (err) {
      console.warn(`Could not save initial control metadata for ${docId}:`, err)
    }
  }

  return initial
}

async function updateControlIndex(docId: string, meta: DocumentControlMetadata) {
  try {
    const supabase = await createClient()
    let indexData: Record<string, any> = {}

    try {
      const res = await storageFetch(supabase, '_control/_index.json')
      if (res) {
        indexData = await res.json()
      }
    } catch (e) {}

    indexData[docId] = {
      documentId: docId,
      documentName: meta.documentName,
      status: meta.status,
      version: meta.version,
      lastModifiedBy: meta.lastModifiedBy,
      lastModifiedAt: meta.lastModifiedAt,
      docDate: meta.docDate || '28-09-2026',
      docCode: meta.docCode,
      isoRef: meta.isoRef
    }

    const indexBuf = Buffer.from(JSON.stringify(indexData, null, 2), 'utf-8')
    await supabase.storage.from('documents').upload('_control/_index.json', indexBuf, { upsert: true, contentType: 'application/json', cacheControl: '0' })
  } catch (err) {
    console.warn('Failed to update control index:', err)
  }
}

async function syncDocxBinaryToStorage(
  doc: { id?: string; name?: string; file_url?: string } | null,
  current: DocumentControlMetadata,
  supabase: any
) {
  if (!doc?.file_url || !doc?.name?.toLowerCase().endsWith('.docx') || !current.content) {
    return
  }
  try {
    const storagePath = storagePathFromUrl(doc.file_url)
    if (!storagePath) return

    const origBuf = await storageFetchByFileUrl(supabase, doc.file_url)
    if (!origBuf) return

    const updatedDocxBuf = await rebuildDocxWithHtml(origBuf, current.content)

    await supabase.storage.from('documents').upload(storagePath, updatedDocxBuf, {
      upsert: true,
      contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      cacheControl: '0'
    })
  } catch (err) {
    console.warn(`[DOCX Sync] Could not sync binary for ${doc.name}:`, err)
  }
}

export async function saveDocumentDraft(
  docId: string, 
  content: string, 
  authorName: string, 
  note?: string
): Promise<{ success: boolean; metadata: DocumentControlMetadata }> {
  const supabase = await createClient()
  await requireInternal(supabase)
  const controlPath = `_control/${docId}.json`

  // 1. Fetch current metadata or initialize
  const { data: doc } = await supabase.from('documents').select('name, file_url').eq('id', docId).single()
  const current = await getDocumentControl(docId, doc?.name || 'Document', doc?.file_url)

  // 2. Update metadata with the user's fresh edited content
  const now = new Date().toISOString()
  current.content = cleanHtmlEntities(content)
  current.lastModifiedBy = authorName || 'Teamlid'
  current.lastModifiedAt = now

  // Synchronize version and metadata extracted directly from the edited HTML
  const extracted = extractMetadataFromHtml(content)
  if (extracted.version) {
    current.version = extracted.version
  } else {
    current.version = current.version || '0.1'
  }

  if (extracted.date) {
    current.docDate = extracted.date
  } else if (!current.docDate) {
    current.docDate = '28-09-2026'
  }

  if (extracted.status === 'released') {
    current.status = 'released'
  } else if (extracted.status === 'in_review') {
    current.status = 'in_review'
  } else if (current.status === 'in_review' || current.status === 'dcr_pending') {
    // Keep in_review or dcr_pending status on intermediate draft saves
    current.status = current.status
  } else if (extracted.status) {
    current.status = extracted.status
  } else {
    current.status = 'draft'
  }

  if (extracted.docCode) {
    current.docCode = extracted.docCode
  }

  // Update DB filename if it contained version suffix e.g. _v0.1 -> _v0.2
  if (doc?.name && current.version) {
    const updatedName = doc.name.replace(/_v\d+(?:\.\d+)+/i, `_v${current.version}`)
    if (updatedName !== doc.name) {
      await supabase.from('documents').update({ name: updatedName }).eq('id', docId)
      current.documentName = updatedName
    }
  }

  // Append history entry
  if (!current.history) current.history = []
  current.history.unshift({
    version: current.version,
    status: current.status,
    updatedAt: now,
    updatedBy: authorName || 'Teamlid',
    changeReason: note || (current.status === 'in_review' ? `Wijzigingen bijgewerkt (v${current.version})` : `Concept online bewerkt (v${current.version})`)
  })

  // 3. Save snapshot backup and write directly to main control file in storage with cacheControl: '0'
  const backupPath = `_backups/${docId}/v${current.version}_${Date.now()}.json`
  const metaBuffer = Buffer.from(JSON.stringify(current, null, 2), 'utf-8')

  const [upControl, upBackup] = await Promise.all([
    supabase.storage.from('documents').upload(controlPath, metaBuffer, { upsert: true, contentType: 'application/json', cacheControl: '0' }),
    supabase.storage.from('documents').upload(backupPath, metaBuffer, { upsert: true, contentType: 'application/json', cacheControl: '0' })
  ])

  if (upControl.error) {
    console.error('Failed to upload control metadata to Supabase:', upControl.error)
    throw new Error(`Fout bij opslaan in storage: ${upControl.error.message}`)
  }

  // Update lightweight index
  await updateControlIndex(docId, current).catch(() => {})

  // Synchronize DOCX binary in storage
  await syncDocxBinaryToStorage(doc, current, supabase)

  revalidatePath('/dashboard/documents')
  return { success: true, metadata: current }
}

export async function submitForReview(
  docId: string, 
  submitterName: string, 
  note?: string
): Promise<{ success: boolean; metadata: DocumentControlMetadata }> {
  const supabase = await createClient()
  await requireInternal(supabase)
  const controlPath = `_control/${docId}.json`

  const { data: doc } = await supabase.from('documents').select('name, file_url').eq('id', docId).single()
  const current = await getDocumentControl(docId, doc?.name || 'Document', doc?.file_url)

  const now = new Date().toISOString()
  current.status = 'in_review'
  current.lastModifiedBy = submitterName || 'Teamlid'
  current.lastModifiedAt = now

  if (current.content) {
    const extracted = extractMetadataFromHtml(current.content)
    if (extracted.version) {
      current.version = extracted.version
    }
    if (extracted.date) {
      current.docDate = extracted.date
    }
    current.content = cleanHtmlEntities(current.content)
      .replace(
        />CONCEPT</g,
        '>IN REVIEW<'
      ).replace(
        />\s*v(\d+\.\d+)\s*\(Concept\)\s*</g,
        '>v$1 (In Review)<'
      )
  }

  if (doc?.name && current.version) {
    const updatedName = doc.name.replace(/_v\d+(?:\.\d+)+/i, `_v${current.version}`)
    if (updatedName !== doc.name) {
      await supabase.from('documents').update({ name: updatedName }).eq('id', docId)
      current.documentName = updatedName
    }
  }

  current.history.unshift({
    version: current.version,
    status: 'in_review',
    updatedAt: now,
    updatedBy: submitterName || 'Teamlid',
    changeReason: note || `Document voltooid en ingediend voor officiële keuring (v${current.version})`
  })

  const metaBuffer = Buffer.from(JSON.stringify(current, null, 2), 'utf-8')
  const backupPath = `_backups/${docId}/v${current.version}_review_${Date.now()}.json`

  const [upControl] = await Promise.all([
    supabase.storage.from('documents').upload(controlPath, metaBuffer, { upsert: true, contentType: 'application/json', cacheControl: '0' }),
    supabase.storage.from('documents').upload(backupPath, metaBuffer, { upsert: true, contentType: 'application/json', cacheControl: '0' })
  ])

  if (upControl.error) {
    console.error('Failed to submit document for review:', upControl.error)
    throw new Error(`Fout bij indienen: ${upControl.error.message}`)
  }

  // Update lightweight index
  await updateControlIndex(docId, current).catch(() => {})

  // Synchronize DOCX binary in storage
  await syncDocxBinaryToStorage(doc, current, supabase)

  revalidatePath('/dashboard/documents')
  return { success: true, metadata: current }
}

export async function approveAndReleaseDocument(
  docId: string, 
  approverName: string, 
  approverRole: string, 
  approverEmail?: string, 
  notes?: string
): Promise<{ success: boolean; metadata: DocumentControlMetadata }> {
  const supabase = await createClient()
  await requireInternal(supabase)
  const controlPath = `_control/${docId}.json`

  const { data: doc } = await supabase.from('documents').select('name, file_url').eq('id', docId).single()
  const current = await getDocumentControl(docId, doc?.name || 'Document', doc?.file_url)

  const now = new Date().toISOString()
  
  // Calculate target released version: if in DCR, use targetVersion; otherwise v1.0
  let targetVersion = '1.0'
  if (current.activeDcr?.targetVersion) {
    targetVersion = current.activeDcr.targetVersion
  }

  // Generate cryptographic digital signature stamp
  const signatureRaw = `${docId}:${targetVersion}:${approverName}:${approverRole}:${now}:MDR-ISO13485`
  const signatureHash = 'MDR-SIG-' + crypto.createHash('sha256').update(signatureRaw).digest('hex').substring(0, 16).toUpperCase()

  const signature: DocumentSignature = {
    signerName: approverName,
    signerRole: approverRole,
    signerEmail: approverEmail || undefined,
    signedAt: now,
    signatureHash: signatureHash,
    notes: notes || 'Officieel goedgekeurd en vrijgegeven conform MDR 2017/745 / ISO 13485:2016'
  }

  current.version = targetVersion
  current.status = 'released'
  current.releasedAt = now
  current.releasedBy = approverName
  current.signature = signature
  current.lastModifiedBy = approverName
  current.lastModifiedAt = now
  current.activeDcr = undefined // clear active DCR on release

  current.history.unshift({
    version: targetVersion,
    status: 'released',
    updatedAt: now,
    updatedBy: approverName,
    changeReason: `Officieel goedgekeurd & vrijgegeven (v${targetVersion}). Digitale stempel: ${signatureHash}`,
    signature: signature
  })

  // Update DB filename if it contained old version suffix e.g. _v0.1 -> _v1.0
  if (doc?.name) {
    const updatedName = doc.name.replace(/_v\d+\.\d+/i, `_v${targetVersion}`)
    if (updatedName !== doc.name) {
      await supabase.from('documents').update({ name: updatedName }).eq('id', docId)
      current.documentName = updatedName
    }
  }

  const metaBuffer = Buffer.from(JSON.stringify(current, null, 2), 'utf-8')
  const backupPath = `_backups/${docId}/v${targetVersion}_RELEASED_${Date.now()}.json`

  const [upControl] = await Promise.all([
    supabase.storage.from('documents').upload(controlPath, metaBuffer, { upsert: true, contentType: 'application/json', cacheControl: '0' }),
    supabase.storage.from('documents').upload(backupPath, metaBuffer, { upsert: true, contentType: 'application/json', cacheControl: '0' })
  ])

  if (upControl.error) {
    console.error('Failed to release document:', upControl.error)
    throw new Error(`Fout bij vrijgeven: ${upControl.error.message}`)
  }

  // Update lightweight index in background
  updateControlIndex(docId, current).catch(() => {})

  // Synchronize DOCX binary in storage
  await syncDocxBinaryToStorage(doc, current, supabase)

  revalidatePath('/dashboard/documents')
  return { success: true, metadata: current }
}

export async function submitDcr(
  docId: string, 
  requesterName: string, 
  reason: string, 
  changeType: 'minor' | 'major'
): Promise<{ success: boolean; metadata: DocumentControlMetadata }> {
  const supabase = await createClient()
  await requireInternal(supabase)
  const controlPath = `_control/${docId}.json`

  const { data: doc } = await supabase.from('documents').select('name, file_url').eq('id', docId).single()
  const current = await getDocumentControl(docId, doc?.name || 'Document', doc?.file_url)

  const now = new Date().toISOString()
  const currentVer = parseFloat(current.version) || 1.0
  const targetVersion = changeType === 'major' 
    ? `${Math.floor(currentVer) + 1}.0` 
    : `${(Math.floor(currentVer * 10) + 1) / 10}`

  const dcrNumber = `DCR-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`

  current.status = 'dcr_pending'
  current.activeDcr = {
    dcrNumber,
    requestedBy: requesterName,
    requestedAt: now,
    reason,
    changeType,
    targetVersion
  }
  current.lastModifiedBy = requesterName
  current.lastModifiedAt = now

  current.history.unshift({
    version: `${targetVersion}-DRAFT`,
    status: 'dcr_pending',
    updatedAt: now,
    updatedBy: requesterName,
    changeReason: `[${dcrNumber}] ${changeType === 'major' ? 'Majeure' : 'Mineure'} wijziging aangevraagd: ${reason}`
  })

  const metaBuffer = Buffer.from(JSON.stringify(current, null, 2), 'utf-8')
  const backupPath = `_backups/${docId}/DCR_${dcrNumber}_${Date.now()}.json`

  const [upControl] = await Promise.all([
    supabase.storage.from('documents').upload(controlPath, metaBuffer, { upsert: true, contentType: 'application/json', cacheControl: '0' }),
    supabase.storage.from('documents').upload(backupPath, metaBuffer, { upsert: true, contentType: 'application/json', cacheControl: '0' })
  ])

  if (upControl.error) {
    console.error('Failed to submit DCR:', upControl.error)
    throw new Error(`Fout bij aanvragen DCR: ${upControl.error.message}`)
  }

  // Update lightweight index in background
  updateControlIndex(docId, current).catch(() => {})

  revalidatePath('/dashboard/documents')
  return { success: true, metadata: current }
}

export async function getAllControlMetadata(docIds?: string[]): Promise<Record<string, DocumentControlMetadata>> {
  const supabase = await createClient()
  const result: Record<string, DocumentControlMetadata> = {}

  // 1. Snelle route: _index.json (alleen leesbaar voor interne gebruikers)
  try {
    const res = await storageFetch(supabase, '_control/_index.json')
    if (res) {
      const indexData = await res.json()
      if (indexData && typeof indexData === 'object' && Object.keys(indexData).length > 0) {
        return indexData
      }
    }
  } catch (err) {
    console.warn('Fast index fetch failed, falling back to per-file scan:', err)
  }

  const access = await getAccess(supabase)

  // 2. Auditor (of ontbrekende index): alleen metadata van opgegeven documenten
  //    die de gebruiker via RLS mag lezen. Zonder inhoud om de payload klein te houden.
  if (docIds && docIds.length > 0 && !access.isInternal) {
    await Promise.all(
      docIds.map(async (docId) => {
        const meta = await fetchControlFile(docId, supabase)
        if (meta) {
          const { content: _content, ...rest } = meta
          result[docId] = rest as DocumentControlMetadata
        }
      })
    )
    return result
  }
  if (!access.isInternal) return result

  // 3. Fallback voor interne gebruikers: losse control-bestanden scannen en index herbouwen
  try {
    const { data: controlFiles } = await supabase.storage.from('documents').list('_control', { limit: 1000 })
    if (controlFiles && controlFiles.length > 0) {
      await Promise.all(
        controlFiles.map(async (f) => {
          if (!f.name.endsWith('.json') || f.name.startsWith('_')) return
          const docId = f.name.replace('.json', '')
          const meta = await fetchControlFile(docId, supabase)
          if (meta) {
            result[docId] = meta
          }
        })
      )
      // Recreate index in background
      try {
        const indexBuf = Buffer.from(JSON.stringify(result, null, 2), 'utf-8')
        await supabase.storage.from('documents').upload('_control/_index.json', indexBuf, { upsert: true, contentType: 'application/json', cacheControl: '0' })
      } catch (e) {}
    }
  } catch (err) {
    console.warn('Error fetching all control metadata fallback:', err)
  }

  return result
}

export async function getCompleteSystemBackup(): Promise<{ 
  files: { name: string, file_url: string, relativePath: string }[], 
  auditJson: string 
}> {
  const supabase = await createClient()
  await requireInternal(supabase)

  // 1. Fetch all documents in the entire database
  const { data: allDocs } = await supabase.from('documents').select('*')
  const { data: allFolders } = await supabase.from('folders').select('*')

  const folderMap = new Map<string, any>()
  ;(allFolders || []).forEach(f => folderMap.set(f.id, f))

  const getFolderPath = (folderId: string | null): string => {
    if (!folderId) return 'Hoofdmap'
    const parts: string[] = []
    let currentId: string | null = folderId
    while (currentId) {
      const f = folderMap.get(currentId)
      if (!f) break
      parts.unshift(f.name)
      currentId = f.parent_id
    }
    return parts.join('/')
  }

  // 2. Fetch all control metadata and audit logs first
  const allControl = await getAllControlMetadata()

  const files: { name: string, file_url: string, relativePath: string }[] = []
  for (const doc of (allDocs || [])) {
    if (doc.file_url) {
      const folderPath = getFolderPath(doc.folder_id)
      const ctrl = allControl[doc.id]
      let fileName = doc.name
      if (ctrl?.version) {
        fileName = fileName.replace(/_v\d+(?:\.\d+)+/i, `_v${ctrl.version}`)
      }
      files.push({
        name: fileName,
        file_url: doc.file_url,
        relativePath: `${folderPath}/${fileName}`
      })
    }
  }

  const auditReport = {
    exportDate: new Date().toISOString(),
    system: 'Vitality Companion MDR / ISO 13485 Document Portal',
    totalDocuments: allDocs?.length || 0,
    totalFolders: allFolders?.length || 0,
    folders: allFolders || [],
    documents: (allDocs || []).map(d => ({
      ...d,
      control: allControl[d.id] || inferInitialMetadata(d.id, d.name)
    }))
  }

  return {
    files,
    auditJson: JSON.stringify(auditReport, null, 2)
  }
}



