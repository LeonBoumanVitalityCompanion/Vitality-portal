import { login } from './actions'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Lock, Mail, ArrowRight } from 'lucide-react'
import Image from 'next/image'

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const params = await searchParams;
  const error = params.error;

  return (
    <div className="relative min-h-screen w-full flex items-center justify-center overflow-hidden bg-slate-50">
      {/* Background Decor */}
      <div className="absolute top-0 left-0 w-full h-full opacity-40">
        <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] rounded-full bg-[#11A99A]/10 blur-[120px]" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] rounded-full bg-[#1C4070]/10 blur-[120px]" />
      </div>

      <div className="absolute inset-0 z-0 opacity-[0.03]" style={{ backgroundImage: 'radial-gradient(#1C4070 1px, transparent 1px)', backgroundSize: '40px 40px' }} />

      <Card className="relative z-10 w-full max-w-md border-slate-200 bg-white shadow-2xl rounded-3xl overflow-hidden">
        <div className="h-2 bg-gradient-to-r from-[#1C4070] via-[#11A99A] to-[#1C4070]" />
        <CardHeader className="space-y-4 text-center pt-10">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-2xl bg-white p-3 shadow-xl ring-1 ring-slate-100">
            <Image 
              src="/logo_text.jpg" 
              alt="Logo" 
              width={120} 
              height={120} 
              className="object-contain"
            />
          </div>
          <div className="space-y-2">
            <CardTitle className="text-3xl font-extrabold tracking-tight text-[#1C4070]">
              Welkom terug
            </CardTitle>
            <CardDescription className="text-slate-500 font-medium">
              Log in op de Vitality Companion Portal
            </CardDescription>
          </div>
        </CardHeader>
        
        <form action={login}>
          <CardContent className="space-y-6 px-8">
            <div className="space-y-2">
              <Label htmlFor="email" className="text-sm font-bold text-slate-700">
                E-mailadres
              </Label>
              <div className="relative">
                <Mail className="absolute left-3 top-3.5 h-4 w-4 text-slate-400" />
                <Input 
                  id="email" 
                  name="email" 
                  type="email" 
                  placeholder="naam@vitalitycompanion.com" 
                  className="bg-slate-50 border-slate-200 pl-10 h-11 text-slate-900 placeholder:text-slate-400 focus:border-[#11A99A] focus:ring-[#11A99A] rounded-xl transition-all"
                  required 
                />
              </div>
            </div>
            
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="password" className="text-sm font-bold text-slate-700">
                  Wachtwoord
                </Label>
              </div>
              <div className="relative">
                <Lock className="absolute left-3 top-3.5 h-4 w-4 text-slate-400" />
                <Input 
                  id="password" 
                  name="password" 
                  type="password" 
                  className="bg-slate-50 border-slate-200 pl-10 h-11 text-slate-900 focus:border-[#11A99A] focus:ring-[#11A99A] rounded-xl transition-all"
                  required 
                />
              </div>
            </div>

            {error && (
              <div className="animate-in fade-in slide-in-from-top-2 duration-300">
                <div className="flex items-center gap-2 text-sm text-red-600 font-semibold bg-red-50 p-3 rounded-xl border border-red-100">
                  <span>{error}</span>
                </div>
              </div>
            )}
          </CardContent>
          
          <CardFooter className="flex flex-col gap-4 pb-10 px-8">
            <Button className="w-full h-12 bg-[#1C4070] hover:bg-[#11A99A] text-white font-bold text-lg rounded-xl shadow-lg shadow-blue-900/10 transition-all active:scale-[0.98] group" type="submit">
              Inloggen
              <ArrowRight className="ml-2 h-5 w-5 group-hover:translate-x-1 transition-transform" />
            </Button>
            <p className="text-[10px] text-center text-slate-400 uppercase tracking-widest font-bold">
              Beveiligde toegang voor medewerkers en geautoriseerde partners
            </p>
          </CardFooter>
        </form>
      </Card>
    </div>
  )
}
