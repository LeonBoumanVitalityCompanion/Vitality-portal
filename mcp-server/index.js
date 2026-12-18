#!/usr/bin/env node

/**
 * Vitality Companion MDR Portal — Model Context Protocol (MCP) Server
 * 
 * Provides Claude AI with direct, real-time read and write access to
 * the Vitality Companion MDR / ISO 13485 Document Portal on Supabase.
 * 
 * Features:
 * - list_folders: Hierarchical folder exploration
 * - list_documents: Listing & filtering documents per folder / status
 * - get_document: Retrieve full HTML content, metadata, and history
 * - update_document_content: Live editing with automated snapshot backup
 * - update_document_metadata: Update version, date, author, status, etc.
 * - submit_for_review: Formal submission for review
 * - search_documents: Full-text & keyword search across all portal documents
 * - get_system_overview: System-wide QMS overview and status distribution
 */

import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { createClient } from '@supabase/supabase-js';
import JSZip from 'jszip';

// Resolve current directory for ESM
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load .env.local from parent directory if not already set
const envLocalPath = path.resolve(__dirname, '../.env.local');
if (fs.existsSync(envLocalPath)) {
  dotenv.config({ path: envLocalPath });
} else {
  dotenv.config();
}

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY;

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error('[MCP Error] Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_KEY environment variables.');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: false }
});

// Helper: Extract table cells from HTML content
function extractMetadataFromHtml(html) {
  if (!html) return {};
  const getCellAfter = (label) => {
    const re = new RegExp(label + '[:\\s\\S]{0,150}?</td>\\s*<td[^>]*>([\\s\\S]*?)</td>', 'i');
    const m = html.match(re);
    return m ? m[1].replace(/<[^>]+>/g, '').trim() : null;
  };

  const versionRaw = getCellAfter('Versie');
  let version = undefined;
  if (versionRaw) {
    const vm = versionRaw.match(/(\d+(?:\.\d+)+)/);
    if (vm) version = vm[1];
  }

  const docCode = getCellAfter('Document ID') || undefined;
  const date = getCellAfter('Datum') || undefined;
  const author = getCellAfter('Opgesteld door') || undefined;
  const statusRaw = getCellAfter('Status');
  const reviewer = getCellAfter('Beoordeeld door') || undefined;
  const approver = getCellAfter('Goedgekeurd door') || undefined;

  let status = undefined;
  if (statusRaw) {
    const sLower = statusRaw.toLowerCase();
    if (sLower.includes('vrijgegeven') || sLower.includes('released')) status = 'released';
    else if (sLower.includes('review')) status = 'in_review';
    else if (sLower.includes('concept') || sLower.includes('draft')) status = 'draft';
  }

  return { version, docCode, date, author, status, reviewer, approver };
}

// Helper: Resolve document by ID, code, or filename
async function resolveDocument(identifier) {
  const cleanId = (identifier || '').trim();
  if (!cleanId) return null;

  // 1. Check direct UUID in documents table
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(cleanId);
  if (isUuid) {
    const { data: doc } = await supabase.from('documents').select('*').eq('id', cleanId).single();
    if (doc) return doc;
  }

  // 2. Search by filename or code prefix
  const { data: allDocs } = await supabase.from('documents').select('*');
  if (!allDocs || allDocs.length === 0) return null;

  const idLower = cleanId.toLowerCase();
  
  // Exact name match
  let matched = allDocs.find(d => d.name.toLowerCase() === idLower);
  if (matched) return matched;

  // Name starts with code e.g. "RMP-VC01-001" matching "RMP-VC01-001_Risicomanagementplan_v0.2.docx"
  matched = allDocs.find(d => d.name.toLowerCase().startsWith(idLower));
  if (matched) return matched;

  // Name contains code
  matched = allDocs.find(d => d.name.toLowerCase().includes(idLower));
  if (matched) return matched;

  return null;
}

// Helper: Fetch document control JSON from Supabase storage
async function fetchControlJson(docId) {
  try {
    const url = `${SUPABASE_URL}/storage/v1/object/documents/_control/${docId}.json?t=${Date.now()}`;
    const res = await fetch(url, {
      headers: {
        'apikey': SUPABASE_KEY,
        'Authorization': `Bearer ${SUPABASE_KEY}`,
        'Cache-Control': 'no-cache'
      }
    });
    if (!res.ok) return null;
    return await res.json();
  } catch (e) {
    console.error(`[MCP] Error fetching control for ${docId}:`, e);
    return null;
  }
}

