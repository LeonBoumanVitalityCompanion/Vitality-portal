'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { MessageSquare, Send, Loader2, CornerDownRight, CheckCircle2, Clock, CircleDot, AlertCircle, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import {
  addComment,
  listComments,
  updateCommentStatus,
  type CommentCategory,
  type CommentStatus,
  type DocumentComment,
  type MyAccess,
} from '@/app/dashboard/opmerkingen/actions'

export const CATEGORY_LABELS: Record<CommentCategory, string> = {
  opmerking: 'Opmerking',
  gap: 'GAP-bevinding',
  vraag: 'Vraag',
  reactie: 'Reactie',
}

export const STATUS_LABELS: Record<CommentStatus, string> = {
  open: 'Open',
  in_behandeling: 'In behandeling',
  afgehandeld: 'Afgehandeld',
}

export function StatusBadge({ status }: { status: CommentStatus }) {
  const Icon = status === 'afgehandeld' ? CheckCircle2 : status === 'in_behandeling' ? Clock : CircleDot
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border',
        status === 'afgehandeld' && 'bg-emerald-50 text-emerald-700 border-emerald-300',
        status === 'in_behandeling' && 'bg-blue-50 text-blue-700 border-blue-300',
        status === 'open' && 'bg-amber-50 text-amber-800 border-amber-300'
      )}
    >
      <Icon className="h-3 w-3" />
      {STATUS_LABELS[status]}
    </span>
  )
}

export function CategoryBadge({ category }: { category: CommentCategory }) {
  return (
    <span
      className={cn(
        'inline-flex items-center text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border',
        category === 'gap' && 'bg-rose-50 text-rose-700 border-rose-200',
        category === 'vraag' && 'bg-violet-50 text-violet-700 border-violet-200',
        category === 'opmerking' && 'bg-slate-50 text-slate-700 border-slate-200',
        category === 'reactie' && 'bg-slate-50 text-slate-500 border-slate-200'
      )}
    >
      {CATEGORY_LABELS[category]}
    </span>
  )
}

function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString('nl-NL', { dateStyle: 'short', timeStyle: 'short' })
}

