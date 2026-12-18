import { Suspense } from 'react'
import { FileManager } from './FileManager'

export default function DocumentsPage() {
  return (
    <div className="flex-1 flex flex-col h-full p-4 md:p-8 space-y-4 overflow-hidden bg-slate-50">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-bold tracking-tight">Documenten</h2>
          <p className="text-muted-foreground">
            Beheer al je bestanden en mappen veilig op één plek.
          </p>
        </div>
      </div>
      
      <Suspense fallback={<div>Laden...</div>}>
        <FileManager />
      </Suspense>
    </div>
  )
}