// Helper: Save document control JSON & backup snapshot
async function saveControlJson(docId, meta, backupReason = 'Claude AI Edit') {
  const controlPath = `_control/${docId}.json`;
  const metaBuf = Buffer.from(JSON.stringify(meta, null, 2), 'utf-8');

  // Automated backup snapshot
  const backupPath = `_backups/${docId}/v${meta.version || '0.1'}_${Date.now()}.json`;

  await Promise.all([
    supabase.storage.from('documents').upload(controlPath, metaBuf, {
      upsert: true,
      contentType: 'application/json',
      cacheControl: '0'
    }),
    supabase.storage.from('documents').upload(backupPath, metaBuf, {
      upsert: true,
      contentType: 'application/json',
      cacheControl: '0'
    })
  ]);

  // Update central index
  try {
    const indexUrl = `${SUPABASE_URL}/storage/v1/object/documents/_control/_index.json?t=${Date.now()}`;
    const res = await fetch(indexUrl, {
      headers: { 'apikey': SUPABASE_KEY, 'Authorization': `Bearer ${SUPABASE_KEY}` }
    });
    let indexData = {};
    if (res.ok) {
      indexData = await res.json();
    }
    indexData[docId] = {
      documentId: docId,
      documentName: meta.documentName,
      status: meta.status,
      version: meta.version,
      lastModifiedBy: meta.lastModifiedBy || 'Claude AI',
      lastModifiedAt: meta.lastModifiedAt || new Date().toISOString(),
      docDate: meta.docDate || '28-09-2026',
      docCode: meta.docCode,
      isoRef: meta.isoRef
    };
    const indexBuf = Buffer.from(JSON.stringify(indexData, null, 2), 'utf-8');
    await supabase.storage.from('documents').upload('_control/_index.json', indexBuf, {
      upsert: true,
      contentType: 'application/json',
      cacheControl: '0'
    });
  } catch (e) {
    console.warn('[MCP] Index update warning:', e);
  }

  // Update binary DOCX in storage if doc is a Word file
  try {
    const doc = await resolveDocument(docId);
    if (doc) {
      await syncDocxBinary(doc, meta);
    }
  } catch (e) {
    console.warn('[MCP] DOCX binary sync warning:', e);
  }
}

