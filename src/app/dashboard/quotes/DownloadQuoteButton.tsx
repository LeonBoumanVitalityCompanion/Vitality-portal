'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { PDFDownloadLink } from '@react-pdf/renderer'
import { QuoteTemplate } from './QuoteTemplate'
import { getQuoteDetails } from './actions'
import { FileDown, Loader2 } from 'lucide-react'

export function DownloadQuoteButton({ quoteId }: { quoteId: string }) {
  const [quote, setQuote] = useState<any>(null)
  const [isLoading, setIsLoading] = useState(false)

  const prepareDownload = async () => {
    setIsLoading(true)
    try {
      const data = await getQuoteDetails(quoteId)
      setQuote(data)
    } catch (error) {
      console.error(error)
      alert('Fout bij het ophalen van offertegegevens')
    } finally {
      setIsLoading(false)
    }
  }

  if (isLoading) {
    return (
      <Button variant="outline" size="sm" disabled>
        {/* <Loader2 className="h-4 w-4 animate-spin mr-2" /> Laden... */}
        Laden...
      </Button>
    )
  }

  if (quote) {
    return (
      <PDFDownloadLink
        document={<QuoteTemplate quote={quote} />}
        fileName={`Offerte-${quote.quote_number}.pdf`}
      >
        {({ loading }) => (
          <Button variant="outline" size="sm">
            {loading ? 'Genereren...' : 'Download PDF'}
          </Button>
        )}
      </PDFDownloadLink>
    )
  }

  return (
    <Button variant="outline" size="sm" onClick={prepareDownload}>
      PDF Voorbereiden
    </Button>
  )
}
