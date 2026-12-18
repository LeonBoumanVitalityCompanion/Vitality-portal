import { createClient } from '@/utils/supabase/server'
import { STORAGE_BUCKET } from '@/lib/storageUrls'

/**
 * Beveiligde bestandsroute voor de privé bucket `documents`.
 *
 * - Alleen ingelogde gebruikers (401 zonder sessie).
 * - Het bestand wordt opgehaald met de sessie van de gebruiker, dus Supabase
 *   Storage RLS bepaalt wat iemand mag zien (auditors alleen hun scope).
 * - `?download=1&name=...` → als bijlage opslaan; anders inline tonen.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ path: string[] }> }
) {
  const { path } = await params
  const objectPath = (path || []).map((p) => decodeURIComponent(p)).join('/')

  if (!objectPath || objectPath.includes('..')) {
    return new Response('Ongeldig pad', { status: 400 })
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return new Response('Niet ingelogd', { status: 401 })
  }

  const { data, error } = await supabase.storage.from(STORAGE_BUCKET).download(objectPath)
  if (error || !data) {
    // Geen onderscheid tussen "bestaat niet" en "geen rechten" (geen informatie lekken)
    return new Response('Bestand niet gevonden of geen toegang', { status: 404 })
  }

  const url = new URL(request.url)
  const asDownload = url.searchParams.get('download') === '1'
  const fileName = (url.searchParams.get('name') || objectPath.split('/').pop() || 'bestand').replace(/[\r\n"]/g, '')
  const asciiName = fileName.replace(/[^\x20-\x7E]/g, '_')

  const headers = new Headers()
  headers.set('Content-Type', data.type || 'application/octet-stream')
  headers.set('Content-Length', String(data.size))
  headers.set(
    'Content-Disposition',
    `${asDownload ? 'attachment' : 'inline'}; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`
  )
  headers.set('Cache-Control', 'private, no-store, max-age=0')
  headers.set('X-Content-Type-Options', 'nosniff')

  // Bestanden die scripts kunnen bevatten (HTML/SVG/XML) nooit actief uitvoeren op het portaaldomein.
  // (Niet voor PDF: browsers blokkeren de PDF-viewer in een sandbox.)
  const type = (data.type || '').toLowerCase()
  if (type.includes('html') || type.includes('svg') || type.includes('xml') || /\.(html?|svg|xml|xhtml)$/i.test(objectPath)) {
    headers.set('Content-Security-Policy', "sandbox; default-src 'none'; img-src data:; style-src 'unsafe-inline'")
    if (!asDownload) {
      headers.set(
        'Content-Disposition',
        `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`
      )
    }
  }

  return new Response(data, { status: 200, headers })
}
