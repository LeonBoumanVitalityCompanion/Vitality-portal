'use client'

import { useState, useEffect } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { createInvoice, updateInvoice } from './actions'
import { createCustomer } from '../sales/actions'
import { Plus, Trash2, User, Building2, Pencil } from 'lucide-react'

export function InvoiceModal({ 
  customers: initialCustomers, 
  nextNumber, 
  invoiceToEdit 
}: { 
  customers: any[], 
  nextNumber?: string, 
  invoiceToEdit?: any 
}) {
  const [isOpen, setIsOpen] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isAddingCustomer, setIsAddingCustomer] = useState(false)
  const [customerType, setCustomerType] = useState<'business' | 'private'>('business')
  const [customerId, setCustomerId] = useState<string>(invoiceToEdit?.customer_id || '')
  const [vatType, setVatType] = useState<string>(invoiceToEdit?.vat_type || 'incl_21')
  const [items, setItems] = useState(invoiceToEdit?.invoice_items || [{ description: '', quantity: 1, unit_price: 0 }])
  const [localCustomers, setLocalCustomers] = useState(initialCustomers)
  
  const searchParams = useSearchParams()
  const router = useRouter()

  useEffect(() => {
    if (searchParams.get('new') === 'true') {
      setIsOpen(true)
      // Optioneel: haal de parameter weer uit de URL zodat hij niet heropent bij verversen
      const newParams = new URLSearchParams(searchParams.toString())
      newParams.delete('new')
      const newUrl = `${window.location.pathname}${newParams.toString() ? '?' + newParams.toString() : ''}`
      window.history.replaceState(null, '', newUrl)
    }
  }, [searchParams])

  const addItem = () => {
    setItems([...items, { description: '', quantity: 1, unit_price: 0 }])
  }

  const removeItem = (index: number) => {
    setItems(items.filter((_item: any, i: number) => i !== index))
  }

  const updateItem = (index: number, field: string, value: any) => {
    const newItems = [...items]
    newItems[index] = { ...newItems[index], [field]: value }
    setItems(newItems)
  }

  const calculateTotal = () => {
    const subtotal = items.reduce((acc: number, item: any) => acc + (item.quantity * item.unit_price), 0)
    
    let vatRate = 0
    if (vatType === 'incl_21' || vatType === 'excl') vatRate = 0.21
    if (vatType === 'incl_9') vatRate = 0.09
    if (vatType === 'exempt') vatRate = 0

    const vat = subtotal * vatRate
    const total = subtotal + vat

    return { subtotal, vat, total, vatRate: vatRate * 100 }
  }

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!customerId) return alert('Selecteer een klant')
    
    setIsSubmitting(true)
    const { subtotal, vat, total } = calculateTotal()

    try {
      const data = {
        invoice_number: invoiceToEdit?.invoice_number || nextNumber,
        customer_id: customerId,
        vat_type: vatType,
        date: invoiceToEdit?.date || new Date().toISOString().split('T')[0],
        due_date: invoiceToEdit?.due_date || new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
        total_amount_excl_vat: subtotal,
        vat_amount: vat,
        total_amount_incl_vat: total,
        status: invoiceToEdit?.status || 'sent',
        items: items.map((item: any) => ({
          description: item.description,
          quantity: item.quantity,
          unit_price: item.unit_price,
          total_price_excl_vat: item.quantity * item.unit_price
        }))
      }

      if (invoiceToEdit) {
        await updateInvoice(invoiceToEdit.id, data)
      } else {
        await createInvoice(data)
      }
      
      setIsOpen(false)
      if (!invoiceToEdit) {
        setItems([{ description: '', quantity: 1, unit_price: 0 }])
      }
    } catch (error) {
      console.error(error)
      alert(invoiceToEdit ? 'Fout bij het bijwerken van factuur' : 'Fout bij het aanmaken van factuur')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleCreateCustomer = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setIsSubmitting(true)
    try {
      const formData = new FormData(e.currentTarget)
      formData.append('type', customerType)
      const newCustomer = await createCustomer(formData)
      
      // Update local customers list to avoid "[object Object]" or missing item error
      setLocalCustomers(prev => [newCustomer, ...prev])
      setCustomerId(newCustomer.id)
      setIsAddingCustomer(false)
    } catch (error) {
      console.error(error)
      alert('Fout bij het aanmaken van klant')
    } finally {
      setIsSubmitting(false)
    }
  }

  const { subtotal, vat, total, vatRate } = calculateTotal()

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger render={
        invoiceToEdit ? (
          <Button variant="ghost" size="icon" className="h-8 w-8 text-slate-400 hover:text-primary">
            <Pencil className="h-4 w-4" />
          </Button>
        ) : (
          <Button>
            <Plus className="mr-2 h-4 w-4" /> Nieuwe Factuur
          </Button>
        )
      } />
      <DialogContent className="sm:max-w-[900px] max-h-[95vh] overflow-y-auto">
        {isAddingCustomer ? (
          <form onSubmit={handleCreateCustomer}>
            <DialogHeader>
              <DialogTitle>Nieuwe Klant Toevoegen</DialogTitle>
              <DialogDescription>Voeg een nieuwe klant toe aan de database.</DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="flex gap-4 p-2 bg-slate-50 rounded-lg">
                 <Button 
                    type="button" 
                    variant={customerType === 'business' ? 'default' : 'outline'} 
                    onClick={() => setCustomerType('business')}
                    className="flex-1"
                  >
                   <Building2 className="mr-2 h-4 w-4" /> Zakelijk
                 </Button>
                 <Button 
                    type="button" 
                    variant={customerType === 'private' ? 'default' : 'outline'} 
                    onClick={() => setCustomerType('private')}
                    className="flex-1"
                  >
                   <User className="mr-2 h-4 w-4" /> Particulier
                 </Button>
              </div>
              
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="grid gap-2">
                  <Label htmlFor="name">Naam Contactpersoon</Label>
                  <Input id="name" name="name" required />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="company">Bedrijfsnaam {customerType === 'private' && '(Optioneel)'}</Label>
                  <Input id="company" name="company" required={customerType === 'business'} />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="email">E-mail</Label>
                  <Input id="email" name="email" type="email" />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="phone">Telefoon</Label>
                  <Input id="phone" name="phone" />
                </div>
              </div>

              <div className="grid gap-4">
                 <div className="grid gap-2">
                    <Label htmlFor="address">Adres (Straat + Huisnummer)</Label>
                    <Input id="address" name="address" required />
                 </div>
                 <div className="grid grid-cols-3 gap-4">
                    <div className="grid gap-2">
                      <Label htmlFor="zip_code">Postcode</Label>
                      <Input id="zip_code" name="zip_code" required />
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="city">Woonplaats</Label>
                      <Input id="city" name="city" required />
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="country">Land</Label>
                      <Input id="country" name="country" defaultValue="Nederland" />
                    </div>
                 </div>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsAddingCustomer(false)}>Annuleren</Button>
              <Button type="submit" disabled={isSubmitting}>Klant Opslaan</Button>
            </DialogFooter>
          </form>
        ) : (
          <form onSubmit={handleSubmit}>
            <DialogHeader>
              <DialogTitle>{invoiceToEdit ? 'Factuur Bewerken' : 'Nieuwe Factuur Genereren'}</DialogTitle>
              <DialogDescription>Factuurnummer: {invoiceToEdit?.invoice_number || nextNumber}</DialogDescription>
            </DialogHeader>
            
            <div className="grid gap-6 py-4">
              <div className="grid grid-cols-2 gap-6 p-4 bg-slate-50 rounded-xl">
                <div className="grid gap-2">
                  <Label>Klant Selecteren</Label>
                  <div className="flex gap-2">
                    <div className="flex-1">
                      <Select key={localCustomers.length} value={customerId} onValueChange={(val) => setCustomerId(val || '')}>
                        <SelectTrigger>
                          <SelectValue placeholder="Kies een klant" />
                        </SelectTrigger>
                        <SelectContent>
                          {localCustomers.map((c) => (
                            <SelectItem key={c.id} value={c.id}>
                              {c.company ? `${c.company} (${c.name})` : c.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <Button type="button" variant="outline" size="icon" onClick={() => setIsAddingCustomer(true)}>
                      <Plus className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
                <div className="grid gap-2">
                  <Label>BTW Regime</Label>
                  <Select value={vatType} onValueChange={(val) => setVatType(val || 'incl_21')}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="incl_21">Inclusief 21% BTW</SelectItem>
                      <SelectItem value="incl_9">Inclusief 9% BTW</SelectItem>
                      <SelectItem value="excl">Exclusief 21% BTW (bereken erbovenop)</SelectItem>
                      <SelectItem value="exempt">BTW Vrijgesteld</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <Label className="text-base">Producten / Diensten</Label>
                  <Button type="button" variant="outline" size="sm" onClick={addItem}>
                    <Plus className="mr-2 h-4 w-4" /> Item Toevoegen
                  </Button>
                </div>
                <div className="border rounded-lg overflow-hidden">
                  <Table>
                    <TableHeader className="bg-slate-50">
                      <TableRow>
                        <TableHead className="w-[50%]">Omschrijving</TableHead>
                        <TableHead>Aantal</TableHead>
                        <TableHead>Prijs p.s.</TableHead>
                        <TableHead className="text-right">Totaal</TableHead>
                        <TableHead></TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {items.map((item: any, index: number) => (
                        <TableRow key={index}>
                          <TableCell>
                            <Input value={item.description} onChange={(e) => updateItem(index, 'description', e.target.value)} placeholder="Bijv: V-Braze LLLT" required />
                          </TableCell>
                          <TableCell>
                            <Input type="number" value={item.quantity} onChange={(e) => updateItem(index, 'quantity', parseFloat(e.target.value))} required />
                          </TableCell>
                          <TableCell>
                            <Input type="number" step="0.01" value={item.unit_price} onChange={(e) => updateItem(index, 'unit_price', parseFloat(e.target.value))} required />
                          </TableCell>
                          <TableCell className="text-right font-medium">
                            €{(item.quantity * item.unit_price).toFixed(2)}
                          </TableCell>
                          <TableCell>
                            <Button type="button" variant="ghost" size="icon" onClick={() => removeItem(index)} disabled={items.length === 1}>
                              <Trash2 className="h-4 w-4 text-red-500" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>

              <div className="flex justify-end">
                <div className="w-[280px] space-y-3 text-sm bg-slate-50 p-4 rounded-xl border">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Subtotaal:</span>
                    <span>€{subtotal.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">BTW ({vatRate}%):</span>
                    <span>€{vat.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between font-bold text-xl border-t border-slate-200 pt-3">
                    <span>Totaal:</span>
                    <span className="text-primary">€{total.toFixed(2)}</span>
                  </div>
                </div>
              </div>
            </div>

            <DialogFooter className="bg-slate-50 -mx-6 -mb-6 p-6 rounded-b-lg border-t mt-4">
              <Button type="submit" disabled={isSubmitting} className="w-full sm:w-auto h-12 px-8 text-lg">
                Factuur Opslaan & Genereren
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
