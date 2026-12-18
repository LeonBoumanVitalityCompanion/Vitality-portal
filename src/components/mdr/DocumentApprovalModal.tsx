'use client'

import { useState } from 'react'
import { 
  X, CheckCircle2, ShieldCheck, Award, AlertCircle, 
  Loader2, KeyRound
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { 
  DocumentControlMetadata, 
  approveAndReleaseDocument 
} from '@/app/dashboard/documents/actions'

interface DocumentApprovalModalProps {
  documentId: string
  documentName: string
  control: DocumentControlMetadata
  currentUserEmail?: string
  onClose: () => void
  onApprovalSuccess: (updated: DocumentControlMetadata) => void
}

export function DocumentApprovalModal({
  documentId,
  documentName,
  control,
  currentUserEmail,
  onClose,
  onApprovalSuccess
}: DocumentApprovalModalProps) {
  const [approverName, setApproverName] = useState<string>(() => {
    if (currentUserEmail?.includes('ronald')) return 'Ronald Menneken'
    if (currentUserEmail?.includes('kwetters')) return 'N. Kwetters'
    if (currentUserEmail?.includes('sack')) return 'Konrad Sack'
    return 'Leon Bouman'
  })
  
  const [approverRole, setApproverRole] = useState<string>('QA Manager / PRRC')
  const [approverEmail, setApproverEmail] = useState<string>(currentUserEmail || 'l.bouman@vitalitycompanion.com')
  const [notes, setNotes] = useState<string>('Voldoet aan alle MDR 2017/745 en ISO 13485:2016 vereisten.')
  
  // Compliance Checklist
  const [checkStructure, setCheckStructure] = useState(true)
  const [checkPlaceholders, setCheckPlaceholders] = useState(true)
  const [checkRisk, setCheckRisk] = useState(true)
  const [checkAuthority, setCheckAuthority] = useState(true)

  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const allChecked = checkStructure && checkPlaceholders && checkRisk && checkAuthority && !!approverName.trim()

  const targetVersion = control.activeDcr?.targetVersion || '1.0'

  const handleApprove = async () => {
    if (!allChecked) return
    setIsSubmitting(true)
    setErrorMsg(null)

    try {
      const res = await approveAndReleaseDocument(
        documentId,
        approverName.trim(),
        approverRole,
        approverEmail.trim(),
        notes.trim()
      )

      if (res.success) {
        onApprovalSuccess(res.metadata)
        onClose()
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Fout bij goedkeuren')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200 select-none">
      <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-2xl border border-slate-200 w-full max-w-xl space-y-6 animate-in zoom-in-95 duration-200">
        
        {/* Header */}
        <div className="flex items-center justify-between border-b pb-4">
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600 shadow-xs">
              <Award className="h-6 w-6" />
            </div>
            <div>
              <h3 className="font-bold text-lg text-slate-800">
                Officiële Goedkeuring & Vrijgave
              </h3>
              <p className="text-xs text-slate-500">
                MDR 2017/745 Annex II &bull; ISO 13485:2016 par. 4.2.4
              </p>
            </div>
          </div>
          <Button 
            variant="ghost" 
            size="icon" 
            className="h-8 w-8 rounded-full text-slate-400 hover:text-slate-700"
            onClick={() => !isSubmitting && onClose()}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        {/* Target Version & Doc Card */}
        <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center justify-between">
          <div className="min-w-0 pr-2">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">Document</span>
            <h4 className="font-bold text-sm text-slate-800 truncate" title={documentName}>
              {documentName}
            </h4>
          </div>
          <div className="shrink-0 text-right">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">Nieuwe Status</span>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-100/80 text-emerald-800 border border-emerald-300 font-mono text-xs font-extrabold">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              RELEASED (v{targetVersion})
            </div>
          </div>
        </div>

        {/* Verification Checklist */}
        <div className="space-y-2.5">
          <label className="text-xs font-bold uppercase tracking-wider text-slate-600">
            MDR Verificatie Checklist
          </label>
          <div className="space-y-2 text-xs text-slate-700">
            <label className="flex items-center gap-2.5 p-2 rounded-xl bg-slate-50 hover:bg-slate-100/80 cursor-pointer border border-slate-100 transition-colors">
              <input 
                type="checkbox" 
                checked={checkStructure} 
                onChange={(e) => setCheckStructure(e.target.checked)} 
                className="rounded text-emerald-600 h-4 w-4 focus:ring-emerald-500"
              />
              <span>Alle vereiste hoofdstukken en normverwijzingen zijn gecontroleerd</span>
            </label>

            <label className="flex items-center gap-2.5 p-2 rounded-xl bg-slate-50 hover:bg-slate-100/80 cursor-pointer border border-slate-100 transition-colors">
              <input 
                type="checkbox" 
                checked={checkPlaceholders} 
                onChange={(e) => setCheckPlaceholders(e.target.checked)} 
                className="rounded text-emerald-600 h-4 w-4 focus:ring-emerald-500"
              />
              <span>Geen openstaande concept-notities of <code>[AANVULLEN]</code> placeholders</span>
            </label>

            <label className="flex items-center gap-2.5 p-2 rounded-xl bg-slate-50 hover:bg-slate-100/80 cursor-pointer border border-slate-100 transition-colors">
              <input 
                type="checkbox" 
                checked={checkRisk} 
                onChange={(e) => setCheckRisk(e.target.checked)} 
                className="rounded text-emerald-600 h-4 w-4 focus:ring-emerald-500"
              />
              <span>Risicobeheer & traceerbaarheid zijn geverifieerd (ISO 14971)</span>
            </label>

            <label className="flex items-center gap-2.5 p-2 rounded-xl bg-slate-50 hover:bg-slate-100/80 cursor-pointer border border-slate-100 transition-colors">
              <input 
                type="checkbox" 
                checked={checkAuthority} 
                onChange={(e) => setCheckAuthority(e.target.checked)} 
                className="rounded text-emerald-600 h-4 w-4 focus:ring-emerald-500"
              />
              <span>Gemachtigd tot formele vrijgave conform QMS autorisatiematrix</span>
            </label>
          </div>
        </div>

        {/* Approver Sign-off Form */}
        <div className="space-y-3 pt-2 border-t">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-600">Naam Ondertekenaar</label>
              <Input
                value={approverName}
                onChange={(e) => setApproverName(e.target.value)}
                placeholder="Bijv. Leon Bouman"
                className="h-9 text-xs rounded-xl bg-slate-50"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-600">Rol / Functie</label>
              <select
                value={approverRole}
                onChange={(e) => setApproverRole(e.target.value)}
                className="w-full h-9 text-xs rounded-xl bg-slate-50 border border-slate-200 px-3 text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="QA Manager / PRRC">QA Manager / PRRC</option>
                <option value="Chief Executive Officer (CEO)">Chief Executive Officer (CEO)</option>
                <option value="Lead Medical Device Engineer">Lead Medical Device Engineer</option>
                <option value="Regulatory Affairs Officer">Regulatory Affairs Officer</option>
                <option value="Quality Control Lead">Quality Control Lead</option>
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-600">Goedkeuringsnotitie</label>
            <Input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optionele toelichting..."
              className="h-9 text-xs rounded-xl bg-slate-50"
            />
          </div>
        </div>

        {/* Digital Signature Security Stamp preview */}
        <div className="p-3 bg-emerald-50/60 rounded-2xl border border-emerald-200/80 flex items-center gap-3">
          <KeyRound className="h-5 w-5 text-emerald-600 shrink-0" />
          <div className="text-[11px] text-emerald-800 leading-tight">
            <strong>Digitale MDR Handtekening:</strong> Bij vrijgave genereert het systeem een cryptografische SHA-256 stempel en wordt het document vergrendeld voor verdere directe bewerkingen.
          </div>
        </div>

        {errorMsg && (
          <div className="p-3 bg-red-50 text-red-600 rounded-xl text-xs flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex justify-end gap-2 pt-2 border-t">
          <Button
            variant="outline"
            className="rounded-xl h-10 text-xs font-medium"
            onClick={onClose}
            disabled={isSubmitting}
          >
            Annuleren
          </Button>
          <Button
            variant="default"
            className="rounded-xl h-10 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-lg shadow-emerald-600/20 cursor-pointer disabled:opacity-50"
            disabled={!allChecked || isSubmitting}
            onClick={handleApprove}
          >
            {isSubmitting ? (
              <Loader2 className="h-4 w-4 animate-spin mr-2" />
            ) : (
              <CheckCircle2 className="h-4 w-4 mr-2" />
            )}
            Document Vrijgeven naar v{targetVersion} (Officieel)
          </Button>
        </div>
      </div>
    </div>
  )
}
