'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { 
  ChevronDown, 
  ChevronRight, 
  Users, 
  FileText, 
  CreditCard, 
  Settings as SettingsIcon, 
  Folder, 
  Home, 
  Hammer,
  ClipboardList,
  LogOut,
  User as UserIcon,
  MessageSquare
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { createClient } from '@/utils/supabase/client'
import { signOut } from '@/app/login/actions'

export function Sidebar() {
  const pathname = usePathname()
  const [isAdminOpen, setIsAdminOpen] = useState(pathname.includes('/dashboard/customers') || pathname.includes('/dashboard/invoices'))
  const [user, setUser] = useState<any>(null)
  const [profile, setProfile] = useState<any>(null)
  const supabase = createClient()

  useEffect(() => {
    async function getUser() {
      const { data: { user } } = await supabase.auth.getUser()
      setUser(user)
      if (user) {
        const { data: profile } = await supabase.from('profiles').select('*').eq('id', user.id).single()
        setProfile(profile)
      }
    }
    getUser()
  }, [])

  // Externe auditors (bijv. Holland Innovative) zien alleen het documentendossier en opmerkingen
  const isAuditor = profile?.role === 'auditor'
  const isInternal = !!profile && !isAuditor

  const navItems = [
    { name: 'Home', href: '/dashboard', icon: Home },
    { name: 'Sales & Leads', href: '/dashboard/sales', icon: ClipboardList },
    { name: 'Productie', href: '/dashboard/production', icon: Hammer },
  ]

  const adminSubItems = [
    { name: 'Klanten', href: '/dashboard/customers', icon: Users },
    { name: 'Offertes', href: '/dashboard/quotes', icon: FileText },
    { name: 'Facturen', href: '/dashboard/invoices', icon: CreditCard },
  ]

  const getDisplayName = () => {
    if (profile?.full_name) return profile.full_name
    if (!user?.email) return 'Vitality Admin'
    
    const prefix = user.email.split('@')[0]
    if (prefix.includes('.')) {
      return prefix
        .split('.')
        .map((part: string) => part.charAt(0).toUpperCase() + part.slice(1))
        .join('. ')
    }
    return prefix.charAt(0).toUpperCase() + prefix.slice(1)
  }

  const displayName = getDisplayName()

  const getInitials = (name: string) => {
    if (!name || name === 'Vitality Admin') return 'VC'
    // Als de naam 'L. Bouman' is, willen we 'LB'
    const parts = name.split(/[. ]+/).filter(Boolean)
    return parts.map(n => n[0]).join('').toUpperCase().slice(0, 2)
  }

  return (
    <aside className="w-64 flex-col hidden md:flex border-r bg-white h-full shadow-sm">
      <div className="h-28 flex items-center px-6 border-b bg-slate-50/50">
        <img src="/logo_text.jpg" alt="Vitality Logo" className="h-20 w-auto object-contain" />
      </div>
      <nav className="flex-1 p-4 space-y-1.5 text-sm font-medium overflow-y-auto">
        {isInternal && (<>
        <div className="text-[10px] uppercase tracking-wider text-muted-foreground px-3 mb-2 font-bold opacity-50">
          Menu
        </div>
        {navItems.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "flex items-center gap-3 rounded-xl px-3 py-2.5 transition-all duration-200 group",
              pathname === item.href 
                ? "bg-primary text-white shadow-md shadow-primary/20" 
                : "text-muted-foreground hover:bg-slate-50 hover:text-primary"
            )}
          >
            <item.icon className={cn("h-4 w-4", pathname === item.href ? "text-white" : "group-hover:text-primary")} />
            {item.name}
          </Link>
        ))}
        </>)}

        <div className={cn(isInternal && "pt-4")}>
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground px-3 mb-2 font-bold opacity-50">
            {isAuditor ? 'MDR / QMS-dossier' : 'Bedrijf'}
          </div>
          {isInternal && (<>
          {/* Administratie Dropdown */}
          <div className="space-y-1">
            <button
              onClick={() => setIsAdminOpen(!isAdminOpen)}
              className={cn(
                "flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 transition-all duration-200 group",
                (pathname.includes('/customers') || pathname.includes('/invoices') || pathname.includes('/quotes')) 
                  ? "bg-slate-50 text-primary font-bold" 
                  : "text-muted-foreground hover:bg-slate-50 hover:text-primary"
              )}
            >
              <div className="flex items-center gap-3">
                <SettingsIcon className={cn("h-4 w-4", (pathname.includes('/customers') || pathname.includes('/invoices')) ? "text-primary" : "group-hover:text-primary")} />
                <span>Administratie</span>
              </div>
              {isAdminOpen ? <ChevronDown className="h-4 w-4 opacity-50" /> : <ChevronRight className="h-4 w-4 opacity-50" />}
            </button>

            {isAdminOpen && (
              <div className="pl-4 mt-1 space-y-1 border-l-2 border-slate-100 ml-5">
                {adminSubItems.map((subItem) => (
                  <Link
                    key={subItem.href}
                    href={subItem.href}
                    className={cn(
                      "flex items-center gap-3 rounded-lg px-3 py-2 transition-all duration-200",
                      pathname === subItem.href 
                        ? "text-primary font-bold bg-slate-100/50" 
                        : "text-muted-foreground hover:text-primary hover:bg-slate-50/50"
                    )}
                  >
                    <subItem.icon className="h-3.5 w-3.5" />
                    {subItem.name}
                  </Link>
                ))}
              </div>
            )}
          </div>
          </>)}

          <Link
            href="/dashboard/documents"
            className={cn(
              "flex items-center gap-3 rounded-xl px-3 py-2.5 mt-1 transition-all duration-200 group",
              pathname === '/dashboard/documents' 
                ? "bg-primary text-white shadow-md shadow-primary/20" 
                : "text-muted-foreground hover:bg-slate-50 hover:text-primary"
            )}
          >
            <Folder className={cn("h-4 w-4", pathname === '/dashboard/documents' ? "text-white" : "group-hover:text-primary")} />
            Documenten
          </Link>

          {(isInternal || isAuditor) && (
            <Link
              href="/dashboard/opmerkingen"
              className={cn(
                "flex items-center gap-3 rounded-xl px-3 py-2.5 mt-1 transition-all duration-200 group",
                pathname === '/dashboard/opmerkingen'
                  ? "bg-primary text-white shadow-md shadow-primary/20"
                  : "text-muted-foreground hover:bg-slate-50 hover:text-primary"
              )}
            >
              <MessageSquare className={cn("h-4 w-4", pathname === '/dashboard/opmerkingen' ? "text-white" : "group-hover:text-primary")} />
              Opmerkingen
            </Link>
          )}
        </div>

        <div className="pt-4 mt-auto">
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground px-3 mb-2 font-bold opacity-50">
            Account
          </div>
          <Link
            href="/dashboard/settings"
            className={cn(
              "flex items-center gap-3 rounded-xl px-3 py-2.5 transition-all duration-200 group",
              pathname === '/dashboard/settings' 
                ? "bg-primary text-white shadow-md shadow-primary/20" 
                : "text-muted-foreground hover:bg-slate-50 hover:text-primary"
            )}
          >
            <UserIcon className={cn("h-4 w-4", pathname === '/dashboard/settings' ? "text-white" : "group-hover:text-primary")} />
            Instellingen
          </Link>
          <button
            onClick={() => signOut()}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-muted-foreground hover:bg-red-50 hover:text-red-600 transition-all duration-200 group mt-1"
          >
            <LogOut className="h-4 w-4 group-hover:text-red-600" />
            Uitloggen
          </button>
        </div>
      </nav>
      
      <div className="p-4 border-t bg-slate-50/50">
        <div className="flex items-center gap-3 px-2">
          <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center text-white font-bold text-xs shadow-sm">
            {getInitials(displayName)}
          </div>
          <div className="flex flex-col overflow-hidden">
            <span className="text-xs font-bold text-primary truncate">
              {displayName}
            </span>
            <span className="text-[10px] text-muted-foreground truncate italic">
              {user?.email}
            </span>
            {profile?.organisation && (
              <span className="text-[10px] text-[#11A99A] font-semibold truncate">
                {profile.organisation}{isAuditor ? ' · leestoegang' : ''}
              </span>
            )}
          </div>
        </div>
      </div>
    </aside>
  )
}
