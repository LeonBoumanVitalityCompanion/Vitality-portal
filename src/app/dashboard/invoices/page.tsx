import { getInvoices, getNextInvoiceNumber } from './actions'
export const dynamic = 'force-dynamic'
import { getCustomers } from '../sales/actions'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { InvoiceModal } from './InvoiceModal'
import { InvoiceList } from './InvoiceList'
import { Suspense } from 'react'

export default async function InvoicesPage() {
  const invoices = await getInvoices()
  const customers = await getCustomers()
  const nextNumber = await getNextInvoiceNumber()

  return (
    <Suspense fallback={<div className="p-8 text-center">Laden...</div>}>
      <div className="flex-1 space-y-4 p-4 pt-6 md:p-8 flex flex-col h-full overflow-hidden">
        <div className="flex items-center justify-between space-y-2">
          <div>
            <h2 className="text-3xl font-bold tracking-tight">Facturatie</h2>
            <p className="text-muted-foreground">
              Beheer facturen en genereer PDF documenten voor klanten.
            </p>
          </div>
          <div className="flex items-center space-x-2">
            <InvoiceModal customers={customers} nextNumber={nextNumber} />
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-7 h-full">
          <Card className="col-span-7">
            <CardHeader>
              <CardTitle>Overzicht Facturen</CardTitle>
              <CardDescription>
                Totaal: {invoices.length} facturen gegenereerd.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <InvoiceList invoices={invoices} customers={customers} />
            </CardContent>
          </Card>
        </div>
      </div>
    </Suspense>
  )
}