/** Eén opmerking met reacties en (voor medewerkers) statusbeheer. */
export function CommentThread({
  comment,
  replies,
  access,
  showDocument = false,
  onChanged,
}: {
  comment: DocumentComment
  replies: DocumentComment[]
  access: MyAccess
  showDocument?: boolean
  onChanged: () => void
}) {
  const [replyOpen, setReplyOpen] = useState(false)
  const [replyText, setReplyText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [statusNote, setStatusNote] = useState(comment.status_note || '')

  const sendReply = async () => {
    if (!replyText.trim()) return
    setBusy(true)
    setError(null)
    const res = await addComment({
      documentId: comment.document_id,
      documentName: comment.document_name,
      documentVersion: comment.document_version,
      parentId: comment.id,
      body: replyText,
    })
    setBusy(false)
    if (!res.success) {
      setError(res.error)
      return
    }
    setReplyText('')
    setReplyOpen(false)
    onChanged()
  }

  const changeStatus = async (status: CommentStatus) => {
    setBusy(true)
    setError(null)
    const res = await updateCommentStatus(comment.id, status, statusNote)
    setBusy(false)
    if (!res.success) {
      setError(res.error)
      return
    }
    onChanged()
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2 shadow-2xs">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <CategoryBadge category={comment.category} />
            <StatusBadge status={comment.status} />
            {comment.section_ref && (
              <span className="text-[10px] font-mono font-semibold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                {comment.section_ref}
              </span>
            )}
          </div>
          {showDocument && (
            <p className="text-[11px] text-slate-500 mt-1 truncate" title={comment.document_name || ''}>
              {comment.document_name ? (
                <>
                  {comment.document_name}
                  {comment.document_version && <span className="font-mono"> · v{comment.document_version}</span>}
                </>
              ) : (
                <em>Algemene opmerking (niet aan één document gekoppeld)</em>
              )}
            </p>
          )}
        </div>
      </div>

      <p className="text-sm text-slate-800 whitespace-pre-wrap break-words leading-relaxed">{comment.body}</p>

      <p className="text-[11px] text-slate-400">
        <strong className="text-slate-600">{comment.author_name}</strong>
        {comment.author_organisation && <> · {comment.author_organisation}</>} · {formatDateTime(comment.created_at)}
        {!showDocument && comment.document_version && <> · bij v{comment.document_version}</>}
      </p>

      {comment.status_changed_by && (
        <p className="text-[11px] text-slate-500 bg-slate-50 border border-slate-100 rounded-lg px-2 py-1">
          Status gewijzigd door <strong>{comment.status_changed_by}</strong>
          {comment.status_changed_at && <> op {formatDateTime(comment.status_changed_at)}</>}
          {comment.status_note && <>: “{comment.status_note}”</>}
        </p>
      )}

      {replies.length > 0 && (
        <div className="space-y-2 pl-3 border-l-2 border-slate-100">
          {replies.map((r) => (
            <div key={r.id} className="text-sm">
              <p className="text-slate-800 whitespace-pre-wrap break-words">{r.body}</p>
              <p className="text-[11px] text-slate-400">
                <CornerDownRight className="inline h-3 w-3 mr-0.5" />
                <strong className="text-slate-600">{r.author_name}</strong>
                {r.author_organisation && <> · {r.author_organisation}</>} · {formatDateTime(r.created_at)}
              </p>
            </div>
          ))}
        </div>
      )}

      {error && (
        <p className="text-xs text-red-600 flex items-center gap-1">
          <AlertCircle className="h-3.5 w-3.5" /> {error}
        </p>
      )}

      <div className="flex items-center gap-2 flex-wrap pt-1">
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="h-7 px-2 text-xs text-slate-600"
          onClick={() => setReplyOpen((v) => !v)}
        >
          <CornerDownRight className="h-3.5 w-3.5 mr-1" /> Reageren
        </Button>

        {access.isInternal && (
          <div className="flex items-center gap-1.5 flex-wrap">
            <Input
              value={statusNote}
              onChange={(e) => setStatusNote(e.target.value)}
              placeholder="Toelichting (bijv. DCR-nummer)"
              className="h-7 text-xs w-48"
            />
            {(['open', 'in_behandeling', 'afgehandeld'] as CommentStatus[])
              .filter((s) => s !== comment.status)
              .map((s) => (
                <Button
                  key={s}
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  className="h-7 px-2 text-xs"
                  onClick={() => changeStatus(s)}
                >
                  → {STATUS_LABELS[s]}
                </Button>
              ))}
          </div>
        )}
      </div>

      {replyOpen && (
        <div className="space-y-2">
          <Textarea
            value={replyText}
            onChange={(e) => setReplyText(e.target.value)}
            placeholder="Typ je reactie..."
            className="text-sm min-h-[70px]"
            maxLength={5000}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setReplyOpen(false)}>
              Annuleren
            </Button>
            <Button type="button" size="sm" className="h-7 text-xs" disabled={busy || !replyText.trim()} onClick={sendReply}>
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Reactie plaatsen'}
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

/** Formulier voor een nieuwe opmerking. */
export function NewCommentForm({
  documentId,
  documentName,
  documentVersion,
  onCreated,
  autoFocus = false,
}: {
  documentId?: string | null
  documentName?: string | null
  documentVersion?: string | null
  onCreated: () => void
  autoFocus?: boolean
}) {
  const [category, setCategory] = useState<CommentCategory>('opmerking')
  const [sectionRef, setSectionRef] = useState('')
  const [body, setBody] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  const submit = async () => {
    setBusy(true)
    setError(null)
    setSaved(false)
    const res = await addComment({ documentId, documentName, documentVersion, category, sectionRef, body })
    setBusy(false)
    if (!res.success) {
      setError(res.error)
      return
    }
    setBody('')
    setSectionRef('')
    setSaved(true)
    onCreated()
  }

  return (
    <div className="space-y-2 rounded-xl border border-[#11A99A]/30 bg-[#11A99A]/5 p-3">
      <div className="grid grid-cols-2 gap-2">
        <label className="text-[11px] font-semibold text-slate-600 space-y-1">
          <span>Soort</span>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as CommentCategory)}
            className="w-full h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs"
          >
            <option value="opmerking">Opmerking</option>
            <option value="gap">GAP-bevinding</option>
            <option value="vraag">Vraag</option>
          </select>
        </label>
        <label className="text-[11px] font-semibold text-slate-600 space-y-1">
          <span>Paragraaf / norm (optioneel)</span>
          <Input
            value={sectionRef}
            onChange={(e) => setSectionRef(e.target.value)}
            placeholder="bijv. §3.1 of ISO 13485 §4.2.2"
            className="h-8 text-xs bg-white"
            maxLength={200}
          />
        </label>
      </div>
      <Textarea
        value={body}
        onChange={(e) => {
          setBody(e.target.value)
          setSaved(false)
        }}
        placeholder="Beschrijf je opmerking, bevinding of vraag..."
        className="text-sm min-h-[90px] bg-white"
        maxLength={5000}
        autoFocus={autoFocus}
      />
      {error && (
        <p className="text-xs text-red-600 flex items-center gap-1">
          <AlertCircle className="h-3.5 w-3.5" /> {error}
        </p>
      )}
      {saved && (
        <p className="text-xs text-emerald-700 flex items-center gap-1">
          <CheckCircle2 className="h-3.5 w-3.5" /> Opmerking opgeslagen. Vitality Companion ziet deze direct.
        </p>
      )}
      <div className="flex justify-end">
        <Button
          type="button"
          size="sm"
          onClick={submit}
          disabled={busy || !body.trim()}
          className="h-8 bg-[#1C4070] hover:bg-[#11A99A] text-white font-bold"
        >
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" /> : <Send className="h-3.5 w-3.5 mr-1.5" />}
          Opmerking plaatsen
        </Button>
      </div>
    </div>
  )
}

/** Groepeert een lijst opmerkingen in hoofdopmerkingen + reacties. */
export function groupThreads(comments: DocumentComment[]) {
  const roots = comments.filter((c) => !c.parent_id)
  const byParent = new Map<string, DocumentComment[]>()
  for (const c of comments) {
    if (c.parent_id) {
      const list = byParent.get(c.parent_id) || []
      list.push(c)
      byParent.set(c.parent_id, list)
    }
  }
  // Nieuwste hoofdopmerking bovenaan
  roots.sort((a, b) => b.created_at.localeCompare(a.created_at))
  return { roots, byParent }
}

/** Paneel met opmerkingen van één document (gebruikt in editor en verkenner). */
export function CommentsPanel({
  documentId,
  documentName,
  documentVersion,
  access,
  onClose,
  onCountChange,
  className,
}: {
  documentId: string
  documentName: string
  documentVersion?: string
  access: MyAccess
  onClose?: () => void
  onCountChange?: (openCount: number) => void
  className?: string
}) {
  const [comments, setComments] = useState<DocumentComment[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const data = await listComments({ documentId })
      setComments(data)
      setError(null)
      onCountChange?.(data.filter((c) => !c.parent_id && c.status !== 'afgehandeld').length)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }, [documentId, onCountChange])

  useEffect(() => {
    // Asynchroon laden; state wordt pas na de fetch gezet
    void Promise.resolve().then(load)
  }, [load])

  const { roots, byParent } = useMemo(() => groupThreads(comments), [comments])

  return (
    <div className={cn('flex flex-col h-full bg-slate-50', className)}>
      <div className="p-4 border-b bg-white flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <MessageSquare className="h-4 w-4 text-[#11A99A]" />
            <h3 className="font-bold text-xs uppercase tracking-wider text-slate-800">
              Opmerkingen ({roots.length})
            </h3>
          </div>
          <p className="text-[11px] text-slate-500 mt-1 leading-snug">
            {access.isAuditor
              ? 'Plaats hier je opmerkingen, GAP-bevindingen of vragen over dit document. Vitality Companion handelt ze af en zet de status bij.'
              : 'Opmerkingen van reviewers en auditors. Zet de status op “afgehandeld” zodra de wijziging via een DCR is verwerkt.'}
          </p>
        </div>
        {onClose && (
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-700" title="Sluiten">
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-3 custom-scrollbar">
        <NewCommentForm
          documentId={documentId}
          documentName={documentName}
          documentVersion={documentVersion}
          onCreated={load}
        />

        {loading ? (
          <div className="flex items-center justify-center py-8 text-slate-400">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
        ) : error ? (
          <p className="text-xs text-red-600">{error}</p>
        ) : roots.length === 0 ? (
          <p className="text-xs text-slate-400 text-center py-6">Nog geen opmerkingen bij dit document.</p>
        ) : (
          roots.map((c) => (
            <CommentThread key={c.id} comment={c} replies={byParent.get(c.id) || []} access={access} onChanged={load} />
          ))
        )}
      </div>
    </div>
  )
}
