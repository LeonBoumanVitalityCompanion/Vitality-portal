'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Download, Loader2, MessageSquare, Search, FolderOpen } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import {
  CommentThread,
  NewCommentForm,
  groupThreads,
  STATUS_LABELS,
  CATEGORY_LABELS,
} from '@/components/mdr/CommentsPanel'
import {
  getMyAccess,
  listComments,
  type CommentStatus,
  type DocumentComment,
  type MyAccess,
} from './actions'

type StatusFilter = 'alle' | CommentStatus

function csvEscape(value: string | null | undefined) {
  const v = (value ?? '').replace(/\r?\n/g, ' ')
  return /[";,]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v
}

export function OpmerkingenOverzicht() {
  const [access, setAccess] = useState<MyAccess | null>(null)
  const [comments, setComments] = useState<DocumentComment[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('alle')
  const [search, setSearch] = useState('')
  const [showGeneralForm, setShowGeneralForm] = useState(false)

  const load = useCallback(async () => {
    try {
      const [a, data] = await Promise.all([getMyAccess(), listComments()])
      setAccess(a)
      setComments(data)
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void Promise.resolve().then(load)
  }, [load])

  const { roots, byParent } = useMemo(() => groupThreads(comments), [comments])

  const counts = useMemo(() => {
    const c: Record<StatusFilter, number> = { alle: roots.length, open: 0, in_behandeling: 0, afgehandeld: 0 }
    for (const r of roots) c[r.status]++
    return c
  }, [roots])

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase()
    return roots.filter((r) => {
      if (statusFilter !== 'alle' && r.status !== statusFilter) return false
      if (!q) return true
      return [r.body, r.document_name, r.section_ref, r.author_name].some((v) => (v || '').toLowerCase().includes(q))
    })
  }, [roots, statusFilter, search])

  const exportCsv = () => {
    const header = ['Datum', 'Document', 'Versie', 'Soort', 'Paragraaf/norm', 'Opmerking', 'Auteur', 'Organisatie', 'Status', 'Toelichting status', 'Status gewijzigd door', 'Aantal reacties']
    const rows = visible.map((r) => [
      new Date(r.created_at).toLocaleString('nl-NL'),
      r.document_name || 'Algemeen',
      r.document_version || '',
      CATEGORY_LABELS[r.category],
      r.section_ref || '',
      r.body,
      r.author_name || '',
      r.author_organisation || '',
      STATUS_LABELS[r.status],
      r.status_note || '',
      r.status_changed_by || '',
      String((byParent.get(r.id) || []).length),
    ])
    const csv = '\uFEFF' + [header, ...rows].map((row) => row.map(csvEscape).join(';')).join('\r\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `Opmerkingen_QMS_${new Date().toISOString().split('T')[0]}.csv`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20 text-slate-400">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    )
  }

  if (error || !access) {
    return <p className="text-sm text-red-600">{error || 'Kon je gegevens niet laden.'}</p>
  }

  return (
    <div className="space-y-5">
      {/* Uitleg */}
      <div className="rounded-2xl border border-[#11A99A]/30 bg-white p-5 shadow-sm">
        <div className="flex items-start gap-3">
          <div className="h-10 w-10 rounded-xl bg-[#11A99A]/10 flex items-center justify-center shrink-0">
            <MessageSquare className="h-5 w-5 text-[#11A99A]" />
          </div>
          <div className="text-sm text-slate-600 space-y-1.5">
            <p className="font-bold text-[#1C4070]">Zo plaats je een opmerking</p>
            <ol className="list-decimal pl-5 space-y-0.5">
              <li>
                Ga naar <Link href="/dashboard/documents" className="text-[#11A99A] font-semibold underline">Documenten</Link> en open een document (dubbelklik of knop <strong>Lezen</strong>).
              </li>
              <li>Rechts naast het document staat het paneel <strong>Opmerkingen</strong>: kies de soort (opmerking, GAP-bevinding of vraag), vul eventueel de paragraaf of normeis in en plaats je tekst.</li>
              <li>Je kunt ook in de verkenner een document selecteren en op <strong>Opmerking plaatsen</strong> klikken.</li>
              <li>Een opmerking over het QMS als geheel? Gebruik hieronder <strong>Algemene opmerking</strong>.</li>
            </ol>
            <p className="text-xs text-slate-500">
              Alle opmerkingen worden met naam, datum en documentversie vastgelegd en kunnen niet worden gewijzigd of verwijderd (audit trail).
              {access.isInternal && ' Als medewerker zet je de status op “in behandeling” of “afgehandeld”, met een toelichting zoals het DCR-nummer.'}
            </p>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex items-center gap-2 flex-wrap">
        {(['alle', 'open', 'in_behandeling', 'afgehandeld'] as StatusFilter[]).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setStatusFilter(s)}
            className={cn(
              'h-8 px-3 rounded-lg text-xs font-semibold border transition-colors',
              statusFilter === s ? 'bg-[#1C4070] text-white border-[#1C4070]' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            )}
          >
            {s === 'alle' ? 'Alle' : STATUS_LABELS[s]} ({counts[s]})
          </button>
        ))}
        <div className="relative ml-auto">
          <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Zoeken in opmerkingen..."
            className="h-8 pl-8 text-xs w-60 bg-white"
          />
        </div>
        <Button type="button" variant="outline" size="sm" className="h-8 text-xs" onClick={exportCsv} disabled={visible.length === 0}>
          <Download className="h-3.5 w-3.5 mr-1.5" /> Exporteren (CSV)
        </Button>
        <Button
          type="button"
          size="sm"
          className="h-8 text-xs bg-[#1C4070] hover:bg-[#11A99A] text-white"
          onClick={() => setShowGeneralForm((v) => !v)}
        >
          <MessageSquare className="h-3.5 w-3.5 mr-1.5" /> Algemene opmerking
        </Button>
      </div>

      {showGeneralForm && (
        <div className="max-w-2xl">
          <NewCommentForm
            documentId={null}
            documentName={null}
            autoFocus
            onCreated={() => {
              setShowGeneralForm(false)
              load()
            }}
          />
        </div>
      )}

      {/* Lijst */}
      {visible.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-slate-400 text-sm">
          <FolderOpen className="h-8 w-8 mx-auto mb-2 text-slate-300" />
          Geen opmerkingen gevonden.
        </div>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {visible.map((c) => (
            <CommentThread
              key={c.id}
              comment={c}
              replies={byParent.get(c.id) || []}
              access={access}
              showDocument
              onChanged={load}
            />
          ))}
        </div>
      )}
    </div>
  )
}
