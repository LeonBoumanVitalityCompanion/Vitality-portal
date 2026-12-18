'use client'

export interface DocumentPdfOptions {
  title: string
  code?: string
  version?: string
  status?: string
  date?: string
  author?: string
  reviewer?: string
  approver?: string
  signature?: {
    signerName: string
    signerRole: string
    signedAt: string
    signatureHash: string
  }
  content: string
  folderName?: string
}

function cleanHtmlEntities(str: string): string {
  if (!str) return ''
  return str
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
}

export function buildDocumentPdfHtml(options: DocumentPdfOptions): string {
  const {
    title,
    code = '',
    version = '0.1',
    status = 'draft',
    date = '28-09-2026',
    author = 'Léon Bouman',
    reviewer = 'Léon Bouman (QA Manager ad interim)',
    approver = 'Konrad Sack',
    signature,
    content,
    folderName = '01_QMS_ISO13485'
  } = options

  const statusLabel = status === 'released' 
    ? 'VRIJGEGEVEN' 
    : status === 'in_review' 
    ? 'IN REVIEW' 
    : 'CONCEPT'

  const statusBg = status === 'released' ? '#ecfdf5' : status === 'in_review' ? '#eff6ff' : '#fffbeb'
  const statusColor = status === 'released' ? '#065f46' : status === 'in_review' ? '#1e40af' : '#92400e'
  const statusBorder = status === 'released' ? '#a7f3d0' : status === 'in_review' ? '#bfdbfe' : '#fde68a'

  // Pre-process content: handle page breaks & keep-together
  let processedContent = content || ''
  if (typeof window !== 'undefined') {
    try {
      const parser = new DOMParser()
      const doc = parser.parseFromString(`<div>${processedContent}</div>`, 'text/html')
      const container = (doc.body.firstElementChild as HTMLElement) || doc.body

      // Replace custom page breaks with CSS breaks
      const breaks = container.querySelectorAll('[data-page-break="true"], .doc-page-break, .doc-page-break-indicator')
      breaks.forEach(b => {
        const div = doc.createElement('div')
        div.setAttribute('style', 'page-break-before: always !important; break-before: page !important; height: 0; margin: 0; padding: 0; border: none;')
        b.replaceWith(div)
      })

      // Ensure tables have keep-together or proper breaks
      const tables = container.querySelectorAll('table')
      tables.forEach(tbl => {
        const rowCount = tbl.querySelectorAll('tr').length
        const curStyle = tbl.getAttribute('style') || ''
        if (rowCount <= 12) {
          tbl.setAttribute('style', `${curStyle}; page-break-inside: avoid !important; break-inside: avoid !important;`)
        }
      })

      processedContent = container.innerHTML
    } catch (e) {
      console.warn('PDF pre-process warning:', e)
    }
  }

  // Signature box HTML if released
  let signatureBoxHtml = ''
  if (signature) {
    signatureBoxHtml = `
      <div style="margin: 25px 0; padding: 14px 18px; background: #f0fdf4; border: 1.5px solid #86efac; border-radius: 8px; font-family: inherit;">
        <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px;">
          <strong style="color: #166534; font-size: 13px;">✔ Officieel Digitaal Ondertekend & Vrijgegeven</strong>
          <span style="font-family: monospace; font-size: 11px; color: #15803d; font-weight: bold;">${signature.signatureHash}</span>
        </div>
        <div style="font-size: 12px; color: #1e293b; line-height: 1.6;">
          <strong>Ondertekend door:</strong> ${signature.signerName} (${signature.signerRole})<br/>
          <strong>Datum & Tijd:</strong> ${new Date(signature.signedAt).toLocaleString('nl-NL')}<br/>
          <strong>Regelgevingskader:</strong> MDR 2017/745 Annex II & IX / ISO 13485:2016
        </div>
      </div>
    `
  }

  return `
    <div class="vitality-pdf-wrapper" style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1e293b; line-height: 1.6; font-size: 13px; max-width: 100%; background: #ffffff; padding: 0;">
      <style>
        .vitality-pdf-wrapper table {
          width: 100% !important;
          border-collapse: collapse !important;
          margin: 16px 0 !important;
          font-size: 12.5px !important;
        }
        .vitality-pdf-wrapper table th {
          background-color: #1B3A6B !important;
          color: #ffffff !important;
          font-weight: 700 !important;
          padding: 8px 10px !important;
          border: 1px solid #0f2b54 !important;
          text-align: left !important;
        }
        .vitality-pdf-wrapper table td {
          border: 1px solid #cbd5e1 !important;
          padding: 7px 10px !important;
          vertical-align: top !important;
        }
        .vitality-pdf-wrapper h1 {
          color: #1B3A6B;
          font-size: 20px;
          font-weight: 700;
          margin: 18px 0 10px 0;
          border-bottom: 2px solid #1B3A6B;
          padding-bottom: 6px;
        }
        .vitality-pdf-wrapper h2 {
          color: #1B3A6B;
          font-size: 16px;
          font-weight: 700;
          margin: 18px 0 8px 0;
          border-bottom: 1.5px solid #e2e8f0;
          padding-bottom: 4px;
        }
        .vitality-pdf-wrapper h3 {
          color: #0f172a;
          font-size: 14px;
          font-weight: 600;
          margin: 14px 0 6px 0;
        }
        .vitality-pdf-wrapper p {
          margin: 0 0 10px 0;
        }
        .vitality-pdf-wrapper ul, .vitality-pdf-wrapper ol {
          margin: 6px 0 12px 20px;
          padding: 0;
        }
        .vitality-pdf-wrapper li {
          margin-bottom: 4px;
        }
      </style>

      <!-- Document Header Block -->
      <div style="border-bottom: 2px solid #1B3A6B; padding-bottom: 12px; margin-bottom: 18px;">
        <div style="display: flex; justify-content: space-between; align-items: flex-start;">
          <div style="display: flex; align-items: center; gap: 12px;">
            <img src="https://iwqpalvbnhrbdilrieis.supabase.co/storage/v1/object/public/documents/1778929568261-0yvsb4.png" style="height: 36px; width: auto; object-fit: contain;" alt="Vitality Companion" crossorigin="anonymous" />
            <div>
              <div style="color: #1B3A6B; font-size: 16px; font-weight: 800; letter-spacing: -0.01em;">VITALITY COMPANION B.V.</div>
              <div style="color: #64748b; font-size: 11.5px; font-weight: 600; margin-top: 2px;">Map: ${folderName}</div>
            </div>
          </div>
          <div style="text-align: right;">
            <div style="display: inline-block; padding: 4px 10px; border-radius: 6px; font-size: 11px; font-weight: 800; background: ${statusBg}; color: ${statusColor}; border: 1px solid ${statusBorder};">
              ${statusLabel} (v${version})
            </div>
            <div style="color: #64748b; font-size: 11px; margin-top: 4px;">Datum: <strong>${date}</strong></div>
          </div>
        </div>

        <div style="margin-top: 10px; font-size: 15px; font-weight: 700; color: #0f172a;">
          ${code ? `<span style="color: #0d9488; margin-right: 8px;">${code}</span>` : ''}
          ${title}
        </div>
      </div>

      ${signatureBoxHtml}

      <!-- Main Body HTML Content -->
      <div class="vitality-pdf-body">
        ${processedContent}
      </div>
    </div>
  `
}

