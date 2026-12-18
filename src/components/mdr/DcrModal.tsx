'use client'

import { useState } from 'react'
import { 
  X, GitPullRequest, AlertCircle, Loader2, 
  ArrowRight, ShieldAlert, Sparkles 
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { 
  DocumentControlMetadata, 
  submitDcr 
} from '@/app/dashboard/documents/actions'
import { cn } from '@/lib/utils'

interface DcrModalProps {
  documentId: string
  documentName: string
  control: DocumentControlMetadata
  currentUserEmail?: string
  onClose: () => void
  onDcrSuccess: (updated: DocumentControlMetadata) => void
}

export function DcrModal({
  documentId,
  documentName,
  control,
  currentUserEmail,
  onClose,
  onDcrSuccess
}: DcrModalProps) {
  const [requesterName, setRequesterName] = useState<string>(() => {
    if (currentUserEmail?.includes('ronald')) return 'Ronald Menneken'
    if (currentUserEmail?.includes('kwetters')) return 'N. Kwetters'
    if (currentUserEmail?.includes('sack')) return 'Konrad Sack'
    return 'Leon Bouman'
  })
  
  const [changeType, setChangeType] = useState<'minor' | 'major'>('minor')
  const [reason, setReason] = useState<string>('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const currentVer = parseFloat(control.version) || 1.0
  const nextMinor = `${(Math.floor(currentVer * 10) + 1) / 10}`
  const nextMajor = `${Math.floor(currentVer) + 1}.0`
  const targetVersion = changeType === 'minor' ? nextMinor : nextMajor

  const handleSubmit = async () => {
    if (!reason.trim() || !requesterName.trim()) return
    setIsSubmitting(true)
    setErrorMsg(null)

    try {
      const res = await submitDcr(
        documentId,
        requesterName.trim(),
        reason.trim(),
        changeType
      )

      if (res.success) {
        onDcrSuccess(res.metadata)
        onClose()
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Fout bij aanmaken DCR')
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
            <div className="h-11 w-11 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600 shadow-xs">
              <GitPullRequest className="h-6 w-6" />
            </div>
            <div>
              <h3 className="font-bold text-lg text-slate-800">
                Document Change Request (DCR)
              </h3>
              <p className="text-xs text-slate-500">
                Gecontroleerd Wijzigingsbeheer &bull; ISO 13485:2016 par. 4.2.4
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

        {/* Current Document Summary */}
        <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center justify-between">
          <div className="min-w-0 pr-2">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">Document</span>
            <h4 className="font-bold text-sm text-slate-800 truncate" title={documentName}>
              {documentName}
            </h4>
          </div>
          <div className="shrink-0 text-right">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">Huidige Versie</span>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-200 text-slate-800 font-mono text-xs font-bold">
              v{control.version} (RELEASED)
            </div>
          </div>
        </div>

        {/* Type of Change Selection */}
        <div className="space-y-2">
          <label className="text-xs font-bold uppercase tracking-wider text-slate-600">
            Type Wijziging & Doelversie
          </label>
          <div className="grid grid-cols-2 gap-3">
            <div 
              onClick={() => setChangeType('minor')}
              className={cn(
                "p-3.5 rounded-2xl border cursor-pointer transition-all space-y-1",
                changeType === 'minor' 
                  ? "bg-blue-50/70 border-blue-500 ring-2 ring-blue-500/20 shadow-xs" 
                  : "bg-slate-50 hover:bg-slate-100/70 border-slate-200"
              )}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800">Mineur (➔ v{nextMinor})</span>
                <span className="h-2 w-2 rounded-full bg-blue-500" />
              </div>
              <p className="text-[11px] text-slate-500 leading-tight">
                Tekstuele verduidelijking, typfouten of kleine procesoptimalisatie.
              </p>
            </div>

            <div 
              onClick={() => setChangeType('major')}
              className={cn(
                "p-3.5 rounded-2xl border cursor-pointer transition-all space-y-1",
                changeType === 'major' 
                  ? "bg-amber-50/70 border-amber-500 ring-2 ring-amber-500/20 shadow-xs" 
                  : "bg-slate-50 hover:bg-slate-100/70 border-slate-200"
              )}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800">Majeur (➔ v{nextMajor})</span>
                <span className="h-2 w-2 rounded-full bg-amber-500" />
              </div>
              <p className="text-[11px] text-slate-500 leading-tight">
                Productspecificaties, veiligheidseisen of risicoprofiel aanpassingen.
              </p>
            </div>
          </div>
        </div>

        {/* Requester & Reason Form */}
        <div className="space-y-3">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-600">Aanvrager</label>
            <Input
              value={requesterName}
              onChange={(e) => setRequesterName(e.target.value)}
              placeholder="Bijv. Ronald Menneken"
              className="h-9 text-xs rounded-xl bg-slate-50"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-600">
              Reden en rechtvaardiging van de wijziging <span className="text-red-500">*</span>
            </label>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Beschrijf waarom deze wijziging nodig is en welke norm/proceseis dit raakt..."
              rows={3}
              className="w-full p-3 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
            />
          </div>
        </div>

        {/* Regulatory Audit Alert */}
        <div className="p-3 bg-amber-50/60 rounded-2xl border border-amber-200/80 flex items-center gap-3">
          <ShieldAlert className="h-5 w-5 text-amber-600 shrink-0" />
          <div className="text-[11px] text-amber-800 leading-tight">
            De huidige v{control.version} blijft officieel geldig totdat de nieuwe conceptversie (v{targetVersion}) opnieuw formeel wordt goedgekeurd.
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
            className="rounded-xl h-10 text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white shadow-lg shadow-amber-600/20 cursor-pointer disabled:opacity-50"
            disabled={!reason.trim() || !requesterName.trim() || isSubmitting}
            onClick={handleSubmit}
          >
            {isSubmitting ? (
              <Loader2 className="h-4 w-4 animate-spin mr-2" />
            ) : (
              <GitPullRequest className="h-4 w-4 mr-2" />
            )}
            DCR Aanmaken & Wijzigingsconcept Openen
          </Button>
        </div>
      </div>
    </div>
  )
}
