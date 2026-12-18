'use client'

import { useState, useMemo, useRef, useEffect, useCallback } from 'react'
import { 
  X, Save, Send, CheckCircle, AlertTriangle, 
  FileText, Sparkles, ShieldCheck, Loader2,
  Bold, Italic, Underline, List, ListOrdered, 
  Heading1, Heading2, Palette, Printer, Scissors,
  Plus, Trash2, Eraser, ZoomIn, ZoomOut,
  RotateCcw, RotateCw, Search, Check, ArrowRight, Download, MessageSquare, Eye
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { 
  DocumentControlMetadata, 
  saveDocumentDraft, 
  submitForReview 
} from '@/app/dashboard/documents/actions'
import type { MyAccess } from '@/app/dashboard/opmerkingen/actions'
import { CommentsPanel } from '@/components/mdr/CommentsPanel'
import { cn, cleanHtmlEntities } from '@/lib/utils'
import { downloadDocumentAsPdf } from '@/lib/pdfGenerator'
import { portalLogoUrl } from '@/lib/storageUrls'

interface OnlineDocumentEditorProps {
  documentId: string
  documentName: string
  fileUrl?: string
  initialControl: DocumentControlMetadata
  currentUserEmail?: string
  onClose: () => void
  onSaveSuccess: (updated: DocumentControlMetadata) => void
  /** Alleen-lezen weergave (externe auditors): geen bewerken/opslaan/indienen */
  readOnly?: boolean
  /** Toegangsgegevens van de ingelogde gebruiker; nodig voor het opmerkingenpaneel */
  access?: MyAccess | null
}

interface PlaceholderItem {
  text: string
  clean: string
  count: number
}

function formatDocumentTitle(name: string, code?: string) {
  let clean = name.replace(/\.docx?$/i, '').replace(/_v\d+(\.\d+)?$/i, '')
  if (code && clean.startsWith(code)) {
    clean = clean.substring(code.length).replace(/^[-_\s]+/, '')
  }
  clean = clean.replace(/_/g, ' ')
  return code ? `${code} — ${clean}` : clean
}

function formatDocumentDate(docDate?: string): string {
  if (docDate && docDate.trim()) {
    const trimmed = docDate.trim()
    if (/^\d{1,2}[-\/\.]\d{1,2}[-\/\.]\d{4}$/.test(trimmed)) {
      return trimmed
    }
    const parsed = new Date(trimmed)
    if (!isNaN(parsed.getTime())) {
      return parsed.toLocaleDateString('nl-NL')
    }
    return trimmed
  }
  return '28-09-2026'
}

function extractTableMetadataFromDom(el: HTMLElement) {
  const tables = el.querySelectorAll('table')
  for (const t of Array.from(tables)) {
    const rows = t.querySelectorAll('tr')
    let docDate: string | undefined
    let version: string | undefined
    let status: string | undefined
    for (const r of Array.from(rows)) {
      const cells = r.querySelectorAll('td, th')
      for (let i = 0; i < cells.length; i++) {
        const cellText = (cells[i].textContent || '').trim()
        if (cellText.startsWith('Datum') && i + 1 < cells.length) {
          docDate = (cells[i + 1].textContent || '').trim()
        }
        if (cellText.startsWith('Versie') && i + 1 < cells.length) {
          const vText = (cells[i + 1].textContent || '').trim()
          const vm = vText.match(/(\d+(?:\.\d+)+)/)
          if (vm) version = vm[1]
        }
        if (cellText.startsWith('Status') && i + 1 < cells.length) {
          status = (cells[i + 1].textContent || '').trim()
        }
      }
    }
    if (docDate || version || status) {
      return { docDate, version, status }
    }
  }
  return {}
}

export function OnlineDocumentEditor({
  documentId,
  documentName,
  initialControl,
  currentUserEmail,
  onClose,
  onSaveSuccess,
  readOnly = false,
  access = null
}: OnlineDocumentEditorProps) {
  const [control, setControl] = useState<DocumentControlMetadata>(initialControl)
  const [showComments, setShowComments] = useState<boolean>(readOnly)
  const [openCommentCount, setOpenCommentCount] = useState<number | null>(null)
  const [authorName, setAuthorName] = useState<string>(() => {
    if (currentUserEmail?.includes('ronald')) return 'Ronald Menneken'
    if (currentUserEmail?.includes('kwetters')) return 'N. Kwetters'
    if (currentUserEmail?.includes('sack')) return 'Konrad Sack'
    return initialControl.lastModifiedBy || 'Léon Bouman'
  })
  
  const [zoomPercent, setZoomPercent] = useState<number>(100)
  const [isSaving, setIsSaving] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isExportingPdf, setIsExportingPdf] = useState(false)
  const [saveMessage, setSaveMessage] = useState<string | null>(null)
  const [selectedPlaceholder, setSelectedPlaceholder] = useState<string | null>(null)
  const [quickReplaceText, setQuickReplaceText] = useState('')
  const [searchFilter, setSearchFilter] = useState('')
  const [placeholders, setPlaceholders] = useState<PlaceholderItem[]>([])

  const editorRef = useRef<HTMLDivElement>(null)
  const isInitializedRef = useRef(false)

  // Adjust font size of highlighted text or active block
  const handleAdjustFontSize = (delta: number) => {
    if (!editorRef.current) return
    editorRef.current.focus()

    const sel = window.getSelection()
    if (!sel || sel.rangeCount === 0) return

    if (sel.isCollapsed) {
      let node: Node | null = sel.anchorNode
      while (node && node !== editorRef.current) {
        if (node.nodeType === Node.ELEMENT_NODE && ['P', 'TD', 'TH', 'LI', 'H2', 'H3', 'H4', 'SPAN', 'DIV'].includes((node as HTMLElement).tagName)) {
          const elem = node as HTMLElement
          const computed = window.getComputedStyle(elem)
          const currentSize = parseFloat(computed.fontSize) || 14
          const newSize = Math.max(9, Math.min(36, Math.round(currentSize + (delta * 1.5))))
          elem.style.fontSize = `${newSize}px`
          scanPlaceholders()
          return
        }
        node = node.parentNode
      }
    } else {
      const range = sel.getRangeAt(0)
      let parentElem = sel.anchorNode?.parentElement
      let currentSize = 14
      if (parentElem) {
        currentSize = parseFloat(window.getComputedStyle(parentElem).fontSize) || 14
      }
      const newSize = Math.max(9, Math.min(36, Math.round(currentSize + (delta * 1.5))))

      try {
        const span = document.createElement('span')
        span.style.fontSize = `${newSize}px`
        span.appendChild(range.extractContents())
        range.insertNode(span)
        sel.removeAllRanges()
        const newRange = document.createRange()
        newRange.selectNodeContents(span)
        sel.addRange(newRange)
      } catch (e) {
        document.execCommand('fontSize', false, delta > 0 ? '4' : '2')
      }
      scanPlaceholders()
    }
  }

  // Scan editor DOM for red text and [PLACEHOLDERS]
  const scanPlaceholders = useCallback(() => {
    if (!editorRef.current) return
    const el = editorRef.current

    const foundMap = new Map<string, number>()

    // 1. Explicit placeholder tags & red spans/fonts
    const redElements = el.querySelectorAll('[data-placeholder="true"], span[style*="color: #CC0000"], span[style*="color: #cc0000"], span[style*="color: rgb(204, 0, 0)"], font[color*="cc0000" i], font[color="red"]')
    redElements.forEach((elem) => {
      const txt = elem.textContent?.trim() || ''
      if (txt.length > 0 && !['[x]', '[X]', '[ ]'].includes(txt)) {
        foundMap.set(txt, (foundMap.get(txt) || 0) + 1)
      }
    })

    // 2. Scan all text nodes for [BRACKETS]
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
    let node
    const bracketRegex = /\[+([A-Z0-9_\s\-\.\:\/]{2,})\]+/g
    while ((node = walker.nextNode())) {
      const text = node.textContent || ''
      let match
      while ((match = bracketRegex.exec(text)) !== null) {
        const fullMatch = match[0].trim()
        if (!['[x]', '[X]', '[ ]'].includes(fullMatch)) {
          if (!foundMap.has(fullMatch)) {
            foundMap.set(fullMatch, 1)
          }
        }
      }
    }

    const items: PlaceholderItem[] = Array.from(foundMap.entries()).map(([text, count]) => ({
      text,
      clean: text.replace(/^\[+|\]+$/g, '').trim(),
      count
    }))

    setPlaceholders(items)

    // Real-time synchronization of table metadata to status badge
    const tableMeta = extractTableMetadataFromDom(el)
    if (tableMeta.docDate || tableMeta.version) {
      setControl(prev => {
        let changed = false
        const next = { ...prev }
        if (tableMeta.docDate && tableMeta.docDate !== prev.docDate) {
          next.docDate = tableMeta.docDate
          changed = true
        }
        if (tableMeta.version && tableMeta.version !== prev.version) {
          next.version = tableMeta.version
          changed = true
        }
        return changed ? next : prev
      })
    }
  }, [])

  // Initialize editor content with latest control metadata
  useEffect(() => {
    setControl(initialControl)
    if (editorRef.current) {
      const raw = initialControl.content || '<p>Geen inhoud beschikbaar.</p>'
      editorRef.current.innerHTML = cleanHtmlEntities(raw)
      scanPlaceholders()
      const tableMeta = extractTableMetadataFromDom(editorRef.current)
      if (tableMeta.docDate || tableMeta.version) {
        setControl(prev => ({
          ...prev,
          docDate: tableMeta.docDate || prev.docDate || '28-09-2026',
          version: tableMeta.version || prev.version
        }))
      }
    }
  }, [documentId, initialControl, scanPlaceholders])

  // Word formatting helpers (execCommand)
  const execFormat = (command: string, value: string | undefined = undefined) => {
    if (!editorRef.current) return
    editorRef.current.focus()
    document.execCommand(command, false, value)
    scanPlaceholders()
  }

  const handleApplyHeading = (tag: 'h2' | 'h3' | 'p') => {
    if (!editorRef.current) return
    editorRef.current.focus()
    document.execCommand('formatBlock', false, tag)
    scanPlaceholders()
  }

  const handleApplyColor = (color: string) => {
    if (!editorRef.current) return
    editorRef.current.focus()
    document.execCommand('foreColor', false, color)
    scanPlaceholders()
  }

  // Save draft
  const handleSaveDraft = async (customNote?: string) => {
    if (!editorRef.current) return
    setIsSaving(true)
    setSaveMessage(null)

    const currentHtml = cleanHtmlEntities(editorRef.current.innerHTML)

    try {
      const res = await saveDocumentDraft(
        documentId, 
        currentHtml, 
        authorName, 
        customNote || 'Concept online bewerkt in Word Editor'
      )
      if (res.success) {
        setControl(res.metadata)
        onSaveSuccess(res.metadata)
        if (typeof window !== 'undefined') {
          try {
            localStorage.setItem(`doc_draft_${documentId}`, JSON.stringify({
              content: currentHtml,
              savedAt: new Date().toISOString()
            }))
          } catch (e) {}
        }
        setSaveMessage('✅ Concept veilig opgeslagen!')
        setTimeout(() => setSaveMessage(null), 3500)
      }
    } catch (err: any) {
      setSaveMessage(`❌ Fout bij opslaan: ${err.message}`)
    } finally {
      setIsSaving(false)
    }
  }

  // Submit for official review
  const handleSubmitForReview = async () => {
    if (!editorRef.current) return
    setIsSubmitting(true)
    setSaveMessage(null)

    const currentHtml = cleanHtmlEntities(editorRef.current.innerHTML)

    try {
      await saveDocumentDraft(documentId, currentHtml, authorName, 'Laatste wijzigingen voor keuring')
      const res = await submitForReview(documentId, authorName)
      if (res.success) {
        setControl(res.metadata)
        onSaveSuccess(res.metadata)
        setSaveMessage('🚀 Document ingediend voor keuring!')
        setTimeout(() => {
          onClose()
        }, 1200)
      }
    } catch (err: any) {
      setSaveMessage(`❌ Fout bij indienen: ${err.message}`)
    } finally {
      setIsSubmitting(false)
    }
  }

  // Export & Download direct as A4 PDF
  const handleExportPdf = async () => {
    if (!editorRef.current) return
    setIsExportingPdf(true)
    setSaveMessage(null)

    try {
      const currentHtml = cleanHtmlEntities(editorRef.current.innerHTML)
      await downloadDocumentAsPdf({
        title: formatDocumentTitle(documentName, control.docCode),
        code: control.docCode,
        version: control.version || '0.1',
        status: control.status || 'draft',
        date: formatDocumentDate(control.docDate),
        author: control.lastModifiedBy || authorName,
        reviewer: control.reviewer,
        approver: control.approver,
        signature: control.signature,
        content: currentHtml,
      })
      setSaveMessage('📥 PDF succesvol gedownload!')
      setTimeout(() => setSaveMessage(null), 3500)
    } catch (err: any) {
      console.error('PDF export failed:', err)
      setSaveMessage(`❌ Fout bij PDF download: ${err.message}`)
      setTimeout(() => setSaveMessage(null), 3500)
    } finally {
      setIsExportingPdf(false)
    }
  }

  // Jump and highlight a placeholder in the document
  const jumpToPlaceholder = (targetText: string) => {
    setSelectedPlaceholder(targetText)
    setQuickReplaceText('')

    if (!editorRef.current) return

    const el = editorRef.current
    let targetEl: HTMLElement | null = null

    // Check all elements that contain targetText
    const elements = el.querySelectorAll('[data-placeholder="true"], span, font, p, td, b, strong')
    for (const elem of Array.from(elements)) {
      if (elem.textContent?.includes(targetText)) {
        targetEl = elem as HTMLElement
        break
      }
    }

    if (targetEl) {
      targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' })
      
      // Add glowing pulse highlight
      targetEl.classList.add('ring-4', 'ring-amber-400', 'ring-offset-2', 'bg-amber-200', 'transition-all', 'duration-300')
      setTimeout(() => {
        targetEl?.classList.remove('ring-4', 'ring-amber-400', 'ring-offset-2', 'bg-amber-200')
      }, 2500)

      // Focus and select text
      const range = document.createRange()
      range.selectNodeContents(targetEl)
      const sel = window.getSelection()
      if (sel) {
        sel.removeAllRanges()
        sel.addRange(range)
      }
    }
  }

  // Replace placeholder throughout document
  const handleReplacePlaceholder = (targetText: string, replacement: string) => {
    if (!replacement.trim() || !editorRef.current) return

    const el = editorRef.current

    // 1. Clean attributes on any element containing or matching targetText
    const elements = el.querySelectorAll('[data-placeholder="true"], span, font, b, strong, td')
    elements.forEach((elem) => {
      if (elem.textContent?.includes(targetText)) {
        if (
          elem.tagName === 'FONT' || 
          elem.getAttribute('data-placeholder') === 'true' || 
          elem.getAttribute('style')?.toLowerCase().includes('cc0000') || 
          elem.getAttribute('style')?.includes('rgb(204, 0, 0)')
        ) {
          elem.removeAttribute('data-placeholder')
          elem.removeAttribute('color')
          elem.setAttribute('style', 'color: #1e293b; font-weight: 500;')
          elem.className = ''
        }
      }
    })

    // 2. Replace all occurrences in text nodes
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
    let node
    while ((node = walker.nextNode())) {
      if (node.textContent && node.textContent.includes(targetText)) {
        node.textContent = node.textContent.replaceAll(targetText, replacement.trim())
      }
    }

    setSelectedPlaceholder(null)
    setQuickReplaceText('')
    scanPlaceholders()
  }

  // Insert Page Break helper (User can click button or press Ctrl+Enter to split onto a new page)
  const handleInsertPageBreak = useCallback(() => {
    if (!editorRef.current) return
    editorRef.current.focus()

    const sel = window.getSelection()
    if (!sel || sel.rangeCount === 0) return

    const range = sel.getRangeAt(0)
    range.deleteContents()

    const pbWrapper = document.createElement('div')
    pbWrapper.className = 'doc-page-break-indicator my-5 select-none'
    pbWrapper.setAttribute('data-page-break', 'true')
    pbWrapper.setAttribute('contenteditable', 'false')
    pbWrapper.innerHTML = `
      <div style="display: flex; align-items: center; justify-content: center; position: relative; margin: 18px 0; user-select: none;">
        <div style="position: absolute; left: 0; right: 0; border-top: 2px dashed #93c5fd;"></div>
        <span style="position: relative; background-color: #eff6ff; color: #1d4ed8; padding: 3px 12px; font-size: 11px; font-weight: 700; border-radius: 9999px; border: 1px solid #bfdbfe; font-family: monospace; letter-spacing: 0.03em; display: inline-flex; align-items: center; gap: 4px;">
          📄 PAGINA-EINDE (NIEUWE A4 PAGINA BIJ AFDRUKKEN)
        </span>
      </div>
    `

    const extraP = document.createElement('p')
    extraP.innerHTML = '<br/>'

    range.insertNode(extraP)
    range.insertNode(pbWrapper)

    // Position cursor on the new paragraph
    const newRange = document.createRange()
    newRange.setStart(extraP, 0)
    newRange.collapse(true)
    sel.removeAllRanges()
    sel.addRange(newRange)

    scanPlaceholders()
  }, [scanPlaceholders])

  // Insert Row in active table (duplicates col count and styles)
  const handleAddTableRow = useCallback(() => {
    if (!editorRef.current) return
    editorRef.current.focus()

    const sel = window.getSelection()
    if (!sel || sel.rangeCount === 0) return

    let node: Node | null = sel.anchorNode
    let targetRow: HTMLTableRowElement | null = null

    while (node && node !== editorRef.current) {
      if (node.nodeName === 'TR') {
        targetRow = node as HTMLTableRowElement
        break
      }
      node = node.parentNode
    }

    if (targetRow && targetRow.parentElement) {
      const colCount = targetRow.children.length || 2
      const newRow = document.createElement('tr')
      for (let i = 0; i < colCount; i++) {
        const td = document.createElement('td')
        td.setAttribute('style', 'border: 1px solid #cbd5e1; padding: 9px 12px; background-color: #ffffff; vertical-align: top; color: #1e293b; word-break: break-word;')
        td.innerHTML = '<br/>'
        newRow.appendChild(td)
      }
      targetRow.insertAdjacentElement('afterend', newRow)

      const firstTd = newRow.firstElementChild as HTMLElement
      if (firstTd) {
        const range = document.createRange()
        range.setStart(firstTd, 0)
        range.collapse(true)
        sel.removeAllRanges()
        sel.addRange(range)
      }
      setSaveMessage('➕ Nieuwe tabelrij toegevoegd')
      setTimeout(() => setSaveMessage(null), 2500)
      scanPlaceholders()
    } else {
      setSaveMessage('ℹ️ Klik eerst in een tabel om een rij toe te voegen')
      setTimeout(() => setSaveMessage(null), 3000)
    }
  }, [scanPlaceholders])

  // Delete active row where cursor is located
  const handleDeleteActiveTableRow = useCallback(() => {
    if (!editorRef.current) return
    editorRef.current.focus()

    const sel = window.getSelection()
    if (!sel || sel.rangeCount === 0) return

    let node: Node | null = sel.anchorNode
    let targetRow: HTMLTableRowElement | null = null

    while (node && node !== editorRef.current) {
      if (node.nodeName === 'TR') {
        targetRow = node as HTMLTableRowElement
        break
      }
      node = node.parentNode
    }

    if (targetRow) {
      const table = targetRow.closest('table')
      if (targetRow.querySelector('th') && table && table.rows.length <= 1) {
        return
      }

      const prevRow = targetRow.previousElementSibling as HTMLTableRowElement | null
      const nextRow = targetRow.nextElementSibling as HTMLTableRowElement | null
      targetRow.remove()

      const focusRow = nextRow || prevRow
      if (focusRow && focusRow.firstElementChild) {
        const range = document.createRange()
        range.setStart(focusRow.firstElementChild, 0)
        range.collapse(true)
        sel.removeAllRanges()
        sel.addRange(range)
      }

      setSaveMessage('🗑️ Tabelrij verwijderd')
      setTimeout(() => setSaveMessage(null), 2500)
      scanPlaceholders()
    } else {
      setSaveMessage('ℹ️ Klik eerst in de tabelrij die je wilt verwijderen')
      setTimeout(() => setSaveMessage(null), 3000)
    }
  }, [scanPlaceholders])

  // Clean all completely empty rows in all tables with one click
  const handleCleanEmptyTableRows = useCallback(() => {
    if (!editorRef.current) return
    const tables = editorRef.current.querySelectorAll('table')
    let removedCount = 0

    tables.forEach(table => {
      const rows = Array.from(table.querySelectorAll('tr'))
      rows.forEach(row => {
        if (row.querySelector('th')) return
        const cells = Array.from(row.querySelectorAll('td'))
        if (cells.length === 0) return

        const allEmpty = cells.every(td => {
          const text = (td.textContent || '').replace(/\u00a0/g, ' ').trim()
          return text === ''
        })

        if (allEmpty && table.rows.length > 1) {
          row.remove()
          removedCount++
        }
      })
    })

    if (removedCount > 0) {
      setSaveMessage(`🧹 ${removedCount} lege ${removedCount === 1 ? 'tabelrij' : 'tabelrijen'} opgeruimd`)
      setTimeout(() => setSaveMessage(null), 3000)
      scanPlaceholders()
    } else {
      setSaveMessage('ℹ️ Geen lege tabelrijen gevonden om op te schonen')
      setTimeout(() => setSaveMessage(null), 2500)
    }
  }, [scanPlaceholders])

  // Dedicated Clean Document Print Engine (Multi-page, zero portal noise, exact Word formatting)
  const handlePrintDocument = useCallback(() => {
    if (!editorRef.current) return

    const rawHtml = editorRef.current.innerHTML

    // Parse and optimize document elements for printing
    let processedHtml = rawHtml
    if (typeof window !== 'undefined') {
      try {
        const parser = new DOMParser()
        const parsedDoc = parser.parseFromString(`<div>${rawHtml}</div>`, 'text/html')
        const container = (parsedDoc.body.firstElementChild as HTMLElement) || parsedDoc.body

        // 1. Replace interactive page break badges with CSS page break dividers
        const pbs = container.querySelectorAll('[data-page-break="true"], .doc-page-break, .doc-page-break-indicator')
        pbs.forEach(pb => {
          const div = parsedDoc.createElement('div')
          div.setAttribute('style', 'page-break-before: always !important; break-before: page !important; height: 0; min-height: 0; margin: 0; padding: 0; border: none;')
          pb.replaceWith(div)
        })

        // 2. Intelligent Keep-Together Grouping for Headings & their immediate Content/Tables
        // This solves the Chromium bug where 'break-after: avoid' on headings is ignored before tables
        const headings = Array.from(container.querySelectorAll('h1, h2, h3, h4, h5, h6'))
        headings.forEach(heading => {
          // If already inside a keep-together block or detached, skip
          if (!heading.parentNode || (heading.parentElement && heading.parentElement.classList.contains('doc-keep-together'))) {
            return
          }

          const groupElements: Element[] = [heading]
          let next = heading.nextElementSibling

          while (next) {
            const tagName = next.tagName.toLowerCase()
            const isHeading = /^h[1-6]$/.test(tagName)
            const isSpacerP = tagName === 'p' && (!next.textContent?.trim() || next.innerHTML.includes('&nbsp;'))
            const isShortP = tagName === 'p' && (next.textContent?.trim().length || 0) < 250
            const isTable = tagName === 'table'

            if (isSpacerP) {
              groupElements.push(next)
              next = next.nextElementSibling
            } else if (isHeading) {
              // Consecutive subheading (e.g. h2 followed immediately by h3)
              groupElements.push(next)
              next = next.nextElementSibling
            } else if (isTable) {
              // Table following heading -> include table in keep-together wrapper
              const rowCount = next.querySelectorAll('tr').length
              if (rowCount <= 15) {
                groupElements.push(next)
              }
              break
            } else if (isShortP) {
              groupElements.push(next)
              const following = next.nextElementSibling
              if (following && following.tagName.toLowerCase() === 'table') {
                const rCount = following.querySelectorAll('tr').length
                if (rCount <= 15) {
                  groupElements.push(following)
                }
              }
              break
            } else {
              break
            }
          }

          if (groupElements.length > 1 && heading.parentNode) {
            const wrapper = parsedDoc.createElement('div')
            wrapper.className = 'doc-keep-together'
            wrapper.setAttribute('style', 'page-break-inside: avoid !important; break-inside: avoid !important; margin: 0; padding: 0;')
            
            heading.parentNode.insertBefore(wrapper, heading)
            groupElements.forEach(el => wrapper.appendChild(el))
          }
        })

        // 3. Keep standalone tables up to 15 rows intact so they don't awkwardly split with only 1 header row
        const tables = container.querySelectorAll('table')
        tables.forEach(tbl => {
          const rowCount = tbl.querySelectorAll('tr').length
          const currentStyle = tbl.getAttribute('style') || ''
          if (rowCount <= 15) {
            tbl.setAttribute('style', `${currentStyle}; page-break-inside: avoid !important; break-inside: avoid !important;`)
          } else {
            tbl.setAttribute('style', `${currentStyle}; page-break-inside: auto !important; break-inside: auto !important;`)
          }
        })

        processedHtml = container.innerHTML
      } catch (e) {
        console.warn('Print DOM parsing fallback:', e)
      }
    }

    const docContent = processedHtml
    const docTitle = formatDocumentTitle(documentName, control.docCode)
    const statusText = control.status === 'released' 
      ? `VRIJGEGEVEN (v${control.version})` 
      : control.status === 'in_review' 
      ? `IN REVIEW (v${control.version})` 
      : `CONCEPT (v${control.version})`
    const statusDotColor = control.status === 'released'
      ? '#10b981'
      : control.status === 'in_review'
      ? '#2563eb'
      : '#d97706'
    const statusColor = control.status === 'released'
      ? '#065f46'
      : control.status === 'in_review'
      ? '#1e40af'
      : '#92400e'
    const statusBg = control.status === 'released'
      ? '#ecfdf5'
      : control.status === 'in_review'
      ? '#eff6ff'
      : '#fffbeb'
    const statusBorder = control.status === 'released'
      ? '#a7f3d0'
      : control.status === 'in_review'
      ? '#bfdbfe'
      : '#fde68a'
    const formattedDate = formatDocumentDate(control.docDate)

    // Create an isolated hidden iframe dedicated to clean printing
    let iframe = document.getElementById('document-print-iframe') as HTMLIFrameElement
    if (!iframe) {
      iframe = document.createElement('iframe')
      iframe.id = 'document-print-iframe'
      iframe.style.position = 'fixed'
      iframe.style.top = '0'
      iframe.style.left = '0'
      iframe.style.width = '100%'
      iframe.style.height = '100%'
      iframe.style.border = '0'
      iframe.style.opacity = '0'
      iframe.style.pointerEvents = 'none'
      iframe.style.zIndex = '-9999'
      document.body.appendChild(iframe)
    }

    const printHtml = `
      <!DOCTYPE html>
      <html lang="nl">
        <head>
          <meta charset="utf-8">
          <title>${docTitle}</title>
          <style>
            @page {
              size: A4 portrait;
              margin: 18mm 15mm 18mm 15mm;
            }

            * {
              box-sizing: border-box;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }

            html, body {
              margin: 0;
              padding: 0;
              background: #FFFFFF;
              font-family: Calibri, -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif;
              font-size: 11pt;
              line-height: 1.5;
              color: #1e293b;
            }

            .print-document-container {
              width: 100%;
              max-width: 100%;
              margin: 0 auto;
            }

            .doc-header {
              border-bottom: 2.5px solid #1B3A6B;
              padding-bottom: 12px;
              margin-bottom: 22px;
              display: flex;
              justify-content: space-between;
              align-items: flex-start;
              page-break-inside: avoid !important;
              break-inside: avoid !important;
            }

            .doc-header-org {
              font-size: 8pt;
              font-weight: 800;
              text-transform: uppercase;
              letter-spacing: 0.08em;
              color: #64748b;
              margin-bottom: 4px;
            }

            .doc-header-title {
              font-size: 15pt;
              font-weight: 800;
              color: #1B3A6B;
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif;
              margin: 0;
              line-height: 1.25;
            }

            .doc-header-status {
              text-align: right;
              flex-shrink: 0;
              display: flex;
              flex-direction: column;
              align-items: flex-end;
              gap: 4px;
            }

            .status-badge {
              display: inline-flex;
              align-items: center;
              gap: 6px;
              font-size: 8pt;
              font-weight: 700;
              text-transform: uppercase;
              letter-spacing: 0.04em;
              padding: 3px 9px;
              border-radius: 9999px;
              font-family: Calibri, -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif;
              color: ${statusColor};
              background-color: ${statusBg};
              border: 1px solid ${statusBorder};
            }

            .status-dot {
              width: 6px;
              height: 6px;
              border-radius: 50%;
              background-color: ${statusDotColor};
              display: inline-block;
            }

            .doc-date {
              font-size: 8pt;
              color: #64748b;
              font-family: Calibri, -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif;
            }

            .doc-content {
              width: 100%;
            }

            .doc-keep-together {
              page-break-inside: avoid !important;
              break-inside: avoid !important;
              margin: 0 !important;
              padding: 0 !important;
            }

            /* Word Headings: Never separate from following content or table */
            h1, h2, h3, h4, h5, h6, .doc-heading {
              color: #1B3A6B;
              page-break-after: avoid !important;
              break-after: avoid !important;
              page-break-inside: avoid !important;
              break-inside: avoid !important;
              margin-top: 1.4em;
              margin-bottom: 0.4em;
            }

            h2 {
              font-size: 13pt;
              border-bottom: 1.5px solid #1B3A6B;
              padding-bottom: 4px;
            }

            h3 {
              font-size: 11.5pt;
            }

            h4 {
              font-size: 10.5pt;
            }

            p {
              margin-top: 0;
              margin-bottom: 0.65em;
              line-height: 1.5;
            }

            ul, ol {
              margin-top: 0.2em;
              margin-bottom: 0.65em;
              padding-left: 20px;
            }

            li {
              margin-bottom: 0.25em;
            }

            /* Tables in Word layout */
            .word-table, table {
              width: 100% !important;
              table-layout: fixed !important;
              border-collapse: collapse !important;
              margin: 14px 0 !important;
              font-size: 9.5pt !important;
              page-break-inside: auto;
            }

            thead {
              display: table-header-group !important;
            }

            tr {
              page-break-inside: avoid !important;
              break-inside: avoid !important;
            }

            th {
              background-color: #1B3A6B !important;
              color: #FFFFFF !important;
              border: 1px solid #1B3A6B !important;
              padding: 7px 10px !important;
              text-align: left !important;
              font-weight: 700 !important;
              font-size: 9.5pt !important;
              word-break: break-word !important;
            }

            td {
              border: 1px solid #cbd5e1 !important;
              padding: 6px 9px !important;
              vertical-align: top !important;
              word-break: break-word !important;
              color: #1e293b !important;
            }

            td strong, td b {
              color: #0f172a !important;
            }

            .doc-placeholder {
              background-color: transparent !important;
              border: none !important;
              padding: 0 !important;
            }

            /* Page Break support */
            .page-break, [data-page-break="true"], .doc-page-break, .doc-page-break-indicator {
              page-break-before: always !important;
              break-before: page !important;
              height: 0 !important;
              min-height: 0 !important;
              margin: 0 !important;
              padding: 0 !important;
              border: none !important;
              display: block !important;
            }

            /* Signature sections & blocks */
            .signature-block, .signature-section, .avoid-break, [data-avoid-break="true"] {
              page-break-inside: avoid !important;
              break-inside: avoid !important;
            }

            .doc-footer {
              border-top: 1px solid #cbd5e1;
              padding-top: 8px;
              margin-top: 36px;
              display: flex;
              justify-content: space-between;
              font-size: 8pt;
              color: #94a3b8;
              font-family: monospace;
              page-break-inside: avoid !important;
              break-inside: avoid !important;
            }
          </style>
        </head>
        <body>
          <div class="print-document-container">
            <div class="doc-header">
              <div style="display: flex; align-items: center; gap: 14px;">
                <img src="${portalLogoUrl()}" style="height: 38px; width: auto; object-fit: contain;" alt="VC+" />
                <div>
                  <div class="doc-header-org">VITALITY COMPANION B.V. &bull; QUALITY MANAGEMENT SYSTEM &bull; ISO 13485:2016</div>
                  <h1 class="doc-header-title">${docTitle}</h1>
                </div>
              </div>
              <div class="doc-header-status">
                <div class="status-badge"><span class="status-dot"></span>${statusText}</div>
                <div class="doc-date">${formattedDate}</div>
              </div>
            </div>

            <div class="doc-content">
              ${docContent}
            </div>

            <div class="doc-footer">
              <span>Vitality Companion B.V. &bull; Vertrouwelijk</span>
              <span>MDR 2017/745 Annex II & IX</span>
              <span>Kwaliteitsdocument</span>
            </div>
          </div>
        </body>
      </html>
    `

    const doc = iframe.contentWindow?.document || iframe.contentDocument
    if (doc) {
      doc.open()
      doc.write(printHtml)
      doc.close()

      setTimeout(() => {
        iframe.contentWindow?.focus()
        iframe.contentWindow?.print()
      }, 350)
    }
  }, [control, documentName])

  // Keyboard shortcut Ctrl+P / Cmd+P and Ctrl+Enter listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p') {
        e.preventDefault()
        handlePrintDocument()
      } else if (!readOnly && (e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault()
        handleInsertPageBreak()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [handlePrintDocument, handleInsertPageBreak, readOnly])

  // Filtered placeholders in sidebar
  const filteredPlaceholders = useMemo(() => {
    if (!searchFilter.trim()) return placeholders
    const q = searchFilter.toLowerCase()
    return placeholders.filter(p => p.text.toLowerCase().includes(q) || p.clean.toLowerCase().includes(q))
  }, [placeholders, searchFilter])

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-1 sm:p-3 select-none editor-modal-overlay">
      <div className="w-full max-w-7xl h-[97vh] bg-white border border-slate-200 rounded-2xl sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden animate-in zoom-in-95 duration-200 select-text editor-modal-container">
        
        {/* Top Header Bar */}
        <div className="px-5 py-3 bg-[#0F172A] text-white border-b border-slate-800 flex items-center justify-between gap-4 shrink-0 no-print">
          {/* Document Title & Meta */}
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-10 w-10 rounded-xl bg-blue-500/20 border border-blue-500/30 flex items-center justify-center text-blue-400 shrink-0 shadow-inner">
              <FileText className="h-5 w-5" />
            </div>
            <div className="flex flex-col min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm sm:text-base font-bold text-slate-100 truncate max-w-sm sm:max-w-md md:max-w-xl font-sans" title={documentName}>
                  {formatDocumentTitle(documentName, control.docCode)}
                </h2>
                <span className={cn(
                  "inline-flex items-center gap-1.5 text-[11px] font-bold uppercase px-2.5 py-0.5 rounded-full border shrink-0",
                  control.status === 'released' 
                    ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/30"
                    : control.status === 'in_review'
                    ? "bg-blue-500/20 text-blue-300 border-blue-500/30"
                    : "bg-amber-500/20 text-amber-300 border-amber-500/30"
                )}>
                  <span className={cn(
                    "h-1.5 w-1.5 rounded-full",
                    control.status === 'released' ? "bg-emerald-400" : control.status === 'in_review' ? "bg-blue-400" : "bg-amber-400"
                  )} />
                  {control.status === 'released' ? `VRIJGEGEVEN (v${control.version})` : control.status === 'in_review' ? `IN REVIEW (v${control.version})` : `CONCEPT (v${control.version})`}
                </span>
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-400 font-sans">
                <span>Auteur: <strong className="text-slate-300">{control.lastModifiedBy}</strong></span>
                <span>•</span>
                <span>{readOnly ? 'Leesweergave — plaats opmerkingen in het paneel rechts' : 'MDR 2017/745 & ISO 13485 Word Editor'}</span>
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2 shrink-0">
            {saveMessage && (
              <span className="text-xs font-semibold px-3 py-1 bg-slate-800 border border-slate-700 rounded-lg text-slate-200 animate-in fade-in">
                {saveMessage}
              </span>
            )}

            <Button
              variant="outline"
              size="sm"
              onClick={handleExportPdf}
              disabled={isExportingPdf}
              className="rounded-xl border-slate-700 bg-slate-800 text-slate-200 hover:text-white hover:bg-rose-950/40 hover:border-rose-500/50 font-semibold h-9 cursor-pointer transition-all shadow-xs"
              title="Download dit document direct als officiële A4 PDF"
            >
              {isExportingPdf ? <Loader2 className="h-4 w-4 animate-spin mr-1.5 text-rose-400" /> : <Download className="h-4 w-4 mr-1.5 text-rose-400" />}
              Download PDF
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={handlePrintDocument}
              className="rounded-xl border-slate-700 bg-slate-800 text-slate-200 hover:text-white hover:bg-blue-950/40 hover:border-blue-500/50 font-semibold h-9 cursor-pointer transition-all shadow-xs"
              title="Opslaan als 100% haarscherpe Vector PDF of afdrukken"
            >
              <Printer className="h-4 w-4 mr-1.5 text-blue-400" />
              Vector PDF
            </Button>

            {access && !readOnly && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowComments((v) => !v)}
                className={cn(
                  "rounded-xl border-slate-700 bg-slate-800 text-slate-200 hover:text-white hover:bg-slate-700 font-semibold h-9 cursor-pointer transition-all shadow-xs",
                  showComments && "border-teal-500/60 text-white"
                )}
                title="Opmerkingen van reviewers en auditors bij dit document"
              >
                <MessageSquare className="h-4 w-4 mr-1.5 text-teal-300" />
                Opmerkingen{openCommentCount ? ` (${openCommentCount})` : ''}
              </Button>
            )}

            {readOnly && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-teal-500/15 text-teal-200 border border-teal-500/40 text-xs font-bold font-sans">
                <Eye className="h-3.5 w-3.5" />
                Alleen lezen
              </span>
            )}

            {!readOnly && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleSaveDraft()}
              disabled={isSaving || isSubmitting}
              className="rounded-xl border-slate-700 bg-slate-800 text-slate-200 hover:text-white hover:bg-slate-700 font-semibold h-9 cursor-pointer transition-all shadow-xs"
            >
              {isSaving ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : <Save className="h-4 w-4 mr-1.5 text-blue-400" />}
              {control.status === 'in_review' ? 'Wijzigingen Opslaan' : 'Concept Opslaan'}
            </Button>
            )}

            {!readOnly && control.status === 'draft' && (
              <Button
                variant="default"
                size="sm"
                onClick={handleSubmitForReview}
                disabled={isSaving || isSubmitting}
                className="rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold h-9 shadow-lg shadow-blue-500/20 cursor-pointer transition-all"
              >
                {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : <Send className="h-4 w-4 mr-1.5" />}
                Indienen ter Keuring
              </Button>
            )}

            {!readOnly && control.status === 'in_review' && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-500/20 text-blue-300 border border-blue-500/40 text-xs font-bold font-sans">
                <CheckCircle className="h-3.5 w-3.5 text-blue-400" />
                In Keuring
              </span>
            )}

            <Button
              variant="ghost"
              size="icon"
              onClick={onClose}
              className="h-9 w-9 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              title="Sluiten"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* Word Ribbon Toolbar */}
        {!readOnly && (
        <div className="px-5 py-2 bg-slate-100 border-b border-slate-200 flex items-center justify-between gap-3 text-xs text-slate-700 shrink-0 flex-wrap select-none no-print">
          
          {/* Formatting Tools */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {/* Undo / Redo */}
            <div className="flex items-center bg-white border border-slate-300 rounded-lg shadow-2xs overflow-hidden">
              <button
                type="button"
                onClick={() => execFormat('undo')}
                className="p-1.5 hover:bg-slate-100 text-slate-700 transition-colors cursor-pointer"
                title="Ongedaan maken (Ctrl+Z)"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => execFormat('redo')}
                className="p-1.5 hover:bg-slate-100 text-slate-700 border-l border-slate-200 transition-colors cursor-pointer"
                title="Opnieuw uitvoeren (Ctrl+Y)"
              >
                <RotateCw className="h-3.5 w-3.5" />
              </button>
            </div>

            <span className="text-slate-300">|</span>

            {/* Font formatting */}
            <div className="flex items-center bg-white border border-slate-300 rounded-lg shadow-2xs overflow-hidden">
              <button
                type="button"
                onClick={() => execFormat('bold')}
                className="p-1.5 hover:bg-slate-100 text-slate-800 font-bold transition-colors cursor-pointer"
                title="Vetgedrukt (Ctrl+B)"
              >
                <Bold className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => execFormat('italic')}
                className="p-1.5 hover:bg-slate-100 text-slate-800 italic border-l border-slate-200 transition-colors cursor-pointer"
                title="Cursief (Ctrl+I)"
              >
                <Italic className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => execFormat('underline')}
                className="p-1.5 hover:bg-slate-100 text-slate-800 underline border-l border-slate-200 transition-colors cursor-pointer"
                title="Onderstreept (Ctrl+U)"
              >
                <Underline className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Lettergrootte formatting (Geselecteerde tekst of alinea) */}
            <div className="flex items-center bg-white border border-slate-300 rounded-lg shadow-2xs overflow-hidden">
              <button
                type="button"
                onClick={() => handleAdjustFontSize(-1)}
                className="px-2 py-1 hover:bg-slate-100 text-slate-700 font-bold text-[11px] transition-colors cursor-pointer flex items-center gap-0.5"
                title="Lettergrootte verkleinen (selectie of alinea)"
              >
                <span>A</span>
                <span className="text-[8px] text-slate-500">▼</span>
              </button>
              <button
                type="button"
                onClick={() => handleAdjustFontSize(1)}
                className="px-2 py-1 hover:bg-slate-100 text-slate-700 font-bold text-[11px] border-l border-slate-200 transition-colors cursor-pointer flex items-center gap-0.5"
                title="Lettergrootte vergroten (selectie of alinea)"
              >
                <span>A</span>
                <span className="text-[8px] text-slate-500">▲</span>
              </button>
            </div>

            <span className="text-slate-300">|</span>

            {/* Colors */}
            <div className="flex items-center gap-1 bg-white border border-slate-300 rounded-lg px-2 py-1 shadow-2xs">
              <span className="text-[11px] font-semibold text-slate-500 mr-1 flex items-center gap-1">
                <Palette className="h-3 w-3" /> Kleur:
              </span>
              <button
                type="button"
                onClick={() => handleApplyColor('#1e293b')}
                className="h-4 w-4 rounded-full bg-[#1e293b] border border-slate-400 hover:scale-110 transition-transform cursor-pointer"
                title="Standaard Zwart/Donkergrijs"
              />
              <button
                type="button"
                onClick={() => handleApplyColor('#1B3A6B')}
                className="h-4 w-4 rounded-full bg-[#1B3A6B] border border-blue-900 hover:scale-110 transition-transform cursor-pointer"
                title="Word MDR Navy Blauw (#1B3A6B)"
              />
              <button
                type="button"
                onClick={() => handleApplyColor('#CC0000')}
                className="h-4 w-4 rounded-full bg-[#CC0000] border border-red-800 hover:scale-110 transition-transform cursor-pointer"
                title="Concept / Placeholder Rood (#CC0000)"
              />
              <button
                type="button"
                onClick={() => handleApplyColor('#059669')}
                className="h-4 w-4 rounded-full bg-[#059669] border border-emerald-800 hover:scale-110 transition-transform cursor-pointer"
                title="Goedgekeurd Groen (#059669)"
              />
            </div>

            <span className="text-slate-300">|</span>

            {/* Headings */}
            <div className="flex items-center bg-white border border-slate-300 rounded-lg shadow-2xs overflow-hidden">
              <button
                type="button"
                onClick={() => handleApplyHeading('h2')}
                className="px-2 py-1 hover:bg-slate-100 text-slate-800 font-bold text-[11px] transition-colors cursor-pointer"
                title="Kop 1 (Blauwe Hoofdtitel)"
              >
                Kop 1
              </button>
              <button
                type="button"
                onClick={() => handleApplyHeading('h3')}
                className="px-2 py-1 hover:bg-slate-100 text-slate-800 font-semibold text-[11px] border-l border-slate-200 transition-colors cursor-pointer"
                title="Kop 2 (Subtitel)"
              >
                Kop 2
              </button>
              <button
                type="button"
                onClick={() => handleApplyHeading('p')}
                className="px-2 py-1 hover:bg-slate-100 text-slate-700 text-[11px] border-l border-slate-200 transition-colors cursor-pointer"
                title="Normale Paragraaf"
              >
                Normaal
              </button>
            </div>

            <span className="text-slate-300">|</span>

            {/* Lists */}
            <div className="flex items-center bg-white border border-slate-300 rounded-lg shadow-2xs overflow-hidden">
              <button
                type="button"
                onClick={() => execFormat('insertUnorderedList')}
                className="p-1.5 hover:bg-slate-100 text-slate-700 transition-colors cursor-pointer"
                title="Opsommingstekens"
              >
                <List className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => execFormat('insertOrderedList')}
                className="p-1.5 hover:bg-slate-100 text-slate-700 border-l border-slate-200 transition-colors cursor-pointer"
                title="Genummerde lijst"
              >
                <ListOrdered className="h-3.5 w-3.5" />
              </button>
            </div>

            <span className="text-slate-300">|</span>

            {/* Page Break */}
            <button
              type="button"
              onClick={handleInsertPageBreak}
              className="flex items-center gap-1.5 px-2.5 py-1 bg-white hover:bg-blue-50 text-blue-700 hover:text-blue-900 border border-slate-300 hover:border-blue-300 rounded-lg text-[11px] font-bold transition-all shadow-2xs cursor-pointer"
              title="Voeg een pagina-einde in (Ctrl+Enter) — laat de tekst hierna op een nieuwe A4 pagina beginnen"
            >
              <Scissors className="h-3.5 w-3.5 text-blue-600" />
              <span>Pagina-einde</span>
            </button>

            <span className="text-slate-300">|</span>

            {/* Table Management Tools */}
            <div className="flex items-center gap-1 bg-white border border-slate-300 rounded-lg p-0.5 shadow-2xs">
              <span className="text-[11px] font-bold text-slate-500 px-1.5 flex items-center gap-1">
                Tabel:
              </span>
              <button
                type="button"
                onClick={handleAddTableRow}
                className="flex items-center gap-1 px-2 py-0.5 hover:bg-emerald-50 text-emerald-700 hover:text-emerald-900 rounded text-[11px] font-bold transition-colors cursor-pointer"
                title="Rij toevoegen onder de huidige rij"
              >
                <Plus className="h-3.5 w-3.5 text-emerald-600" />
                <span>+ Rij</span>
              </button>
              <button
                type="button"
                onClick={handleDeleteActiveTableRow}
                className="flex items-center gap-1 px-2 py-0.5 hover:bg-rose-50 text-rose-700 hover:text-rose-900 rounded text-[11px] font-bold transition-colors cursor-pointer border-l border-slate-200"
                title="Huidige rij verwijderen waar je cursor in staat"
              >
                <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                <span>Rij wissen</span>
              </button>
              <button
                type="button"
                onClick={handleCleanEmptyTableRows}
                className="flex items-center gap-1 px-2 py-0.5 hover:bg-amber-50 text-amber-700 hover:text-amber-900 rounded text-[11px] font-bold transition-colors cursor-pointer border-l border-slate-200"
                title="Alle lege rijen in alle tabellen automatisch opschonen"
              >
                <Eraser className="h-3.5 w-3.5 text-amber-600" />
                <span>Lege rijen wissen</span>
              </button>
            </div>
          </div>

          {/* Right Controls: Zoom & Placeholder Counter */}
          <div className="flex items-center gap-3">
            {/* Document Weergave Zoom Engine (Scales everything cleanly without breaking layout) */}
            <div className="flex items-center gap-1 border border-slate-300 rounded-lg p-0.5 bg-white shadow-2xs">
              <button
                type="button"
                onClick={() => setZoomPercent(prev => Math.max(70, prev - 15))}
                className="p-1 rounded text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
                title="Uitzoomen (Kleiner weergeven)"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setZoomPercent(100)}
                className="px-2 py-0.5 rounded text-[11px] font-bold text-slate-700 hover:bg-slate-100 min-w-[46px] text-center transition-colors cursor-pointer"
                title="Herstel naar 100% (Standaard weergave)"
              >
                {zoomPercent}%
              </button>
              <button
                type="button"
                onClick={() => setZoomPercent(prev => Math.min(180, prev + 15))}
                className="p-1 rounded text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
                title="Inzoomen (Groter weergeven)"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Direct PDF Download */}
            <button
              type="button"
              onClick={handleExportPdf}
              disabled={isExportingPdf}
              className="flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-300 bg-white text-slate-700 hover:text-rose-700 hover:border-rose-300 hover:bg-rose-50 cursor-pointer shadow-2xs transition-colors text-[11px] font-bold"
              title="Download direct als PDF"
            >
              {isExportingPdf ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-rose-600" />
              ) : (
                <Download className="h-3.5 w-3.5 text-rose-600" />
              )}
              <span>PDF</span>
            </button>

            {/* Print */}
            <button
              type="button"
              onClick={handlePrintDocument}
              className="p-1.5 rounded-lg border border-slate-300 bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50 cursor-pointer shadow-2xs transition-colors"
              title="Afdrukken of afdrukdialoog (Ctrl+P)"
            >
              <Printer className="h-3.5 w-3.5" />
            </button>

            {/* Status indicator */}
            {placeholders.length > 0 ? (
              <span className="inline-flex items-center gap-1.5 text-amber-900 font-bold bg-amber-100/90 px-2.5 py-1 rounded-lg border border-amber-300 text-xs shadow-2xs">
                <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                {placeholders.length} openstaand
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-emerald-900 font-bold bg-emerald-100/90 px-2.5 py-1 rounded-lg border border-emerald-300 text-xs shadow-2xs">
                <CheckCircle className="h-3.5 w-3.5 text-emerald-600" />
                Compleet
              </span>
            )}
          </div>
        </div>
        )}

        {/* Main Body: Centered Word Canvas + Placeholder Sidebar */}
        <div className="flex-1 flex overflow-hidden bg-slate-200/80 editor-main-body">
          <style>{`
            .word-table {
              width: 100% !important;
              table-layout: fixed !important;
              border-collapse: collapse !important;
              margin: 14px 0 !important;
            }
            .word-table th, .word-table td {
              word-break: break-word !important;
              overflow-wrap: break-word !important;
            }
            .editor-a4-sheet p {
              margin-top: 0;
              margin-bottom: 0.55rem;
              line-height: 1.5;
            }

            @media print {
              @page {
                size: A4 portrait;
                margin: 15mm 15mm 15mm 15mm;
              }

              html, body {
                background: #FFFFFF !important;
                margin: 0 !important;
                padding: 0 !important;
                height: auto !important;
                overflow: visible !important;
              }

              /* Hide all navigation, toolbars, sidebar and portals */
              .no-print,
              .no-print * {
                display: none !important;
                visibility: hidden !important;
                height: 0 !important;
                width: 0 !important;
                margin: 0 !important;
                padding: 0 !important;
                opacity: 0 !important;
              }

              /* Remove modal backdrop and fixed positioning */
              .editor-modal-overlay {
                position: static !important;
                background: transparent !important;
                backdrop-filter: none !important;
                padding: 0 !important;
                margin: 0 !important;
                width: 100% !important;
                height: auto !important;
                overflow: visible !important;
                display: block !important;
                inset: auto !important;
                z-index: auto !important;
              }

              .editor-modal-container {
                position: static !important;
                border: none !important;
                box-shadow: none !important;
                border-radius: 0 !important;
                width: 100% !important;
                max-width: 100% !important;
                height: auto !important;
                overflow: visible !important;
                display: block !important;
                background: #FFFFFF !important;
                animation: none !important;
              }

              .editor-main-body {
                background: #FFFFFF !important;
                overflow: visible !important;
                display: block !important;
                width: 100% !important;
                height: auto !important;
              }

              .editor-canvas-scroll {
                padding: 0 !important;
                margin: 0 !important;
                overflow: visible !important;
                display: block !important;
                width: 100% !important;
                height: auto !important;
                background: #FFFFFF !important;
              }

              /* The A4 paper sheet itself */
              .editor-a4-sheet {
                width: 100% !important;
                max-width: 100% !important;
                min-height: auto !important;
                height: auto !important;
                border: none !important;
                box-shadow: none !important;
                border-radius: 0 !important;
                margin: 0 !important;
                padding: 0 !important;
                background: #FFFFFF !important;
                display: block !important;
                font-size: 11pt !important;
                line-height: 1.5 !important;
                color: #1e293b !important;
                zoom: 100% !important;
              }

              /* Preserve background colors on headers and badges */
              * {
                -webkit-print-color-adjust: exact !important;
                print-color-adjust: exact !important;
              }

              .word-table {
                width: 100% !important;
                table-layout: fixed !important;
                border-collapse: collapse !important;
                margin: 14px 0 !important;
                page-break-inside: auto !important;
                font-size: 9.5pt !important;
              }

              .word-table tr {
                page-break-inside: avoid !important;
                page-break-after: auto !important;
              }

              .word-table th {
                background-color: #1B3A6B !important;
                color: #FFFFFF !important;
                padding: 7px 10px !important;
                border: 1px solid #1B3A6B !important;
                font-size: 9.5pt !important;
                word-break: break-word !important;
              }

              .word-table td {
                padding: 6px 9px !important;
                border: 1px solid #cbd5e1 !important;
                font-size: 9pt !important;
                word-break: break-word !important;
                vertical-align: top !important;
              }

              h1, h2, h3, h4 {
                page-break-after: avoid !important;
                break-after: avoid !important;
              }

              .doc-header-block {
                border-bottom: 2px solid #1B3A6B !important;
                padding-bottom: 12px !important;
                margin-bottom: 16px !important;
              }

              .doc-footer-block {
                border-top: 1px solid #cbd5e1 !important;
                padding-top: 10px !important;
                margin-top: 24px !important;
              }
            }
          `}</style>
          {/* Scrollable Word Canvas Workspace */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 md:p-8 flex justify-center items-start custom-scrollbar editor-canvas-scroll">
            
            {/* Centered A4 Paper Sheet (Exact Word Layout with Real Zoom Engine) */}
            <div 
              className="w-full max-w-[850px] bg-white shadow-2xl rounded-md border border-slate-300 min-h-[1150px] h-auto p-8 sm:p-14 md:p-16 my-4 font-sans flex flex-col justify-start shrink-0 editor-a4-sheet origin-top"
              style={{
                zoom: `${zoomPercent}%`
              }}
            >
              {/* Top Document Header */}
              <div className="border-b-2 border-[#1B3A6B] pb-4 mb-6 select-none shrink-0 doc-header-block">
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-1.5 min-w-0">
                    <span className="text-[10px] font-extrabold uppercase tracking-widest text-slate-500">
                      VITALITY COMPANION B.V. &bull; QUALITY MANAGEMENT SYSTEM &bull; ISO 13485:2016
                    </span>
                    <h1 className="text-lg sm:text-xl font-bold text-[#1B3A6B] font-sans leading-snug break-words">
                      {formatDocumentTitle(documentName, control.docCode)}
                    </h1>
                  </div>
                  <div className="flex flex-col items-end shrink-0 gap-1">
                    <span className={cn(
                      "inline-flex items-center gap-1.5 text-xs font-bold uppercase px-3 py-1 rounded-full border shadow-2xs tracking-wide",
                      control.status === 'released'
                        ? "bg-emerald-50 text-emerald-700 border-emerald-300"
                        : control.status === 'in_review'
                        ? "bg-blue-50 text-blue-700 border-blue-300"
                        : "bg-amber-50 text-amber-800 border-amber-300"
                    )}>
                      <span className={cn(
                        "h-2 w-2 rounded-full shrink-0",
                        control.status === 'released' ? "bg-emerald-500" : control.status === 'in_review' ? "bg-blue-500" : "bg-amber-500"
                      )} />
                      {control.status === 'released' ? `VRIJGEGEVEN (v${control.version})` : control.status === 'in_review' ? `IN REVIEW (v${control.version})` : `CONCEPT (v${control.version})`}
                    </span>
                    <span className="text-[11px] font-medium text-slate-400 font-sans">
                      {formatDocumentDate(control.docDate)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Editable Word Document Canvas */}
              <div
                ref={editorRef}
                contentEditable={!readOnly}
                suppressContentEditableWarning={true}
                onInput={() => scanPlaceholders()}
                onBlur={() => scanPlaceholders()}
                onKeyDown={(e) => {
                  if (e.key === 'Backspace') {
                    const sel = window.getSelection()
                    if (sel && sel.rangeCount > 0 && sel.isCollapsed) {
                      let node: Node | null = sel.anchorNode
                      let cell: HTMLTableCellElement | null = null
                      while (node && node !== editorRef.current) {
                        if (node.nodeName === 'TD') {
                          cell = node as HTMLTableCellElement
                          break
                        }
                        node = node.parentNode
                      }
                      if (cell) {
                        const row = cell.closest('tr')
                        const table = cell.closest('table')
                        if (row && table && !row.querySelector('th')) {
                          const allCells = Array.from(row.querySelectorAll('td'))
                          const allEmpty = allCells.every(td => (td.textContent || '').replace(/\u00a0/g, ' ').trim() === '')
                          if (allEmpty && table.rows.length > 1) {
                            e.preventDefault()
                            const prevRow = row.previousElementSibling as HTMLTableRowElement | null
                            row.remove()
                            if (prevRow && prevRow.firstElementChild) {
                              const range = document.createRange()
                              range.setStart(prevRow.firstElementChild, 0)
                              range.collapse(true)
                              sel.removeAllRanges()
                              sel.addRange(range)
                            }
                            setSaveMessage('🗑️ Lege tabelrij verwijderd')
                            setTimeout(() => setSaveMessage(null), 2000)
                            scanPlaceholders()
                          }
                        }
                      }
                    }
                  }
                }}
                className="w-full outline-none focus:outline-none focus:ring-0 leading-relaxed text-slate-900 select-text font-sans min-h-[700px] h-auto my-2 print:min-h-0 print:my-0 text-[14px]"
                style={{
                  fontFamily: 'Calibri, "Segoe UI", Arial, sans-serif'
                }}
              />

              {/* Official MDR Word Footer */}
              <div className="border-t border-slate-200 pt-4 mt-auto flex items-center justify-between text-[11px] text-slate-400 font-mono select-none shrink-0 doc-footer-block">
                <span>Vitality Companion B.V. &bull; Vertrouwelijk</span>
                <span>MDR 2017/745 Annex II & IX</span>
                <span>Pagina 1 van 1</span>
              </div>
            </div>
          </div>

          {showComments && access ? (
            <div className="w-96 border-l border-slate-300 bg-white flex flex-col shrink-0 overflow-hidden shadow-xl no-print">
              <CommentsPanel
                documentId={documentId}
                documentName={documentName}
                documentVersion={control.version}
                access={access}
                onClose={readOnly ? undefined : () => setShowComments(false)}
                onCountChange={setOpenCommentCount}
              />
            </div>
          ) : (
          /* Right Sidebar: Missing Fields Assistant */
          <div className="w-84 border-l border-slate-300 bg-white flex flex-col shrink-0 overflow-hidden shadow-xl no-print">
            <div className="p-4 border-b bg-slate-50/90 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-amber-500" />
                <h3 className="font-bold text-xs uppercase tracking-wider text-slate-800">
                  Ontbrekende Velden ({placeholders.length})
                </h3>
              </div>
            </div>

            {/* Search filter if many placeholders */}
            {placeholders.length > 5 && (
              <div className="p-2 border-b bg-white">
                <div className="relative">
                  <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                  <Input
                    value={searchFilter}
                    onChange={(e) => setSearchFilter(e.target.value)}
                    placeholder="Zoek veld..."
                    className="h-8 pl-8 text-xs bg-slate-50 border-slate-200 rounded-lg"
                  />
                </div>
              </div>
            )}

            {/* Placeholder items list */}
            <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5 custom-scrollbar">
              {filteredPlaceholders.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center p-6 text-slate-400 space-y-3">
                  <div className="h-14 w-14 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600 shadow-inner">
                    <CheckCircle className="h-7 w-7" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-slate-800">Document is Compleet!</p>
                    <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                      Er zijn geen openstaande rode teksten of placeholders meer. Het document kan worden ingediend ter beoordeling.
                    </p>
                  </div>
                  {control.status !== 'released' && (
                    <Button
                      size="sm"
                      onClick={handleSubmitForReview}
                      disabled={isSubmitting}
                      className="rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-md mt-2 cursor-pointer"
                    >
                      <Send className="h-3.5 w-3.5 mr-1.5" />
                      Nu Indienen ter Keuring
                    </Button>
                  )}
                </div>
              ) : (
                <>
                  <p className="text-[11px] text-slate-500 leading-tight px-1 font-medium">
                    Klik op een veld om ernaartoe te springen of direct in te vullen:
                  </p>

                  <div className="space-y-2">
                    {filteredPlaceholders.map(({ text, clean, count }) => (
                      <div
                        key={text}
                        onClick={() => jumpToPlaceholder(text)}
                        className={cn(
                          "p-3 rounded-xl border text-xs cursor-pointer transition-all space-y-2",
                          selectedPlaceholder === text 
                            ? "bg-amber-50/90 border-amber-400 ring-2 ring-amber-400/40 shadow-xs" 
                            : "bg-slate-50/80 border-slate-200 hover:bg-amber-50/40 hover:border-amber-300"
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-semibold text-red-700 text-xs break-all leading-snug" title={text}>
                            {clean || text}
                          </span>
                          <span className="text-[10px] font-bold text-slate-500 bg-white px-1.5 py-0.5 rounded border border-slate-200 shrink-0">
                            {count}x
                          </span>
                        </div>

                        {selectedPlaceholder === text && (
                          <div className="pt-2 border-t border-amber-200 space-y-2 animate-in fade-in" onClick={(e) => e.stopPropagation()}>
                            <div className="space-y-1">
                              <label className="text-[10px] font-bold uppercase text-amber-900 tracking-wider">
                                Vul vervangende tekst in:
                              </label>
                              <Input
                                value={quickReplaceText}
                                onChange={(e) => setQuickReplaceText(e.target.value)}
                                placeholder="Typ bijv. Léon Bouman of datum..."
                                className="h-8 text-xs bg-white border-amber-300 focus-visible:ring-amber-500"
                                autoFocus
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault()
                                    handleReplacePlaceholder(text, quickReplaceText)
                                  }
                                }}
                              />
                            </div>
                            <div className="flex justify-end gap-1.5">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setSelectedPlaceholder(null)}
                                className="h-7 px-2.5 text-[11px] rounded-lg border-slate-300"
                              >
                                Annuleren
                              </Button>
                              <Button
                                size="sm"
                                variant="default"
                                onClick={() => handleReplacePlaceholder(text, quickReplaceText)}
                                disabled={!quickReplaceText.trim()}
                                className="h-7 px-2.5 text-[11px] rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold"
                              >
                                <Check className="h-3 w-3 mr-1" />
                                Vervangen
                              </Button>
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>

            {/* Bottom ISO / MDR Traceability Note */}
            <div className="p-3.5 border-t bg-slate-50 space-y-1.5 text-[11px] text-slate-600 select-none">
              <div className="flex items-center gap-1.5 font-bold text-slate-800">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                MDR Traceerbaarheid & Audit
              </div>
              <p className="text-[10px] leading-relaxed text-slate-500">
                Wijzigingen worden beveiligd opgeslagen met automatische backup-versies en audit trail conform ISO 13485:2016 par. 4.2.4.
              </p>
            </div>
          </div>
          )}
        </div>
      </div>
    </div>
  )
}

