'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { createCustomer, updateCustomer } from '../sales/actions'
import { Plus, Building2, User, Edit2 } from 'lucide-react'

export function CustomerModal({ customer }: { customer?: any }) {
  const [isOpen, setIsOpen] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [customerType, setCustomerType] = useState<'business' | 'private'>(customer?.type || 'business')

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setIsSubmitting(true)
    try {
      const formData = new FormData(e.currentTarget)
      formData.append('type', customerType)
      
      if (customer) {
        await updateCustomer(customer.id, formData)
      } else {
        await createCustomer(formData)
      }
      
      setIsOpen(false)
    } catch (error) {
      console.error(error)
      alert('Fout bij het opslaan van klant')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger render={customer ? <Button variant="ghost" size="icon" /> : <Button />}>
        {customer ? <Edit2 className="h-4 w-4" /> : <><Plus className="mr-2 h-4 w-4" /> Nieuwe Klant</>}
      </DialogTrigger>
      <DialogContent className="sm:max-w-[500px]">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>{customer ? 'Klant Aanpassen' : 'Nieuwe Klant Toevoegen'}</DialogTitle>
            <DialogDescription>
              Beheer de gegevens voor deze {customerType === 'business' ? 'zakelijke' : 'particuliere'} klant.
            </DialogDescription>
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
            
            <div className="grid gap-2">
              <Label htmlFor="name">Naam Contactpersoon</Label>
              <Input id="name" name="name" defaultValue={customer?.name} required />
            </div>
            
            <div className="grid gap-2">
              <Label htmlFor="company">Bedrijfsnaam {customerType === 'private' && '(Optioneel)'}</Label>
              <Input id="company" name="company" defaultValue={customer?.company} required={customerType === 'business'} />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label htmlFor="email">E-mail</Label>
                <Input id="email" name="email" type="email" defaultValue={customer?.email} />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="phone">Telefoon</Label>
                <Input id="phone" name="phone" defaultValue={customer?.phone} />
              </div>
            </div>

            <div className="grid gap-2 border-t pt-4">
              <Label htmlFor="address">Adres (Straat + Nr)</Label>
              <Input id="address" name="address" defaultValue={customer?.address} required />
            </div>
            
            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label htmlFor="zip_code">Postcode</Label>
                <Input id="zip_code" name="zip_code" defaultValue={customer?.zip_code} required />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="city">Woonplaats</Label>
                <Input id="city" name="city" defaultValue={customer?.city} required />
              </div>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="country">Land</Label>
              <Input id="country" name="country" defaultValue={customer?.country || 'Nederland'} />
            </div>
          </div>

          <DialogFooter>
            <Button type="submit" disabled={isSubmitting}>
              {customer ? 'Wijzigingen Opslaan' : 'Klant Toevoegen'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
