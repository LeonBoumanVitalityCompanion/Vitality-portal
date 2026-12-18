/**
 * Helpers voor bestanden in de (privé) Supabase Storage bucket `documents`.
 *
 * In de database staat `documents.file_url` nog in het oude publieke formaat
 * (`.../storage/v1/object/public/documents/<pad>`). Dat formaat blijft behouden als
 * verwijzing (MCP-server en scripts gebruiken het), maar de browser haalt bestanden
 * altijd op via de beveiligde route `/api/storage/<pad>`. Die route controleert de
 * login en laat Supabase RLS bepalen of de gebruiker het bestand mag lezen.
 */

export const STORAGE_BUCKET = 'documents'

/** Opslagpad van het portaallogo (zichtbaar voor iedereen met login). */
export const PORTAL_LOGO_OBJECT = '1778929568261-0yvsb4.png'

const PUBLIC_MARKER = `/storage/v1/object/public/${STORAGE_BUCKET}/`
const AUTH_MARKER = `/storage/v1/object/${STORAGE_BUCKET}/`

/** Haalt het opslagpad uit een (oude) publieke Supabase-URL. Geeft null als dat niet lukt. */
export function storagePathFromUrl(fileUrl?: string | null): string | null {
  if (!fileUrl) return null
  let rest: string | undefined
  if (fileUrl.includes(PUBLIC_MARKER)) {
    rest = fileUrl.split(PUBLIC_MARKER)[1]
  } else if (fileUrl.includes(AUTH_MARKER)) {
    rest = fileUrl.split(AUTH_MARKER)[1]
  } else if (fileUrl.startsWith('/api/storage/')) {
    rest = fileUrl.slice('/api/storage/'.length)
  }
  if (!rest) return null
  const clean = rest.split('?')[0].split('#')[0]
  try {
    return decodeURIComponent(clean)
  } catch {
    return clean
  }
}

function encodePath(path: string): string {
  return path.split('/').map(encodeURIComponent).join('/')
}

/**
 * Beveiligde URL (zelfde domein) voor een bestand.
 * - `download: true` → browser slaat het bestand op met `name` als bestandsnaam.
 * - Zonder `download` → inline weergave (PDF/afbeelding in voorbeeldvenster).
 */
export function fileProxyUrl(
  fileUrl?: string | null,
  opts: { download?: boolean; name?: string; cacheBust?: boolean } = {}
): string {
  const path = storagePathFromUrl(fileUrl)
  if (!path) return fileUrl || ''
  const params = new URLSearchParams()
  if (opts.download) params.set('download', '1')
  if (opts.name) params.set('name', opts.name)
  if (opts.cacheBust) params.set('t', String(Date.now()))
  const qs = params.toString()
  return `/api/storage/${encodePath(path)}${qs ? `?${qs}` : ''}`
}

/** Absolute URL van het logo (nodig in print-iframes en PDF-generatie). */
export function portalLogoUrl(): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : ''
  return `${origin}/api/storage/${encodePath(PORTAL_LOGO_OBJECT)}`
}
