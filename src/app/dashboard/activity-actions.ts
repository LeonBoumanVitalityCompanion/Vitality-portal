'use server'

import { createClient } from '@/utils/supabase/server'
import { revalidatePath } from 'next/cache'

export async function getActivities() {
  const supabase = await createClient()
  
  // Pak het begin van de huidige dag (00:00:00)
  const startOfToday = new Date()
  startOfToday.setHours(0, 0, 0, 0)
  
  const { data, error } = await supabase
    .from('activities')
    .select('*')
    .gte('activity_date', startOfToday.toISOString())
    .order('activity_date', { ascending: true })

  if (error) {
    console.error('Error fetching activities:', error)
    return []
  }
  return data
}

export async function addActivity(formData: {
  title: string
  description?: string
  activity_date: string
  type: string
}) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) throw new Error('Niet ingelogd')

  const { data: profile } = await supabase
    .from('profiles')
    .select('full_name')
    .eq('id', user.id)
    .single()

  let userName = profile?.full_name
  if (!userName && user.email) {
    const prefix = user.email.split('@')[0]
    if (prefix.includes('.')) {
      userName = prefix.split('.').map((p: string) => p.charAt(0).toUpperCase() + p.slice(1)).join('. ')
    } else {
      userName = prefix.charAt(0).toUpperCase() + prefix.slice(1)
    }
  }
  if (!userName) userName = 'Onbekend'

  const { error } = await supabase.from('activities').insert({
    ...formData,
    user_id: user.id,
    user_name: userName,
  })

  if (error) throw error
  revalidatePath('/dashboard')
}

export async function deleteActivity(id: string) {
  const supabase = await createClient()
  const { error } = await supabase.from('activities').delete().eq('id', id)
  if (error) throw error
  revalidatePath('/dashboard')
}
