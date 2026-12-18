'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { pdf } from '@react-pdf/renderer'
import { InvoiceTemplate } from './InvoiceTemplate'
import { getInvoiceDetails } from './actions'
import { FileDown, Loader2 } from 'lucide-react'

export function DownloadInvoiceButton({ invoiceId }: { invoiceId: string }) {
  const [isGenerating, setIsGenerating] = useState(false)

  const handleDownload = async () => {
    setIsGenerating(true)
    try {
      const invoice = await getInvoiceDetails(invoiceId)
      const blob = await pdf(<InvoiceTemplate invoice={invoice} />).toBlob()
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `Factuur-${invoice.invoice_number}.pdf`
      link.click()
      URL.revokeObjectURL(url)
    } catch (error) {
      console.error(error)
      alert('Fout bij het genereren van de PDF')
    } finally {
      setIsGenerating(false)
    }
  }

  return (
    <Button 
      variant="outline" 
      size="sm" 
      onClick={handleDownload} 
      disabled={isGenerating}
      className="gap-2 font-bold rounded-xl border-slate-200 hover:bg-slate-50 transition-all shadow-sm"
    >
      {isGenerating ? (
        <>
          <Loader2 className="h-4 w-4 animate-spin" />
          Genereren...
        </>
      ) : (
        <>
          <FileDown className="h-4 w-4 text-primary" />
          Download PDF
        </>
      )}
    </Button>
  )
}
