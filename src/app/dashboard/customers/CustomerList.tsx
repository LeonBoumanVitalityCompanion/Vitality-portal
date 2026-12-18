'use client'

import { useState } from 'react'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'
import { CustomerModal } from './CustomerModal'
import { Building2, User, Mail, Phone, MapPin, Search } from 'lucide-react'
import { Input } from '@/components/ui/input'

export function CustomerList({ customers }: { customers: any[] }) {
  const [searchQuery, setSearchQuery] = useState('')

  if (!customers || customers.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-muted-foreground border-2 border-dashed rounded-xl">
        <User className="h-10 w-10 mb-4 opacity-20" />
        <p>Nog geen klanten in het bestand.</p>
      </div>
    )
  }

  const filteredCustomers = customers.filter(c => {
    const name = (c.name || '').toLowerCase()
    const company = (c.company || '').toLowerCase()
    const email = (c.email || '').toLowerCase()
    const query = searchQuery.toLowerCase()
    return name.includes(query) || company.includes(query) || email.includes(query)
  })

  return (
    <div className="space-y-4">
      <div className="px-4 py-3 bg-slate-50/50 border-b flex items-center gap-2">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <Input 
            placeholder="Zoek op naam, bedrijf of e-mail..." 
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9 bg-white border-slate-200 h-9 text-sm rounded-lg"
          />
        </div>
        <div className="text-xs text-slate-500 font-medium">
          {filteredCustomers.length} {filteredCustomers.length === 1 ? 'klant' : 'klanten'} gevonden
        </div>
      </div>

      <div className="rounded-md border bg-white shadow-sm overflow-hidden mx-4 mb-4">
        <Table>
          <TableHeader className="bg-slate-50/50">
            <TableRow>
              <TableHead>Type</TableHead>
              <TableHead>Naam / Bedrijf</TableHead>
              <TableHead>Contactgegevens</TableHead>
              <TableHead>Locatie</TableHead>
              <TableHead className="text-right">Acties</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredCustomers.map((c) => (
              <TableRow key={c.id} className="hover:bg-slate-50/50 transition-colors">
                <TableCell>
                  {c.type === 'business' ? (
                    <Badge variant="outline" className="flex w-fit items-center gap-1 bg-blue-50 text-blue-700 border-blue-200 uppercase text-[10px] font-bold tracking-wider">
                      <Building2 className="h-3 w-3" /> Zakelijk
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="flex w-fit items-center gap-1 bg-purple-50 text-purple-700 border-purple-200 uppercase text-[10px] font-bold tracking-wider">
                      <User className="h-3 w-3" /> Particulier
                    </Badge>
                  )}
                </TableCell>
                <TableCell>
                  <div className="flex flex-col">
                    <span className="font-bold text-slate-900">{c.company || c.name}</span>
                    {c.company && <span className="text-[10px] text-muted-foreground font-medium">T.a.v. {c.name}</span>}
                  </div>
                </TableCell>
                <TableCell>
                  <div className="space-y-1 text-xs">
                    {c.email && (
                      <div className="flex items-center gap-2 text-slate-600 font-medium">
                        <Mail className="h-3 w-3 text-slate-400" /> {c.email}
                      </div>
                    )}
                    {c.phone && (
                      <div className="flex items-center gap-2 text-slate-600 font-medium">
                        <Phone className="h-3 w-3 text-slate-400" /> {c.phone}
                      </div>
                    )}
                  </div>
                </TableCell>
                <TableCell>
                   <div className="flex items-start gap-2 text-xs text-slate-600 font-medium">
                      <MapPin className="h-3 w-3 mt-0.5 shrink-0 text-slate-400" />
                      <div>
                        {c.address}<br />
                        {c.zip_code} {c.city}
                      </div>
                   </div>
                </TableCell>
                <TableCell className="text-right">
                  <CustomerModal customer={c} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}
