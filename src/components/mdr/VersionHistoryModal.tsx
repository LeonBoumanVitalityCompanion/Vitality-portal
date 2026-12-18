'use client'

import { 
  X, History, CheckCircle2, FileText, KeyRound, 
  Download, Clock, ShieldCheck, User 
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DocumentControlMetadata } from '@/app/dashboard/documents/actions'
import { cn } from '@/lib/utils'

interface VersionHistoryModalProps {
  documentName: string
  control: DocumentControlMetadata
  onClose: () => void
}

export function VersionHistoryModal({
  documentName,
  control,
  onClose
}: VersionHistoryModalProps) {
  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200 select-none">
      <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[88vh] flex flex-col space-y-6 animate-in zoom-in-95 duration-200 select-text">
        
        {/* Header */}
        <div className="flex items-center justify-between border-b pb-4 shrink-0">
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-2xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600 shadow-xs">
              <History className="h-6 w-6" />
            </div>
            <div>
              <h3 className="font-bold text-lg text-slate-800">
                Versiegeschiedenis & Audit Trail
              </h3>
              <p className="text-xs text-slate-500">
                10-Jaar MDR Bewaarplicht &bull; ISO 13485:2016 par. 4.2.4 / 4.2.5
              </p>
            </div>
          </div>
          <Button 
            variant="ghost" 
            size="icon" 
            className="h-8 w-8 rounded-full text-slate-400 hover:text-slate-700"
            onClick={onClose}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        {/* Document Banner */}
        <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center justify-between shrink-0">
          <div className="min-w-0 pr-3">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">Document</span>
            <h4 className="font-bold text-sm text-slate-800 truncate" title={documentName}>
              {documentName}
            </h4>
          </div>
          <div className="shrink-0 text-right">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">Actuele Versie</span>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-100 text-blue-800 font-mono text-xs font-bold">
              v{control.version} ({control.status.toUpperCase()})
            </div>
          </div>
        </div>

        {/* Timeline list */}
        <div className="flex-1 overflow-y-auto pr-1 space-y-4">
          {control.history && control.history.length > 0 ? (
            control.history.map((entry, idx) => {
              const isReleased = entry.status === 'released'
              const isInReview = entry.status === 'in_review'
              const isDcr = entry.status === 'dcr_pending'

              return (
                <div 
                  key={idx} 
                  className={cn(
                    "p-4 rounded-2xl border transition-all space-y-2 relative overflow-hidden",
                    idx === 0 
                      ? "bg-slate-50/90 border-blue-200 ring-1 ring-blue-400/30" 
                      : "bg-white border-slate-200/80"
                  )}
                >
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div className="flex items-center gap-2">
                      <span className={cn(
                        "text-xs font-mono font-extrabold px-2 py-0.5 rounded border",
                        isReleased 
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200" 
                          : isInReview
                          ? "bg-blue-50 text-blue-700 border-blue-200"
                          : isDcr
                          ? "bg-amber-50 text-amber-700 border-amber-200"
                          : "bg-slate-100 text-slate-700 border-slate-200"
                      )}>
                        v{entry.version}
                      </span>
                      <span className="text-xs font-bold text-slate-800">
                        {isReleased ? '🟢 Officieel Vrijgegeven' : isInReview ? '🔵 Ingediend ter Review' : isDcr ? '🟠 Wijzigingsaanvraag (DCR)' : '🟡 Concept / Aanpassing'}
                      </span>
                    </div>

                    <div className="flex items-center gap-1 text-[11px] text-slate-400 font-medium">
                      <Clock className="h-3.5 w-3.5" />
                      <span>{new Date(entry.updatedAt).toLocaleString('nl-NL')}</span>
                    </div>
                  </div>

                  <p className="text-xs text-slate-600 leading-relaxed">
                    {entry.changeReason || 'Geen toelichting opgegeven'}
                  </p>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-[11px] text-slate-500">
                    <div className="flex items-center gap-1.5">
                      <User className="h-3.5 w-3.5 text-slate-400" />
                      <span>Auteur / Verwerker: <strong>{entry.updatedBy}</strong></span>
                    </div>

                    {entry.signature && (
                      <div className="flex items-center gap-1 text-emerald-700 font-mono text-[10px] font-bold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                        <KeyRound className="h-3 w-3" />
                        <span>{entry.signature.signatureHash}</span>
                      </div>
                    )}
                  </div>
                </div>
              )
            })
          ) : (
            <div className="text-center py-8 text-slate-400 text-xs">
              Geen audit entries geregistreerd.
            </div>
          )}
        </div>

        {/* Footer info */}
        <div className="p-4 border-t bg-slate-50 rounded-2xl flex items-center justify-between shrink-0 text-xs">
          <div className="flex items-center gap-2 text-slate-600">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            <span>Alle versies worden cryptografisch gelogd en gearchiveerd.</span>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={onClose}
            className="rounded-xl font-medium text-xs h-8"
          >
            Sluiten
          </Button>
        </div>
      </div>
    </div>
  )
}
