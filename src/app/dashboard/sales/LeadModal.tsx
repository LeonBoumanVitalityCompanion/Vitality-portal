'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { createLead, createCustomer } from './actions'
import { Plus } from 'lucide-react'

export function LeadModal({ customers }: { customers: any[] }) {
  const [isOpen, setIsOpen] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isAddingCustomer, setIsAddingCustomer] = useState(false)

  const handleCreateLead = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setIsSubmitting(true)
    try {
      const formData = new FormData(e.currentTarget)
      await createLead(formData)
      setIsOpen(false)
    } catch (error) {
      console.error(error)
      alert('Fout bij het aanmaken van lead')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleCreateCustomer = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setIsSubmitting(true)
    try {
      const formData = new FormData(e.currentTarget)
      await createCustomer(formData)
      setIsAddingCustomer(false)
    } catch (error) {
      console.error(error)
      alert('Fout bij het aanmaken van klant')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger render={<Button />}>
        <Plus className="mr-2 h-4 w-4" /> Nieuwe Aanvraag
      </DialogTrigger>
      <DialogContent className="sm:max-w-[500px]">
        {isAddingCustomer ? (
          <form onSubmit={handleCreateCustomer}>
            <DialogHeader>
              <DialogTitle>Nieuwe Klant Toevoegen</DialogTitle>
              <DialogDescription>Voeg een nieuwe klant toe aan de database.</DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="grid gap-2">
                <Label htmlFor="name">Naam Contactpersoon</Label>
                <Input id="name" name="name" required />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="company">Bedrijfsnaam</Label>
                <Input id="company" name="company" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="grid gap-2">
                  <Label htmlFor="email">E-mail</Label>
                  <Input id="email" name="email" type="email" />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="phone">Telefoon</Label>
                  <Input id="phone" name="phone" />
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsAddingCustomer(false)}>Annuleren</Button>
              <Button type="submit" disabled={isSubmitting}>Klant Opslaan</Button>
            </DialogFooter>
          </form>
        ) : (
          <form onSubmit={handleCreateLead}>
            <DialogHeader>
              <DialogTitle>Nieuwe Aanvraag / Lead</DialogTitle>
              <DialogDescription>Voer de gegevens in voor de nieuwe sales aanvraag.</DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="grid gap-2">
                <Label htmlFor="title">Titel / Project</Label>
                <Input id="title" name="title" placeholder="Bijv: 5x V-Braze levering" required />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="customerId">Klant</Label>
                <div className="flex gap-2">
                  <div className="flex-1">
                    <Select name="customerId">
                      <SelectTrigger>
                        <SelectValue placeholder="Kies een klant" />
                      </SelectTrigger>
                      <SelectContent>
                        {customers.map((c) => (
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
                <Label htmlFor="value">Verwachte Waarde (€)</Label>
                <Input id="value" name="value" type="number" step="0.01" placeholder="0.00" />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="description">Notities / Omschrijving</Label>
                <Textarea id="description" name="description" placeholder="Aanvullende informatie..." />
              </div>
            </div>
            <DialogFooter>
              <Button type="submit" disabled={isSubmitting}>Lead Aanmaken</Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
