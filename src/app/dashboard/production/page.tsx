import { getProductionOrders, updateProductionStatus } from './actions'
import { PRODUCTION_STAGES } from '@/lib/constants'
import { KanbanBoard } from '@/components/crm/KanbanBoard'

export default async function ProductionPage() {
  const orders = await getProductionOrders()

  return (
    <div className="flex-1 space-y-4 p-4 pt-6 md:p-8 flex flex-col h-full overflow-hidden">
      <div className="flex items-center justify-between space-y-2">
        <div>
          <h2 className="text-3xl font-bold tracking-tight">Productie Dashboard</h2>
          <p className="text-muted-foreground">
            Volg de voortgang van assemblage tot levering.
          </p>
        </div>
      </div>

      <div className="flex-1 overflow-hidden h-full">
        <KanbanBoard
          items={orders}
          columns={PRODUCTION_STAGES}
          onMove={updateProductionStatus}
          type="production"
        />
      </div>
    </div>
  )
}
