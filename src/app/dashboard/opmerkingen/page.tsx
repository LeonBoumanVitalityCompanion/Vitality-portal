import { OpmerkingenOverzicht } from './OpmerkingenOverzicht'

export default function OpmerkingenPage() {
  return (
    <div className="flex-1 p-4 md:p-8 space-y-4 bg-slate-50 min-h-full">
      <div>
        <h2 className="text-3xl font-bold tracking-tight text-[#1C4070]">Opmerkingen</h2>
        <p className="text-muted-foreground">
          Alle opmerkingen, GAP-bevindingen en vragen bij de MDR/QMS-documenten op één plek.
        </p>
      </div>
      <OpmerkingenOverzicht />
    </div>
  )
}
