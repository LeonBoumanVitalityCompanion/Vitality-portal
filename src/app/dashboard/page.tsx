import { createClient } from '@/utils/supabase/server'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import { getTodos } from './todo-actions'
import { TodoList } from './TodoList'
import { getActivities } from './activity-actions'
import { ActivitiesPanel } from './ActivitiesPanel'

export default async function DashboardPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const todos = await getTodos()
  const activities = await getActivities()
  
  const { data: profile } = await supabase
    .from('profiles')
    .select('full_name')
    .eq('id', user?.id)
    .single()
  
  let displayName = profile?.full_name
  
  if (!displayName && user?.email) {
    const prefix = user.email.split('@')[0]
    if (prefix.includes('.')) {
      // Formatteer 'l.bouman' naar 'L. Bouman'
      displayName = prefix
        .split('.')
        .map(part => part.charAt(0).toUpperCase() + part.slice(1))
        .join('. ')
    } else {
      displayName = prefix.charAt(0).toUpperCase() + prefix.slice(1)
    }
  }

  if (!displayName) displayName = 'Vitality Admin'

  // --- Live data ophalen ---

  // Totale omzet ex BTW (som van alle facturen)
  const { data: invoiceData } = await supabase
    .from('invoices')
    .select('total_amount_excl_vat')

  const totalRevenue = (invoiceData || []).reduce((sum, inv) => {
    return sum + (parseFloat(inv.total_amount_excl_vat) || 0)
  }, 0)

  const formattedRevenue = `€ ${totalRevenue.toLocaleString('nl-NL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

  // Echt aantal documenten
  const { count: docCount } = await supabase
    .from('documents')
    .select('*', { count: 'exact', head: true })

  return (
    <div className="flex-1 space-y-8 p-4 pt-6 md:p-8">
      {/* Welcome Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-primary p-8 text-white shadow-2xl shadow-primary/20">
        <div className="relative z-10 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="space-y-2">
            <h1 className="text-3xl md:text-4xl font-bold tracking-tight">Welkom terug, {displayName}</h1>
            <p className="text-primary-foreground/80 max-w-md">
              Het Vitality Portal is je centrale hub voor sales, productie en administratie. Alles onder controle.
            </p>
          </div>
          <div className="flex gap-4">
            <Link href="/dashboard/sales">
              <Button variant="secondary" className="rounded-xl h-12 px-6 font-bold shadow-lg shadow-black/10">
                Bekijk Sales
              </Button>
            </Link>
            <Link href="/dashboard/invoices?new=true">
              <Button className="rounded-xl h-12 px-6 font-bold bg-white text-primary hover:bg-slate-100 shadow-lg shadow-black/10">
                Nieuwe Factuur
              </Button>
            </Link>
          </div>
        </div>
        {/* Decorative background circle */}
        <div className="absolute -right-20 -top-20 h-64 w-64 rounded-full bg-white/10 blur-3xl" />
        <div className="absolute -left-20 -bottom-20 h-64 w-64 rounded-full bg-secondary/20 blur-3xl" />
      </div>

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
        {[
          { title: "Open Leads", value: "0", desc: "Geen openstaande leads", color: "text-secondary" },
          { title: "In Productie", value: "0", desc: "Geen actieve orders", color: "text-primary" },
          { title: "Omzet (ex BTW)", value: formattedRevenue, desc: `Totaal gefactureerd (${(invoiceData || []).length} facturen)`, color: "text-accent" },
          { title: "Documenten", value: String(docCount ?? 0), desc: "Veilig opgeslagen", color: "text-muted-foreground" }
        ].map((stat, i) => (
          <Card key={i} className="rounded-2xl border-none bg-white shadow-sm hover:shadow-md transition-shadow duration-300">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">{stat.title}</CardTitle>
            </CardHeader>
            <CardContent>
              <div className={cn("text-2xl font-bold", stat.color)}>{stat.value}</div>
              <p className="text-xs text-muted-foreground mt-1">{stat.desc}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-7">
        <Card className="col-span-4 rounded-2xl border-none shadow-sm overflow-hidden">
          <CardHeader className="bg-slate-50/50 border-b">
            <div className="flex items-center justify-between">
              <CardTitle>Komende Activiteiten</CardTitle>
              <span className="text-xs text-slate-400 font-medium">{activities.length} gepland</span>
            </div>
          </CardHeader>
          <CardContent className="p-4">
            <ActivitiesPanel activities={activities} />
          </CardContent>
        </Card>
        <Card className="col-span-3 rounded-2xl border-none shadow-sm overflow-hidden">
          <CardHeader className="bg-slate-50/50 border-b">
            <div className="flex items-center justify-between">
              <CardTitle>To-Do Lijst</CardTitle>
              <span className="text-xs text-slate-400 font-medium">{todos.filter((t: any) => !t.completed).length} openstaand</span>
            </div>
          </CardHeader>
          <CardContent className="p-4">
            <TodoList todos={todos} />
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
