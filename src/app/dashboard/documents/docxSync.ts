import JSZip from 'jszip'
import { cleanHtmlEntities } from '@/lib/utils'

function escapeXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function parseInlineRuns(htmlText: string): string {
  const runsXml: string[] = []
  const tokens = htmlText.split(/(<[^>]+>)/)

  let isBold = false
  let isItalic = false
  let isUnderline = false
  let color: string | null = null

  for (const token of tokens) {
    if (!token) continue

    if (token.startsWith('<')) {
      const tLower = token.toLowerCase()
      if (tLower === '<strong>' || tLower === '<b>') {
        isBold = true
      } else if (tLower === '</strong>' || tLower === '</b>') {
        isBold = false
      } else if (tLower === '<em>' || tLower === '<i>') {
        isItalic = true
      } else if (tLower === '</em>' || tLower === '</i>') {
        isItalic = false
      } else if (tLower === '<u>') {
        isUnderline = true
      } else if (tLower === '</u>') {
        isUnderline = false
      } else if (tLower.startsWith('<span')) {
        const m = token.match(/color:\s*#?([0-9a-fA-F]{6})/i)
        if (m) color = m[1].toUpperCase()
        if (tLower.includes('font-weight: 700') || tLower.includes('font-weight:700') || tLower.includes('font-weight: bold')) {
          isBold = true
        }
      } else if (tLower === '</span>') {
        color = null
      } else if (tLower === '<br>' || tLower === '<br/>' || tLower === '<br />') {
        runsXml.push('<w:r><w:br/></w:r>')
      }
    } else {
      const txt = cleanHtmlEntities(token)
      if (txt) {
        const rPr: string[] = []
        if (isBold) rPr.push('<w:b/>')
        if (isItalic) rPr.push('<w:i/>')
        if (isUnderline) rPr.push('<w:u w:val="single"/>')
        if (color) rPr.push(`<w:color w:val="${color}"/>`)

        const rPrStr = rPr.length > 0 ? `<w:rPr>${rPr.join('')}</w:rPr>` : ''
        runsXml.push(`<w:r>${rPrStr}<w:t xml:space="preserve">${escapeXml(txt)}</w:t></w:r>`)
      }
    }
  }

  return runsXml.join('')
}

function parseTableHtml(tblHtml: string): string {
  const rows = tblHtml.match(/<tr\b[\s\S]*?<\/tr>/gi) || []
  const tblXml: string[] = [
    '<w:tbl><w:tblPr><w:tblW w:w="9500" w:type="dxa"/><w:tblBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/><w:left w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/><w:right w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/></w:tblBorders><w:tblCellMar><w:top w:w="120" w:type="dxa"/><w:left w:w="150" w:type="dxa"/><w:bottom w:w="120" w:type="dxa"/><w:right w:w="150" w:type="dxa"/></w:tblCellMar></w:tblPr>'
  ]

  for (const r of rows) {
    tblXml.push('<w:tr>')
    const cells = r.match(/<(?:td|th)\b[\s\S]*?<\/(?:td|th)>/gi) || []

    for (const c of cells) {
      const isTh = c.toLowerCase().startsWith('<th')
      const inner = c.replace(/^<[^>]+>/, '').replace(/<\/[^>]+>$/, '')

      const spanM = c.match(/colspan="?(\d+)"?/i)
      const colspan = spanM ? parseInt(spanM[1], 10) : 1

      let shd = ''
      const cLower = c.toLowerCase()
      if (isTh || cLower.includes('background-color: #1b3a6b') || cLower.includes('background-color:#1b3a6b')) {
        shd = '<w:shd w:val="clear" w:color="auto" w:fill="1B3A6B"/>'
      } else if (cLower.includes('background-color: #f8fafc') || cLower.includes('background-color:#f8fafc') || cLower.includes('background-color: #f1f5f9')) {
        shd = '<w:shd w:val="clear" w:color="auto" w:fill="F8FAFC"/>'
      }

      const gridSpan = colspan > 1 ? `<w:gridSpan w:val="${colspan}"/>` : ''
      const tcPr = `<w:tcPr>${gridSpan}${shd}</w:tcPr>`

      const pXml: string[] = []
      const innerParas = inner.match(/<p\b[\s\S]*?<\/p>/gi)
      if (innerParas && innerParas.length > 0) {
        for (const ip of innerParas) {
          const ipInner = ip.replace(/^<[^>]+>/, '').replace(/<\/[^>]+>$/, '')
          pXml.push(`<w:p>${parseInlineRuns(ipInner)}</w:p>`)
        }
      } else {
        pXml.push(`<w:p>${parseInlineRuns(inner)}</w:p>`)
      }

      tblXml.push(`<w:tc>${tcPr}${pXml.join('')}</w:tc>`)
    }

    tblXml.push('</w:tr>')
  }

  tblXml.push('</w:tbl>')
  return tblXml.join('')
}

export function htmlToWordXml(bodyHtml: string): string {
  const xmlParts: string[] = []
  const blocks = bodyHtml.split(/(<table\b[\s\S]*?<\/table>)/i)

  for (const block of blocks) {
    if (!block.trim()) continue

    if (block.toLowerCase().startsWith('<table')) {
      xmlParts.push(parseTableHtml(block))
    } else {
      const subBlocks = block.match(/(<(?:p|h[1-6]|li|div)\b[\s\S]*?<\/(?:p|h[1-6]|li|div)>|<hr[^>]*>)/gi)
      if (!subBlocks || subBlocks.length === 0) {
        const cleanTxt = block.trim()
        if (cleanTxt) {
          xmlParts.push(`<w:p>${parseInlineRuns(cleanTxt)}</w:p>`)
        }
      } else {
        for (const sb of subBlocks) {
          const mTag = sb.match(/<([a-zA-Z0-9]+)/)
          const tag = mTag ? mTag[1].toLowerCase() : 'p'
          const inner = sb.replace(/^<[^>]+>/, '').replace(/<\/[^>]+>$/, '')

          const pPr: string[] = []
          if (tag === 'h1' || tag === 'h2') {
            pPr.push('<w:pStyle w:val="Heading1"/>')
          } else if (tag === 'h3') {
            pPr.push('<w:pStyle w:val="Heading2"/>')
          } else if (tag === 'h4') {
            pPr.push('<w:pStyle w:val="Heading3"/>')
          } else if (tag === 'li') {
            pPr.push('<w:pStyle w:val="ListParagraph"/>')
          }

          const pPrStr = pPr.length > 0 ? `<w:pPr>${pPr.join('')}</w:pPr>` : ''
          xmlParts.push(`<w:p>${pPrStr}${parseInlineRuns(inner)}</w:p>`)
        }
      }
    }
  }

  return xmlParts.join('')
}

export async function rebuildDocxWithHtml(
  originalDocxArrayBuffer: ArrayBuffer,
  htmlContent: string
): Promise<Buffer> {
  const zip = new JSZip()
  const loadedZip = await zip.loadAsync(originalDocxArrayBuffer)

  const docXmlFile = loadedZip.file('word/document.xml')
  if (!docXmlFile) {
    throw new Error('word/document.xml not found in template docx')
  }

  const origXml = await docXmlFile.async('text')
  const bodyIdx = origXml.indexOf('<w:body>')
  const sectPrIdx = origXml.lastIndexOf('<w:sectPr')

  if (bodyIdx === -1 || sectPrIdx === -1) {
    throw new Error('Malformed word/document.xml structure')
  }

  const preBody = origXml.slice(0, bodyIdx + '<w:body>'.length)
  const postBody = origXml.slice(sectPrIdx)

  const newBodyXml = htmlToWordXml(htmlContent)
  const fullNewXml = preBody + newBodyXml + postBody

  loadedZip.file('word/document.xml', fullNewXml)

  const outputBuffer = await loadedZip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 }
  })

  return outputBuffer
}