function escapeXml(s) {
  return (s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function parseInlineRuns(htmlText) {
  const runsXml = [];
  const tokens = htmlText.split(/(<[^>]+>)/);
  let isBold = false, isItalic = false, isUnderline = false, color = null;

  for (const token of tokens) {
    if (!token) continue;
    if (token.startsWith('<')) {
      const tLower = token.toLowerCase();
      if (tLower === '<strong>' || tLower === '<b>') isBold = true;
      else if (tLower === '</strong>' || tLower === '</b>') isBold = false;
      else if (tLower === '<em>' || tLower === '<i>') isItalic = true;
      else if (tLower === '</em>' || tLower === '</i>') isItalic = false;
      else if (tLower === '<u>') isUnderline = true;
      else if (tLower === '</u>') isUnderline = false;
      else if (tLower.startsWith('<span')) {
        const m = token.match(/color:\s*#?([0-9a-fA-F]{6})/i);
        if (m) color = m[1].toUpperCase();
        if (tLower.includes('font-weight: 700') || tLower.includes('font-weight:700') || tLower.includes('font-weight: bold')) isBold = true;
      } else if (tLower === '</span>') color = null;
      else if (tLower === '<br>' || tLower === '<br/>' || tLower === '<br />') runsXml.push('<w:r><w:br/></w:r>');
    } else {
      const txt = token.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');
      if (txt) {
        const rPr = [];
        if (isBold) rPr.push('<w:b/>');
        if (isItalic) rPr.push('<w:i/>');
        if (isUnderline) rPr.push('<w:u w:val="single"/>');
        if (color) rPr.push(`<w:color w:val="${color}"/>`);
        const rPrStr = rPr.length > 0 ? `<w:rPr>${rPr.join('')}</w:rPr>` : '';
        runsXml.push(`<w:r>${rPrStr}<w:t xml:space="preserve">${escapeXml(txt)}</w:t></w:r>`);
      }
    }
  }
  return runsXml.join('');
}

function parseTableHtml(tblHtml) {
  const rows = tblHtml.match(/<tr\b[\s\S]*?<\/tr>/gi) || [];
  const tblXml = ['<w:tbl><w:tblPr><w:tblW w:w="9500" w:type="dxa"/><w:tblBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/><w:left w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/><w:right w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/></w:tblBorders><w:tblCellMar><w:top w:w="120" w:type="dxa"/><w:left w:w="150" w:type="dxa"/><w:bottom w:w="120" w:type="dxa"/><w:right w:w="150" w:type="dxa"/></w:tblCellMar></w:tblPr>'];

  for (const r of rows) {
    tblXml.push('<w:tr>');
    const cells = r.match(/<(?:td|th)\b[\s\S]*?<\/(?:td|th)>/gi) || [];
    for (const c of cells) {
      const isTh = c.toLowerCase().startsWith('<th');
      const inner = c.replace(/^<[^>]+>/, '').replace(/<\/[^>]+>$/, '');
      const spanM = c.match(/colspan="?(\d+)"?/i);
      const colspan = spanM ? parseInt(spanM[1], 10) : 1;

      let shd = '';
      const cLower = c.toLowerCase();
      if (isTh || cLower.includes('background-color: #1b3a6b') || cLower.includes('background-color:#1b3a6b')) {
        shd = '<w:shd w:val="clear" w:color="auto" w:fill="1B3A6B"/>';
      } else if (cLower.includes('background-color: #f8fafc') || cLower.includes('background-color:#f8fafc') || cLower.includes('background-color: #f1f5f9')) {
        shd = '<w:shd w:val="clear" w:color="auto" w:fill="F8FAFC"/>';
      }

      const gridSpan = colspan > 1 ? `<w:gridSpan w:val="${colspan}"/>` : '';
      const tcPr = `<w:tcPr>${gridSpan}${shd}</w:tcPr>`;
      const pXml = [];
      const innerParas = inner.match(/<p\b[\s\S]*?<\/p>/gi);
      if (innerParas && innerParas.length > 0) {
        for (const ip of innerParas) {
          const ipInner = ip.replace(/^<[^>]+>/, '').replace(/<\/[^>]+>$/, '');
          pXml.push(`<w:p>${parseInlineRuns(ipInner)}</w:p>`);
        }
      } else {
        pXml.push(`<w:p>${parseInlineRuns(inner)}</w:p>`);
      }
      tblXml.push(`<w:tc>${tcPr}${pXml.join('')}</w:tc>`);
    }
    tblXml.push('</w:tr>');
  }
  tblXml.push('</w:tbl>');
  return tblXml.join('');
}

function htmlToWordXml(bodyHtml) {
  const xmlParts = [];
  const blocks = (bodyHtml || '').split(/(<table\b[\s\S]*?<\/table>)/i);
  for (const block of blocks) {
    if (!block.trim()) continue;
    if (block.toLowerCase().startsWith('<table')) {
      xmlParts.push(parseTableHtml(block));
    } else {
      const subBlocks = block.match(/(<(?:p|h[1-6]|li|div)\b[\s\S]*?<\/(?:p|h[1-6]|li|div)>|<hr[^>]*>)/gi);
      if (!subBlocks || subBlocks.length === 0) {
        const cleanTxt = block.trim();
        if (cleanTxt) xmlParts.push(`<w:p>${parseInlineRuns(cleanTxt)}</w:p>`);
      } else {
        for (const sb of subBlocks) {
          const mTag = sb.match(/<([a-zA-Z0-9]+)/);
          const tag = mTag ? mTag[1].toLowerCase() : 'p';
          const inner = sb.replace(/^<[^>]+>/, '').replace(/<\/[^>]+>$/, '');
          const pPr = [];
          if (tag === 'h1' || tag === 'h2') pPr.push('<w:pStyle w:val="Heading1"/>');
          else if (tag === 'h3') pPr.push('<w:pStyle w:val="Heading2"/>');
          else if (tag === 'h4') pPr.push('<w:pStyle w:val="Heading3"/>');
          else if (tag === 'li') pPr.push('<w:pStyle w:val="ListParagraph"/>');
          const pPrStr = pPr.length > 0 ? `<w:pPr>${pPr.join('')}</w:pPr>` : '';
          xmlParts.push(`<w:p>${pPrStr}${parseInlineRuns(inner)}</w:p>`);
        }
      }
    }
  }
  return xmlParts.join('');
}

async function syncDocxBinary(doc, meta) {
  if (!doc || !doc.file_url || !doc.name.toLowerCase().endsWith('.docx') || !meta.content) return;
  try {
    const storagePath = doc.file_url.split('/storage/v1/object/public/documents/')[1]?.split('?')[0];
    if (!storagePath) return;

    const fetchUrl = `${doc.file_url}${doc.file_url.includes('?') ? '&' : '?'}t=${Date.now()}`;
    const res = await fetch(fetchUrl, { cache: 'no-store' });
    if (!res.ok) return;

    const origBuf = await res.arrayBuffer();
    const zip = new JSZip();
    const loadedZip = await zip.loadAsync(origBuf);
    const docXmlFile = loadedZip.file('word/document.xml');
    if (!docXmlFile) return;

    const origXml = await docXmlFile.async('text');
    const bodyIdx = origXml.indexOf('<w:body>');
    const sectPrIdx = origXml.lastIndexOf('<w:sectPr');
    if (bodyIdx === -1 || sectPrIdx === -1) return;

    const preBody = origXml.slice(0, bodyIdx + '<w:body>'.length);
    const postBody = origXml.slice(sectPrIdx);
    const newBodyXml = htmlToWordXml(meta.content);
    const fullNewXml = preBody + newBodyXml + postBody;

    loadedZip.file('word/document.xml', fullNewXml);
    const outBuf = await loadedZip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });

    await supabase.storage.from('documents').upload(storagePath, outBuf, {
      upsert: true,
      contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      cacheControl: '0'
    });
  } catch (err) {
    console.warn('[MCP] Could not sync docx binary:', err);
  }
}

// -------------------------------------------------------------
// Initialize MCP Server
// -------------------------------------------------------------
const server = new McpServer({
  name: 'vitality-mdr-document-portal',
  version: '1.0.0'
});

// TOOL 1: list_folders
server.tool(
  'list_folders',
  'Haal een overzicht op van alle mappen in het Vitality Companion documentenportaal (bijv. 1. MDR-Certificering, 01_QMS_ISO13485, etc.).',
  {
    parent_id: z.string().optional().describe('Optioneel: filter op submappen van een specifieke parent folder ID (laat leeg voor alle hoofdmappen)')
  },
  async ({ parent_id }) => {
    let query = supabase.from('folders').select('*').order('name');
    if (parent_id) {
      query = query.eq('parent_id', parent_id);
    }

    const { data: folders, error } = await query;
    if (error) {
      return { content: [{ type: 'text', text: `Fout bij ophalen mappen: ${error.message}` }] };
    }

    return {
      content: [{
        type: 'text',
        text: JSON.stringify({
          count: folders.length,
          folders: folders.map(f => ({
            id: f.id,
            name: f.name,
            parent_id: f.parent_id,
            created_at: f.created_at
          }))
        }, null, 2)
      }]
    };
  }
);

// TOOL 2: list_documents
server.tool(
  'list_documents',
  'Haal een lijst van documenten op uit het portaal. Kan gefilterd worden op mapnaam/ID en status (draft, in_review, released).',
  {
    folder_name: z.string().optional().describe('Optioneel: filter op mapnaam (bijv. "01_QMS_ISO13485", "02_Risk_Management_ISO14971", "03_Software_Lifecycle_IEC62304")'),
    folder_id: z.string().optional().describe('Optioneel: filter op folder UUID'),
    status: z.enum(['all', 'draft', 'in_review', 'released']).optional().describe('Optioneel: filter op documentstatus (draft, in_review, of released)')
  },
  async ({ folder_name, folder_id, status = 'all' }) => {
    const { data: allFolders } = await supabase.from('folders').select('id, name, parent_id');
    const folderMap = new Map((allFolders || []).map(f => [f.id, f.name]));

    let targetFolderId = folder_id;
    if (!targetFolderId && folder_name) {
      const match = (allFolders || []).find(f => f.name.toLowerCase().includes(folder_name.toLowerCase()));
      if (match) targetFolderId = match.id;
    }

    let query = supabase.from('documents').select('*').order('name');
    if (targetFolderId) {
      query = query.eq('folder_id', targetFolderId);
    }

    const { data: docs, error } = await query;
    if (error) {
      return { content: [{ type: 'text', text: `Fout bij ophalen documenten: ${error.message}` }] };
    }

    // Fetch index for instant metadata
    let indexData = {};
    try {
      const indexUrl = `${SUPABASE_URL}/storage/v1/object/documents/_control/_index.json?t=${Date.now()}`;
      const res = await fetch(indexUrl, {
        headers: { 'apikey': SUPABASE_KEY, 'Authorization': `Bearer ${SUPABASE_KEY}` }
      });
      if (res.ok) indexData = await res.json();
    } catch (e) {}

    const results = docs.map(d => {
      const ctrl = indexData[d.id] || {};
      const docCode = d.name.match(/^([A-Z0-9]+-[A-Z0-9]+-\d+|[A-Z0-9]+-[A-Z0-9]+|[A-Z]{2,4}-\d+)/i)?.[1] || '';
      return {
        id: d.id,
        name: d.name,
        code: ctrl.docCode || docCode,
        folder_id: d.folder_id,
        folder_name: folderMap.get(d.folder_id) || 'Hoofdmap',
        status: ctrl.status || 'draft',
        version: ctrl.version || '0.1',
        docDate: ctrl.docDate || '28-09-2026',
        lastModifiedBy: ctrl.lastModifiedBy || 'Léon Bouman',
        lastModifiedAt: ctrl.lastModifiedAt || d.created_at
      };
    }).filter(d => status === 'all' || d.status === status);

    return {
      content: [{
        type: 'text',
        text: JSON.stringify({
          total: results.length,
          folderFilter: folder_name || folder_id || 'Alle mappen',
          statusFilter: status,
          documents: results
        }, null, 2)
      }]
    };
  }
);

// TOOL 3: get_document
server.tool(
  'get_document',
  'Haal een specifiek MDR-document op inclusief de volledige bewerkbare HTML-inhoud, metadatatabel, versienummer en revisiegeschiedenis. Zoek op documentId, documentCode (bijv. "RMP-VC01-001", "SOP-QMS-007") of bestandsnaam.',
  {
    identifier: z.string().describe('Document UUID, code (bijv. "SWP-VC01-001", "FMEA-VC01-002", "SOP-QMS-001") of bestandsnaam'),
    include_html_content: z.boolean().optional().default(true).describe('Standaard true: geeft de volledige bewerkbare HTML inhoud mee')
  },
  async ({ identifier, include_html_content }) => {
    const doc = await resolveDocument(identifier);
    if (!doc) {
      return { content: [{ type: 'text', text: `Document niet gevonden voor identifier: "${identifier}". Controleer de documentcode of gebruik list_documents.` }] };
    }

    const control = await fetchControlJson(doc.id);
    if (!control) {
      return { content: [{ type: 'text', text: `Geen control-metadata gevonden voor document ${doc.name} (${doc.id}).` }] };
    }

    const response = {
      id: doc.id,
      name: doc.name,
      code: control.docCode || doc.name.match(/^([A-Z0-9]+-[A-Z0-9]+-\d+|[A-Z0-9]+-[A-Z0-9]+|[A-Z]{2,4}-\d+)/i)?.[1] || '',
      status: control.status,
      version: control.version,
      docDate: control.docDate || '28-09-2026',
      author: control.author || 'Léon Bouman',
      lastModifiedBy: control.lastModifiedBy,
      lastModifiedAt: control.lastModifiedAt,
      isoRef: control.isoRef,
      activeDcr: control.activeDcr || null,
      history: control.history || [],
      content: include_html_content ? control.content : `[HTML Content omitted (${(control.content || '').length} chars)]`
    };

    return {
      content: [{
        type: 'text',
        text: JSON.stringify(response, null, 2)
      }]
    };
  }
);

// TOOL 4: update_document_content
server.tool(
  'update_document_content',
  'Bewerk en sla de HTML-inhoud van een document op in het portaal. Maakt automatisch een audit-backup snapshot aan in _backups/ en synchroniseert metadata.',
  {
    identifier: z.string().describe('Document UUID, code (bijv. "RMP-VC01-001") of bestandsnaam'),
    content: z.string().describe('De complete nieuwe of bijgewerkte HTML documenttekst'),
    author_name: z.string().optional().default('Claude AI / Léon Bouman').describe('Naam van de auteur/bewerker'),
    change_reason: z.string().optional().default('Inhoud bijgewerkt via Claude MCP').describe('Toelichting op de wijziging voor de audit trail')
  },
  async ({ identifier, content, author_name, change_reason }) => {
    const doc = await resolveDocument(identifier);
    if (!doc) {
      return { content: [{ type: 'text', text: `Document niet gevonden voor identifier: "${identifier}".` }] };
    }

    const current = await fetchControlJson(doc.id) || {
      documentId: doc.id,
      documentName: doc.name,
      status: 'draft',
      version: '0.1',
      docDate: '28-09-2026',
      history: []
    };

    const now = new Date().toISOString();
    current.content = content;
    current.lastModifiedBy = author_name;
    current.lastModifiedAt = now;

    // Synchronize metadata extracted from HTML
    const extracted = extractMetadataFromHtml(content);
    if (extracted.version) current.version = extracted.version;
    if (extracted.date) current.docDate = extracted.date;
    if (extracted.docCode) current.docCode = extracted.docCode;

    if (extracted.status === 'released') current.status = 'released';
    else if (extracted.status === 'in_review') current.status = 'in_review';
    // Preserve in_review if currently in_review
    else if (current.status !== 'in_review' && current.status !== 'dcr_pending') {
      current.status = extracted.status || current.status || 'draft';
    }

    // Save with automatic snapshot backup
    await saveControlJson(doc.id, current, change_reason);

    return {
      content: [{
        type: 'text',
        text: JSON.stringify({
          success: true,
          message: `Document "${doc.name}" succesvol bijgewerkt en geback-upt in Supabase!`,
          documentId: doc.id,
          version: current.version,
          status: current.status,
          docDate: current.docDate,
          lastModifiedAt: current.lastModifiedAt
        }, null, 2)
      }]
    };
  }
);

// TOOL 5: update_document_metadata
server.tool(
  'update_document_metadata',
  'Werk de status, versie, datum of overige metadatavelden van een document bij.',
  {
    identifier: z.string().describe('Document UUID, code (bijv. "SWP-VC01-001") of bestandsnaam'),
    status: z.enum(['draft', 'in_review', 'released']).optional().describe('Documentstatus: "draft" (Concept), "in_review" (In Review) of "released" (Vrijgegeven)'),
    version: z.string().optional().describe('Versienummer, bijv. "0.2" of "1.0"'),
    docDate: z.string().optional().describe('Officiële documentdatum, bijv. "28-09-2026"'),
    author: z.string().optional().describe('Auteur naam'),
    reviewer: z.string().optional().describe('Reviewer naam'),
    approver: z.string().optional().describe('Goedkeurder naam'),
    change_reason: z.string().optional().describe('Reden van de wijziging')
  },
  async ({ identifier, status, version, docDate, author, reviewer, approver, change_reason }) => {
    const doc = await resolveDocument(identifier);
    if (!doc) {
      return { content: [{ type: 'text', text: `Document niet gevonden voor identifier: "${identifier}".` }] };
    }

    const current = await fetchControlJson(doc.id);
    if (!current) {
      return { content: [{ type: 'text', text: `Geen metadata gevonden voor document: ${doc.name}` }] };
    }

    const now = new Date().toISOString();
    if (status) current.status = status;
    if (version) current.version = version;
    if (docDate) current.docDate = docDate;
    if (author) current.author = author;
    current.lastModifiedBy = author || current.lastModifiedBy || 'Claude AI';
    current.lastModifiedAt = now;

    // Update table in content if present
    if (current.content) {
      if (status) {
        const statusLabel = status === 'released' ? 'VRIJGEGEVEN' : status === 'in_review' ? 'IN REVIEW' : 'CONCEPT';
        const statusColor = status === 'released' ? '#059669' : status === 'in_review' ? '#2563eb' : '#d97706';
        current.content = current.content.replace(
          /Status:?[\s\S]{0,100}?<\/td>\s*<td[^>]*>[\s\S]*?<\/td>/i,
          `Status:</span></strong></td>\n    <td colspan="1" style="border: 1px solid #cbd5e1; padding: 9px 12px; background-color: #ffffff; vertical-align: top; color: #1e293b;"><strong><span style="color: ${statusColor}; font-weight: 600;">${statusLabel}</span></strong></td>`
        );
      }
      if (version) {
        current.content = current.content.replace(
          /Versie:?[\s\S]{0,100}?<\/td>\s*<td[^>]*>[\s\S]*?<\/td>/i,
          `Versie:</span></strong></td>\n    <td colspan="1" style="border: 1px solid #cbd5e1; padding: 9px 12px; background-color: #ffffff; vertical-align: top; color: #1e293b;"><strong>${version}</strong></td>`
        );
      }
      if (docDate) {
        current.content = current.content.replace(
          /Datum:?[\s\S]{0,100}?<\/td>\s*<td[^>]*>[\s\S]*?<\/td>/i,
          `Datum:</span></strong></td>\n    <td colspan="1" style="border: 1px solid #cbd5e1; padding: 9px 12px; background-color: #ffffff; vertical-align: top; color: #1e293b;"><strong>${docDate}</strong></td>`
        );
      }
    }

    if (change_reason) {
      current.history = current.history || [];
      current.history.unshift({
        version: current.version,
        status: current.status,
        updatedAt: now,
        updatedBy: current.lastModifiedBy,
        changeReason: change_reason
      });
    }

    await saveControlJson(doc.id, current, change_reason || 'Metadata update via MCP');

    return {
      content: [{
        type: 'text',
        text: JSON.stringify({
          success: true,
          message: `Metadata voor "${doc.name}" succesvol bijgewerkt!`,
          documentId: doc.id,
          version: current.version,
          status: current.status,
          docDate: current.docDate
        }, null, 2)
      }]
    };
  }
);

// TOOL 6: submit_for_review
server.tool(
  'submit_for_review',
  'Dien een document officieel in voor keuring (wijzigt status naar in_review, werkt badge en documenttabel bij, en voegt een audithistorie-regel toe).',
  {
    identifier: z.string().describe('Document UUID, code (bijv. "SWP-VC01-001") of bestandsnaam'),
    submitter_name: z.string().optional().default('Léon Bouman / Claude').describe('Naam van degene die indient'),
    note: z.string().optional().describe('Toelichting bij de review-aanvraag')
  },
  async ({ identifier, submitter_name, note }) => {
    const doc = await resolveDocument(identifier);
    if (!doc) {
      return { content: [{ type: 'text', text: `Document niet gevonden voor identifier: "${identifier}".` }] };
    }

    const current = await fetchControlJson(doc.id);
    if (!current) {
      return { content: [{ type: 'text', text: `Geen control-data gevonden voor document: ${doc.name}` }] };
    }

    const now = new Date().toISOString();
    current.status = 'in_review';
    current.lastModifiedBy = submitter_name;
    current.lastModifiedAt = now;

    if (current.content) {
      current.content = current.content
        .replace(/>CONCEPT</g, '>IN REVIEW<')
        .replace(/>Concept</g, '>IN REVIEW<')
        .replace(/color:\s*#d97706/g, 'color: #2563eb');
    }

    current.history = current.history || [];
    current.history.unshift({
      version: current.version,
      status: 'in_review',
      updatedAt: now,
      updatedBy: submitter_name,
      changeReason: note || `Document voltooid en ingediend voor officiële keuring (v${current.version})`
    });

    await saveControlJson(doc.id, current, note || 'Ingediend voor keuring');

    return {
      content: [{
        type: 'text',
        text: JSON.stringify({
          success: true,
          message: `Document "${doc.name}" staat nu officieel IN REVIEW!`,
          documentId: doc.id,
          version: current.version,
          status: 'in_review',
          submittedAt: now
        }, null, 2)
      }]
    };
  }
);

// TOOL 7: search_documents
server.tool(
  'search_documents',
  'Doorzoek alle documenten in het portaal op trefwoorden, normparagrafen (bijv. "ISO 14971 §4.2", "IEC 62304"), medische zoektermen ("LLLT", "laser", "CAPA") of placeholders ("OPEN ACTIE").',
  {
    query: z.string().describe('Zoekterm of trefwoord'),
    folder_name: z.string().optional().describe('Optioneel: filter op specifieke map')
  },
  async ({ query, folder_name }) => {
    const { data: allDocs } = await supabase.from('documents').select('*');
    const { data: allFolders } = await supabase.from('folders').select('*');
    const folderMap = new Map((allFolders || []).map(f => [f.id, f.name]));

    let targetDocs = allDocs || [];
    if (folder_name) {
      const matchFolder = (allFolders || []).find(f => f.name.toLowerCase().includes(folder_name.toLowerCase()));
      if (matchFolder) {
        targetDocs = targetDocs.filter(d => d.folder_id === matchFolder.id);
      }
    }

    const cleanQuery = query.toLowerCase().trim();
    const matches = [];

    // Search in parallel across control files
    await Promise.all(targetDocs.map(async (d) => {
      const ctrl = await fetchControlJson(d.id);
      if (!ctrl) return;

      const rawText = (ctrl.content || '').replace(/<[^>]+>/g, ' ');
      const nameMatch = d.name.toLowerCase().includes(cleanQuery);
      const textMatch = rawText.toLowerCase().includes(cleanQuery);

      if (nameMatch || textMatch) {
        const snippets = [];
        if (textMatch) {
          let pos = 0;
          const lower = rawText.toLowerCase();
          while ((pos = lower.indexOf(cleanQuery, pos)) !== -1 && snippets.length < 3) {
            const start = Math.max(0, pos - 60);
            const end = Math.min(rawText.length, pos + cleanQuery.length + 60);
            snippets.push('...' + rawText.substring(start, end).replace(/\s+/g, ' ').trim() + '...');
            pos += cleanQuery.length + 20;
          }
        }

        matches.push({
          id: d.id,
          name: d.name,
          code: ctrl.docCode || '',
          folder: folderMap.get(d.folder_id) || 'Hoofdmap',
          status: ctrl.status,
          version: ctrl.version,
          docDate: ctrl.docDate || '28-09-2026',
          snippets
        });
      }
    }));

    return {
      content: [{
        type: 'text',
        text: JSON.stringify({
          query,
          totalMatches: matches.length,
          results: matches
        }, null, 2)
      }]
    };
  }
);

// TOOL 8: get_system_overview
server.tool(
  'get_system_overview',
  'Geeft een totaaloverzicht van het gehele QMS / MDR documentensysteem: aantal documenten per map, statusverdeling (concept / review / released), en openstaande acties.',
  {},
  async () => {
    const { data: allDocs } = await supabase.from('documents').select('*');
    const { data: allFolders } = await supabase.from('folders').select('*');
    const folderMap = new Map((allFolders || []).map(f => [f.id, f.name]));

    let indexData = {};
    try {
      const indexUrl = `${SUPABASE_URL}/storage/v1/object/documents/_control/_index.json?t=${Date.now()}`;
      const res = await fetch(indexUrl, {
        headers: { 'apikey': SUPABASE_KEY, 'Authorization': `Bearer ${SUPABASE_KEY}` }
      });
      if (res.ok) indexData = await res.json();
    } catch (e) {}

    const byFolder = {};
    const statusCounts = { draft: 0, in_review: 0, released: 0 };

    (allDocs || []).forEach(d => {
      const folderName = folderMap.get(d.folder_id) || 'Hoofdmap';
      const ctrl = indexData[d.id] || { status: 'draft', version: '0.1' };
      
      const s = ctrl.status || 'draft';
      statusCounts[s] = (statusCounts[s] || 0) + 1;

      if (!byFolder[folderName]) byFolder[folderName] = [];
      byFolder[folderName].push({
        id: d.id,
        name: d.name,
        code: ctrl.docCode || '',
        version: ctrl.version || '0.1',
        status: s,
        docDate: ctrl.docDate || '28-09-2026'
      });
    });

    return {
      content: [{
        type: 'text',
        text: JSON.stringify({
          totalDocuments: allDocs?.length || 0,
          totalFolders: allFolders?.length || 0,
          statusSummary: {
            concept_draft: statusCounts.draft || 0,
            in_review: statusCounts.in_review || 0,
            released: statusCounts.released || 0
          },
          folders: byFolder
        }, null, 2)
      }]
    };
  }
);

// -------------------------------------------------------------
// Start MCP Server on Stdio Transport
// -------------------------------------------------------------
async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('[Vitality Portal MCP Server] Successfully connected to stdio transport and Supabase backend.');
}

main().catch((err) => {
  console.error('[Vitality Portal MCP Server] Fatal error:', err);
  process.exit(1);
});
