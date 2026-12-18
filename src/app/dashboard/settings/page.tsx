'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@/utils/supabase/client'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { User, Lock, Mail, Shield, Save } from 'lucide-react'
import { toast } from 'sonner'

export default function SettingsPage() {
  const [user, setUser] = useState<any>(null)
  const [profile, setProfile] = useState<any>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  
  const [fullName, setFullName] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')

  const supabase = createClient()

  useEffect(() => {
    async function loadUserData() {
      const { data: { user } } = await supabase.auth.getUser()
      setUser(user)
      
      if (user) {
        const { data: profile } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', user.id)
          .single()
        
        setProfile(profile)
        setFullName(profile?.full_name || '')
      }
      setIsLoading(false)
    }
    loadUserData()
  }, [])

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSaving(true)
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ full_name: fullName, updated_at: new Date().toISOString() })
        .eq('id', user.id)

      if (error) throw error
      alert('Profiel bijgewerkt!')
    } catch (error: any) {
      alert('Fout bij bijwerken: ' + error.message)
    } finally {
      setIsSaving(false)
    }
  }

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    if (newPassword !== confirmPassword) {
      return alert('Wachtwoorden komen niet overeen')
    }
    if (newPassword.length < 6) {
      return alert('Wachtwoord moet minimaal 6 tekens zijn')
    }

    setIsSaving(true)
    try {
      const { error } = await supabase.auth.updateUser({
        password: newPassword
      })

      if (error) throw error
      alert('Wachtwoord succesvol gewijzigd!')
      setNewPassword('')
      setConfirmPassword('')
    } catch (error: any) {
      alert('Fout bij wijzigen wachtwoord: ' + error.message)
    } finally {
      setIsSaving(false)
    }
  }

  if (isLoading) return <div className="p-8">Laden...</div>

  return (
    <div className="flex-1 space-y-6 p-8 overflow-y-auto">
      <div className="flex flex-col gap-2">
        <h2 className="text-3xl font-bold tracking-tight">Instellingen</h2>
        <p className="text-muted-foreground">
          Beheer je accountgegevens en beveiligingsinstellingen.
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {/* Profile Settings */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <User className="h-5 w-5 text-primary" />
              Persoonlijke Gegevens
            </CardTitle>
            <CardDescription>
              Pas je naam en contactgegevens aan.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleUpdateProfile} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email">E-mailadres</Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                  <Input id="email" value={user?.email} disabled className="pl-10 bg-slate-50" />
                </div>
                <p className="text-[10px] text-muted-foreground italic">
                  E-mailadres kan alleen door een beheerder worden gewijzigd.
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="fullName">Volledige Naam</Label>
                <div className="relative">
                  <User className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                  <Input 
                    id="fullName" 
                    value={fullName} 
                    onChange={(e) => setFullName(e.target.value)}
                    className="pl-10" 
                    placeholder="Bijv. Leon Bouman"
                  />
                </div>
              </div>
              <Button type="submit" disabled={isSaving} className="w-full gap-2">
                <Save className="h-4 w-4" />
                Profiel Opslaan
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Security Settings */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Lock className="h-5 w-5 text-primary" />
              Beveiliging
            </CardTitle>
            <CardDescription>
              Wijzig hier je wachtwoord voor de portal.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleUpdatePassword} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="newPassword">Nieuw Wachtwoord</Label>
                <div className="relative">
                  <Shield className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                  <Input 
                    id="newPassword" 
                    type="password" 
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="pl-10" 
                    placeholder="Minimaal 6 tekens"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="confirmPassword">Bevestig Wachtwoord</Label>
                <div className="relative">
                  <Shield className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                  <Input 
                    id="confirmPassword" 
                    type="password" 
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="pl-10" 
                    placeholder="Herhaal wachtwoord"
                  />
                </div>
              </div>
              <Button type="submit" disabled={isSaving} variant="outline" className="w-full gap-2 hover:bg-primary hover:text-white transition-all">
                <Lock className="h-4 w-4" />
                Wachtwoord Bijwerken
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