/**
 * Direct PDF File Download using client-side html2pdf.js
 * Falls back to high-fidelity native print-to-PDF if needed.
 */
export async function downloadDocumentAsPdf(options: DocumentPdfOptions): Promise<void> {
  const cleanTitle = (options.code || options.title)
    .replace(/[\\/:*?"<>|]/g, '_')
    .replace(/\.docx?$/i, '')
  const fileName = `${cleanTitle}_v${options.version || '0.1'}.pdf`

  try {
    // Dynamic import to avoid any SSR issues
    const html2pdfModule = await import('html2pdf.js')
    const html2pdf = (html2pdfModule as any).default || html2pdfModule

    const renderedHtml = buildDocumentPdfHtml(options)
    const element = document.createElement('div')
    element.innerHTML = renderedHtml
    element.style.width = '100%'
    element.style.background = '#ffffff'

    const opt = {
      margin: [10, 10, 10, 10], // top, left, bottom, right in mm
      filename: fileName,
      image: { type: 'png' }, // Lossless PNG to eliminate all JPEG compression artifacts
      html2canvas: { 
        scale: 3.5, // 350+ DPI crystal clear retina quality
        useCORS: true, 
        logging: false,
        scrollY: 0,
        scrollX: 0
      },
      jsPDF: { 
        unit: 'mm', 
        format: 'a4', 
        orientation: 'portrait' 
      },
      pagebreak: { 
        mode: ['css', 'legacy'] 
      }
    }

    await html2pdf().set(opt).from(element).save()
  } catch (err) {
    console.warn('html2pdf direct save fallback to vector print engine:', err)
    // Fallback: high-fidelity native browser print dialog preconfigured for PDF
    printDocumentAsPdf(options)
  }
}

/**
 * High-Fidelity Vector PDF Print Engine (Native Browser Vector Quality)
 * Perfect for 100% crisp vector typography, searchable text, and crystal-clear tables.
 */
export function printDocumentAsPdf(options: DocumentPdfOptions): void {
  const cleanTitle = (options.code || options.title)
    .replace(/[\\/:*?"<>|]/g, '_')
    .replace(/\.docx?$/i, '')
  const pageTitle = `${cleanTitle}_v${options.version || '0.1'}`

  let iframe = document.getElementById('vitality-pdf-print-iframe') as HTMLIFrameElement
  if (!iframe) {
    iframe = document.createElement('iframe')
    iframe.id = 'vitality-pdf-print-iframe'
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

  const innerHtml = buildDocumentPdfHtml(options)
  const fullHtml = `
    <!DOCTYPE html>
    <html lang="nl">
      <head>
        <meta charset="utf-8">
        <title>${pageTitle}</title>
        <style>
          @page {
            size: A4 portrait;
            margin: 16mm 14mm 16mm 14mm;
          }
          * {
            box-sizing: border-box;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          html, body {
            margin: 0;
            padding: 0;
            background: #ffffff;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
            color: #1e293b;
          }
        </style>
      </head>
      <body>
        ${innerHtml}
      </body>
    </html>
  `

  const doc = iframe.contentWindow?.document
  if (doc) {
    doc.open()
    doc.write(fullHtml)
    doc.close()

    setTimeout(() => {
      iframe.contentWindow?.focus()
      iframe.contentWindow?.print()
    }, 450)
  }
}
