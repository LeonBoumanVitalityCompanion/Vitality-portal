import { getCustomers } from '../sales/actions'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { CustomerList } from './CustomerList'
import { CustomerModal } from './CustomerModal'

export default async function CustomersPage() {
  const customers = await getCustomers()

  return (
    <div className="flex-1 space-y-4 p-4 pt-6 md:p-8 flex flex-col h-full overflow-hidden">
      <div className="flex items-center justify-between space-y-2">
        <div>
          <h2 className="text-3xl font-bold tracking-tight">Klantenbestand</h2>
          <p className="text-muted-foreground">
            Beheer al je zakelijke en particuliere klanten op één plek.
          </p>
        </div>
        <div className="flex items-center space-x-2">
          <CustomerModal />
        </div>
      </div>

      <div className="grid gap-4 h-full">
        <Card className="h-full flex flex-col">
          <CardHeader>
            <CardTitle>Overzicht Klanten</CardTitle>
            <CardDescription>
              Er zijn momenteel {customers.length} klanten in het systeem.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex-1 overflow-auto">
            <CustomerList customers={customers} />
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
