'use client'

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'
import { DownloadInvoiceButton } from './DownloadInvoiceButton'
import { Button } from '@/components/ui/button'
import { Mail, RefreshCcw, Check } from 'lucide-react'
import { sendInvoiceEmail } from './actions'
import { useState } from 'react'

import { Pencil } from 'lucide-react'
import { InvoiceModal } from './InvoiceModal'

import { Input } from '@/components/ui/input'
import { Search } from 'lucide-react'

export function InvoiceList({ invoices, customers }: { invoices: any[], customers: any[] }) {
  const [loadingId, setLoadingId] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')

  if (!invoices || invoices.length === 0) {
    return <div className="text-center py-10 text-muted-foreground">Geen facturen gevonden.</div>
  }

  const filteredInvoices = invoices.filter(inv => {
    const customerName = (inv.customers?.company || inv.customers?.name || '').toLowerCase()
    const invoiceNumber = (inv.invoice_number || '').toLowerCase()
    const query = searchQuery.toLowerCase()
    return customerName.includes(query) || invoiceNumber.includes(query)
  })

  const handleSendEmail = async (id: string) => {
    setLoadingId(id)
    try {
      await sendInvoiceEmail(id)
    } catch (error: any) {
      console.error('Error sending email:', error)
      const errorMsg = error.message || 'Onbekende fout'
      if (errorMsg.includes('sent_at')) {
        alert('Database fout: De kolom "sent_at" ontbreekt nog. Run de SQL code in Supabase.')
      } else {
        alert(`Fout bij verzenden: ${errorMsg}`)
      }
    } finally {
      setLoadingId(null)
    }
  }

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
          {filteredInvoices.length} {filteredInvoices.length === 1 ? 'factuur' : 'facturen'} gevonden
        </div>
      </div>
      
      <div className="rounded-md border bg-white shadow-sm overflow-hidden mx-4 mb-4">
        <Table>
          <TableHeader className="bg-slate-50/50">
            <TableRow>
              <TableHead className="w-[120px]">Nummer</TableHead>
              <TableHead>Klant</TableHead>
              <TableHead>Datum</TableHead>
              <TableHead>Totaal (incl. BTW)</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actie</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredInvoices.map((inv) => (
            <TableRow key={inv.id} className="hover:bg-slate-50/50 transition-colors">
              <TableCell className="font-bold text-slate-700">{inv.invoice_number}</TableCell>
              <TableCell>
                <div className="flex flex-col">
                  <span className="font-bold text-slate-900">{inv.customers?.company || inv.customers?.name}</span>
                  <span className="text-[10px] text-muted-foreground">{inv.customers?.name}</span>
                </div>
              </TableCell>
              <TableCell className="text-slate-600">{new Date(inv.date).toLocaleDateString('nl-NL')}</TableCell>
              <TableCell className="font-bold text-primary">
                € {Number(inv.total_amount_incl_vat).toFixed(2)}
              </TableCell>
              <TableCell>
                <div className="flex flex-col gap-2 py-1">
                  {/* Status Badge - Alleen tonen als het niet 'sent' is, of als het 'paid' is */}
                  {inv.status === 'paid' && (
                    <Badge variant="success" className="w-fit px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider mb-1">
                      BETAALD
                    </Badge>
                  )}
                  
                  {/* Actie-sectie op basis van verzendstatus en e-mailadres */}
                  <div className="flex flex-col gap-2">
                    {inv.sent_at ? (
                      <div className="flex flex-col gap-1.5 p-2 bg-slate-50 rounded-xl border border-slate-100 w-fit">
                        <div className="flex items-center gap-1.5 text-[#1C4070]">
                          <Check className="h-4 w-4" />
                          <span className="text-sm font-bold">
                            Verzonden op {new Date(inv.sent_at).toLocaleDateString('nl-NL')}
                          </span>
                        </div>
                        <Button 
                          variant="link" 
                          size="sm" 
                          className="h-auto p-0 text-slate-500 hover:text-slate-700 gap-1.5 font-bold justify-start text-xs"
                          onClick={() => handleSendEmail(inv.id)}
                          disabled={loadingId === inv.id}
                        >
                          {loadingId === inv.id ? <RefreshCcw className="h-3.5 w-3.5 animate-spin" /> : <RefreshCcw className="h-3.5 w-3.5" />}
                          Opnieuw verzenden
                        </Button>
                      </div>
                    ) : (
                      <>
                        {inv.customers?.email ? (
                          <Button 
                            variant="default" 
                            size="sm" 
                            className="h-9 px-4 text-xs bg-primary text-white hover:bg-primary/90 transition-all duration-200 gap-2 font-bold rounded-xl shadow-md w-fit"
                            onClick={() => handleSendEmail(inv.id)}
                            disabled={loadingId === inv.id}
                          >
                            {loadingId === inv.id ? <RefreshCcw className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />}
                            Via e-mail verzenden
                          </Button>
                        ) : (
                          <span className="text-xs text-amber-700 font-bold italic bg-amber-50 px-3 py-1.5 rounded-lg w-fit border border-amber-200">
                            E-mail niet bekend
                          </span>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </TableCell>
              <TableCell className="text-right">
                <div className="flex items-center justify-end gap-2">
                  <InvoiceModal 
                    customers={customers} 
                    invoiceToEdit={inv} 
                  />
                  <DownloadInvoiceButton invoiceId={inv.id} />
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  </div>
)
}

// Helper voor cn (omdat ik hem niet bovenaan zie geïmporteerd maar hij wel in lib/utils zit)
import { cn } from '@/lib/utils'
