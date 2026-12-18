'use client'

import { useState } from 'react'
import { createClient } from '@/utils/supabase/client'
import { useRouter } from 'next/navigation'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Lock, ShieldCheck, AlertCircle } from 'lucide-react'

// Wachtwoordbeleid portaal (CSV-VAL-VC01-001): min. 12 tekens, hoofdletter, kleine letter, cijfer en speciaal teken.
// Stel in Supabase (Authentication → Policies) dezelfde minimale lengte in, zodat het ook server-side geldt.
const PASSWORD_RULES: { test: (pw: string) => boolean; label: string }[] = [
  { test: (pw) => pw.length >= 12, label: 'minimaal 12 tekens' },
  { test: (pw) => /[A-Z]/.test(pw), label: 'een hoofdletter' },
  { test: (pw) => /[a-z]/.test(pw), label: 'een kleine letter' },
  { test: (pw) => /[0-9]/.test(pw), label: 'een cijfer' },
  { test: (pw) => /[^A-Za-z0-9]/.test(pw), label: 'een speciaal teken (bijv. ! # ?)' },
]

function checkPasswordPolicy(pw: string): string | null {
  const missing = PASSWORD_RULES.filter((r) => !r.test(pw)).map((r) => r.label)
  return missing.length ? `Je wachtwoord moet bevatten: ${missing.join(', ')}.` : null
}

export default function ResetPasswordPage() {
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const supabase = createClient()
  const router = useRouter()

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    const policyError = checkPasswordPolicy(password)
    if (policyError) {
      setError(policyError)
      return
    }

    if (password !== confirmPassword) {
      setError('Wachtwoorden komen niet overeen.')
      return
    }

    setIsLoading(true)

    try {
      // 1. Update password in Supabase Auth
      const { error: authError } = await supabase.auth.updateUser({
        password: password
      })

      if (authError) throw authError

      // 2. Update or Create profile record
      const { data: { user } } = await supabase.auth.getUser()
      if (user) {
        const { error: profileError } = await supabase
          .from('profiles')
          .upsert({ 
            id: user.id, 
            must_change_password: false,
            updated_at: new Date().toISOString()
          })

        if (profileError) {
          console.error('Profile update error:', profileError)
          throw new Error('Wachtwoord is gewijzigd, maar profiel kon niet worden bijgewerkt: ' + profileError.message)
        }
      }

      router.push('/dashboard')
      router.refresh()
    } catch (err: any) {
      setError(err.message || 'Er is een fout opgetreden bij het wijzigen van het wachtwoord.')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
      <Card className="w-full max-w-md shadow-xl border-t-4 border-t-primary">
        <CardHeader className="space-y-1">
          <div className="mx-auto w-12 h-12 bg-primary/10 rounded-full flex items-center justify-center mb-2">
            <Lock className="h-6 w-6 text-primary" />
          </div>
          <CardTitle className="text-2xl text-center">Nieuw wachtwoord instellen</CardTitle>
          <CardDescription className="text-center">
            Voor de veiligheid van je account moet je een eigen wachtwoord instellen voordat je verder kunt.
          </CardDescription>
        </CardHeader>
        <form onSubmit={handleReset}>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="password">Nieuw Wachtwoord</Label>
              <div className="relative">
                <ShieldCheck className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                <Input 
                  id="password" 
                  type="password" 
                  className="pl-10"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimaal 12 tekens"
                  required 
                />
              </div>
            </div>
            <ul className="text-xs space-y-0.5 pl-1">
              {PASSWORD_RULES.map((r) => (
                <li key={r.label} className={r.test(password) ? 'text-emerald-600' : 'text-slate-400'}>
                  {r.test(password) ? '✓' : '•'} {r.label}
                </li>
              ))}
            </ul>
            <div className="space-y-2">
              <Label htmlFor="confirmPassword">Bevestig Wachtwoord</Label>
              <div className="relative">
                <ShieldCheck className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                <Input 
                  id="confirmPassword" 
                  type="password" 
                  className="pl-10"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Herhaal wachtwoord"
                  required 
                />
              </div>
            </div>

            {error && (
              <div className="flex items-center gap-2 text-sm text-red-600 bg-red-50 p-3 rounded-lg border border-red-100">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}
          </CardContent>
          <CardFooter>
            <Button className="w-full h-11 font-bold" type="submit" disabled={isLoading}>
              {isLoading ? 'Opslaan...' : 'Wachtwoord Opslaan'}
            </Button>
          </CardFooter>
        </form>
      </Card>
    </div>
  )
}
