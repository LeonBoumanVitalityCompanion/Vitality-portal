'use client'

import { useState } from 'react'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'
import { DownloadQuoteButton } from './DownloadQuoteButton'
import { Input } from '@/components/ui/input'
import { Search } from 'lucide-react'

export function QuoteList({ quotes }: { quotes: any[] }) {
  const [searchQuery, setSearchQuery] = useState('')

  if (!quotes || quotes.length === 0) {
    return <div className="text-center py-10 text-muted-foreground">Geen offertes gevonden.</div>
  }

  const filteredQuotes = quotes.filter(q => {
    const customerName = (q.customers?.company || q.customers?.name || '').toLowerCase()
    const quoteNumber = (q.quote_number || '').toLowerCase()
    const query = searchQuery.toLowerCase()
    return customerName.includes(query) || quoteNumber.includes(query)
  })

  return (
    <div className="space-y-4">
      <div className="px-4 py-3 bg-slate-50/50 border-b flex items-center gap-2">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <Input 
            placeholder="Zoek op nummer of klant..." 
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9 bg-white border-slate-200 h-9 text-sm rounded-lg"
          />
        </div>
        <div className="text-xs text-slate-500 font-medium">
          {filteredQuotes.length} {filteredQuotes.length === 1 ? 'offerte' : 'offertes'} gevonden
        </div>
      </div>

      <div className="rounded-md border bg-white shadow-sm overflow-hidden mx-4 mb-4">
        <Table>
          <TableHeader className="bg-slate-50/50">
            <TableRow>
              <TableHead>Nummer</TableHead>
              <TableHead>Klant</TableHead>
              <TableHead>Datum</TableHead>
              <TableHead>Totaal</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actie</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredQuotes.map((q) => (
              <TableRow key={q.id} className="hover:bg-slate-50/50 transition-colors">
                <TableCell className="font-bold text-slate-700">{q.quote_number}</TableCell>
                <TableCell>
                  <div className="flex flex-col">
                    <span className="font-bold text-slate-900">{q.customers?.company || q.customers?.name}</span>
                    <span className="text-[10px] text-muted-foreground">{q.customers?.name}</span>
                  </div>
                </TableCell>
                <TableCell className="text-slate-600">{new Date(q.date).toLocaleDateString('nl-NL')}</TableCell>
                <TableCell className="font-bold text-primary">
                  € {Number(q.total_amount_incl_vat).toFixed(2)}
                </TableCell>
                <TableCell>
                  <Badge variant={q.status === 'accepted' ? 'success' : 'outline'} className="uppercase text-[10px] font-bold tracking-wider">
                    {q.status}
                  </Badge>
                </TableCell>
                <TableCell className="text-right">
                  <DownloadQuoteButton quoteId={q.id} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}
