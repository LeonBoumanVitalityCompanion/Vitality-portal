import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({
            request,
          })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  // IMPORTANT: Avoid writing any logic between createServerClient and
  // supabase.auth.getUser(). A simple mistake could make it very hard to debug
  // issues with users being randomly logged out.

  const {
    data: { user },
  } = await supabase.auth.getUser()

  // Define routes
  const isProtectedRoute = request.nextUrl.pathname.startsWith('/dashboard')
  const isAuthRoute = request.nextUrl.pathname.startsWith('/login')
  const isResetRoute = request.nextUrl.pathname === '/dashboard/reset-password'

  if (isProtectedRoute && !user) {
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    return NextResponse.redirect(url)
  }

  if (user && isProtectedRoute) {
    let { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('must_change_password, role')
      .eq('id', user.id)
      .single()

    // Overgangssituatie: migratie phase6 nog niet gedraaid (kolom `role` bestaat niet).
    // Dan werkt het portaal zoals voorheen (iedereen intern) i.p.v. iedereen buiten te sluiten.
    if (profileError?.code === '42703') {
      const legacy = await supabase.from('profiles').select('must_change_password').eq('id', user.id).single()
      profile = legacy.data ? { ...legacy.data, role: 'member' } : null
      profileError = null
    }

    const redirectTo = (pathname: string, search = '') => {
      const url = request.nextUrl.clone()
      url.pathname = pathname
      url.search = search
      const res = NextResponse.redirect(url)
      // Sessiecookies van Supabase meenemen (zie toelichting onderaan)
      supabaseResponse.cookies.getAll().forEach((c) => res.cookies.set(c))
      return res
    }

    // Account zonder (actieve) rol: geen toegang tot het portaal
    const role = profile?.role as string | undefined
    if (profile && (!role || role === 'inactive')) {
      await supabase.auth.signOut()
      return redirectTo('/login', `?error=${encodeURIComponent('Je account is (nog) niet geactiveerd. Neem contact op met Vitality Companion.')}`)
    }

    // FORCE PASSWORD RESET LOGIC
    if (!isResetRoute && profile?.must_change_password) {
      return redirectTo('/dashboard/reset-password')
    }

    // Externe auditors: alleen documentendossier, opmerkingen en eigen instellingen
    if (role === 'auditor') {
      const path = request.nextUrl.pathname
      const allowed = ['/dashboard/documents', '/dashboard/opmerkingen', '/dashboard/settings', '/dashboard/reset-password']
      if (!allowed.some((p) => path === p || path.startsWith(`${p}/`))) {
        return redirectTo('/dashboard/documents')
      }
    }
  }

  if (isAuthRoute && user) {
    const url = request.nextUrl.clone()
    url.pathname = '/dashboard'
    return NextResponse.redirect(url)
  }

  // IMPORTANT: You *must* return the supabaseResponse object as it is. If you're
  // creating a new response object with NextResponse.next() make sure to:
  // 1. Pass the request in it, like so:
  //    const myNewResponse = NextResponse.next({ request })
  // 2. Copy over the cookies, like so:
  //    myNewResponse.cookies.setAll(supabaseResponse.cookies.getAll())
  // 3. Change the myNewResponse object to fit your needs, but avoid changing
  //    the cookies!
  // 4. Finally:
  //    return myNewResponse
  // If this is not done, you may be causing the browser and server to go out
  // of sync and terminate the user's session prematurely!

  return supabaseResponse
}
