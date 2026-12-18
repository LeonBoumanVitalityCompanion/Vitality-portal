'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/utils/supabase/server'
import { getAccess, requireInternal, type PortalRole } from '@/lib/access'

/**
 * Opmerkingen op MDR/QMS-documenten (tabel `document_comments`).
 * - Auditors (bijv. Holland Innovative) en medewerkers kunnen opmerkingen plaatsen en reageren.
 * - Alleen medewerkers wijzigen de status (open → in behandeling → afgehandeld).
 * - Opmerkingen worden nooit verwijderd of inhoudelijk gewijzigd (kwaliteitsregistratie);
 *   dat dwingt de database af.
 */

export type CommentCategory = 'opmerking' | 'gap' | 'vraag' | 'reactie'
export type CommentStatus = 'open' | 'in_behandeling' | 'afgehandeld'

export interface DocumentComment {
  id: string
  document_id: string | null
  document_name: string | null
  document_version: string | null
  parent_id: string | null
  author_id: string
  author_name: string | null
  author_organisation: string | null
  author_role: string | null
  category: CommentCategory
  section_ref: string | null
  body: string
  status: CommentStatus
  status_note: string | null
  status_changed_by: string | null
  status_changed_at: string | null
  created_at: string
}

export interface MyAccess {
  role: PortalRole
  isInternal: boolean
  isAuditor: boolean
  fullName: string | null
  email: string | null
  organisation: string | null
}

export async function getMyAccess(): Promise<MyAccess> {
  const supabase = await createClient()
  const a = await getAccess(supabase)
  return {
    role: a.role,
    isInternal: a.isInternal,
    isAuditor: a.isAuditor,
    fullName: a.fullName,
    email: a.email,
    organisation: a.organisation,
  }
}

export async function listComments(filter: { documentId?: string | null } = {}): Promise<DocumentComment[]> {
  const supabase = await createClient()
  let query = supabase.from('document_comments').select('*').order('created_at', { ascending: true })
  if (filter.documentId) {
    query = query.eq('document_id', filter.documentId)
  }
  const { data, error } = await query
  if (error) throw new Error(`Opmerkingen laden mislukt: ${error.message}`)
  return (data || []) as DocumentComment[]
}

/** Aantal open opmerkingen per document (voor badges in de verkenner). */
export async function getOpenCommentCounts(): Promise<Record<string, number>> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('document_comments')
    .select('document_id, status, parent_id')
    .is('parent_id', null)
    .neq('status', 'afgehandeld')
  if (error || !data) return {}
  const counts: Record<string, number> = {}
  for (const row of data) {
    if (!row.document_id) continue
    counts[row.document_id] = (counts[row.document_id] || 0) + 1
  }
  return counts
}

export async function addComment(input: {
  documentId?: string | null
  documentName?: string | null
  documentVersion?: string | null
  parentId?: string | null
  category?: CommentCategory
  sectionRef?: string | null
  body: string
}): Promise<{ success: true; comment: DocumentComment } | { success: false; error: string }> {
  const supabase = await createClient()
  const access = await getAccess(supabase)
  if (!access.isInternal && !access.isAuditor) {
    return { success: false, error: 'Geen rechten om opmerkingen te plaatsen.' }
  }

  const body = (input.body || '').trim()
  if (!body) return { success: false, error: 'De opmerking is leeg.' }
  if (body.length > 5000) return { success: false, error: 'De opmerking is te lang (maximaal 5000 tekens).' }

  const category: CommentCategory = input.parentId
    ? 'reactie'
    : input.category && (['opmerking', 'gap', 'vraag'] as CommentCategory[]).includes(input.category)
      ? input.category
      : 'opmerking'

  const { data, error } = await supabase
    .from('document_comments')
    .insert({
      document_id: input.documentId || null,
      document_name: input.documentName || null,
      document_version: input.documentVersion || null,
      parent_id: input.parentId || null,
      author_id: access.userId,
      category,
      section_ref: (input.sectionRef || '').trim().slice(0, 200) || null,
      body,
    })
    .select('*')
    .single()

  if (error) {
    return { success: false, error: `Opslaan mislukt: ${error.message}` }
  }
  revalidatePath('/dashboard/opmerkingen')
  return { success: true, comment: data as DocumentComment }
}

export async function updateCommentStatus(
  id: string,
  status: CommentStatus,
  note?: string
): Promise<{ success: true; comment: DocumentComment } | { success: false; error: string }> {
  const supabase = await createClient()
  try {
    await requireInternal(supabase)
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : String(e) }
  }
  if (!['open', 'in_behandeling', 'afgehandeld'].includes(status)) {
    return { success: false, error: 'Ongeldige status.' }
  }
  const { data, error } = await supabase
    .from('document_comments')
    .update({ status, status_note: (note || '').trim().slice(0, 1000) || null })
    .eq('id', id)
    .select('*')
    .single()
  if (error) return { success: false, error: `Status wijzigen mislukt: ${error.message}` }
  revalidatePath('/dashboard/opmerkingen')
  return { success: true, comment: data as DocumentComment }
}
