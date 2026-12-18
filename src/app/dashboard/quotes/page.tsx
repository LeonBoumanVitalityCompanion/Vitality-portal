import { getQuotes, getNextQuoteNumber } from './actions'
import { getCustomers } from '../sales/actions'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { QuoteModal } from './QuoteModal'
import { QuoteList } from './QuoteList'

export default async function QuotesPage() {
  const quotes = await getQuotes()
  const customers = await getCustomers()
  const nextNumber = await getNextQuoteNumber()

  return (
    <div className="flex-1 space-y-4 p-4 pt-6 md:p-8 flex flex-col h-full overflow-hidden">
      <div className="flex items-center justify-between space-y-2">
        <div>
          <h2 className="text-3xl font-bold tracking-tight">Offertes</h2>
          <p className="text-muted-foreground">
            Maak professionele offertes voor je leads en klanten.
          </p>
        </div>
        <div className="flex items-center space-x-2">
          <QuoteModal customers={customers} nextNumber={nextNumber} />
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-7 h-full">
        <Card className="col-span-7">
          <CardHeader>
            <CardTitle>Overzicht Offertes</CardTitle>
            <CardDescription>
              Totaal: {quotes.length} offertes uitgebracht.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <QuoteList quotes={quotes} />
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
