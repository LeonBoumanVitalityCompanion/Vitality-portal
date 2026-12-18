import { getLeads, getCustomers, updateLeadStatus } from './actions'
import { SALES_STAGES } from '@/lib/constants'
import { KanbanBoard } from '@/components/crm/KanbanBoard'
import { LeadModal } from './LeadModal'
import { Badge } from '@/components/ui/badge'

export default async function SalesPage() {
  const leads = await getLeads()
  const customers = await getCustomers()

  return (
    <div className="flex-1 space-y-4 p-4 pt-6 md:p-8 flex flex-col h-full overflow-hidden">
      <div className="flex items-center justify-between space-y-2">
        <div>
          <h2 className="text-3xl font-bold tracking-tight">Sales & Leads</h2>
          <p className="text-muted-foreground">
            Beheer aanvragen en volg de pipeline van potentie naar klant.
          </p>
        </div>
        <div className="flex items-center space-x-2">
          <LeadModal customers={customers} />
        </div>
      </div>

      <div className="flex-1 overflow-hidden h-full">
        <KanbanBoard
          items={leads}
          columns={SALES_STAGES}
          onMove={updateLeadStatus}
          type="sales"
        />
      </div>
    </div>
  )
}
