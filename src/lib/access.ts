// Alleen server-side gebruiken (server actions / route handlers).
import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * Rollen in het portaal (kolom `profiles.role`, zie phase6_roles_auditors.sql):
 * - admin    : interne beheerder (volledige toegang)
 * - member   : interne medewerker (volledige toegang)
 * - auditor  : externe partij (bijv. Holland Innovative) — alleen lezen binnen de
 *              auditor-scope + opmerkingen plaatsen
 * - inactive : geen toegang
 *
 * De echte afscherming zit in Supabase RLS. Deze helpers geven nette foutmeldingen
 * en voorkomen dat de UI acties aanbiedt die toch geweigerd worden.
 */
export type PortalRole = 'admin' | 'member' | 'auditor' | 'inactive'

export interface PortalAccess {
  userId: string | null
  email: string | null
  fullName: string | null
  organisation: string | null
  role: PortalRole
  isInternal: boolean
  isAuditor: boolean
}

const NO_ACCESS: PortalAccess = {
  userId: null,
  email: null,
  fullName: null,
  organisation: null,
  role: 'inactive',
  isInternal: false,
  isAuditor: false,
}

export async function getAccess(supabase: SupabaseClient): Promise<PortalAccess> {
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NO_ACCESS

  const { data: profile, error } = await supabase
    .from('profiles')
    .select('full_name, role, organisation')
    .eq('id', user.id)
    .maybeSingle()

  // Overgangssituatie: migratie phase6 nog niet gedraaid (kolom `role` ontbreekt) → gedrag als voorheen
  if (error?.code === '42703') {
    return {
      userId: user.id,
      email: user.email ?? null,
      fullName: null,
      organisation: null,
      role: 'member',
      isInternal: true,
      isAuditor: false,
    }
  }

  const role = (profile?.role as PortalRole) || 'inactive'
  return {
    userId: user.id,
    email: user.email ?? null,
    fullName: profile?.full_name ?? null,
    organisation: profile?.organisation ?? null,
    role,
    isInternal: role === 'admin' || role === 'member',
    isAuditor: role === 'auditor',
  }
}

export class AccessDeniedError extends Error {
  constructor(message = 'Geen rechten: deze actie is alleen beschikbaar voor medewerkers van Vitality Companion.') {
    super(message)
    this.name = 'AccessDeniedError'
  }
}

/** Gooit een fout als de gebruiker geen interne medewerker is. */
export async function requireInternal(supabase: SupabaseClient): Promise<PortalAccess> {
  const access = await getAccess(supabase)
  if (!access.isInternal) throw new AccessDeniedError()
  return access
}
