'use server'

import { createClient } from '@/utils/supabase/server'
import { revalidatePath } from 'next/cache'

export async function getTodos() {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('todos')
    .select('*')
    .order('created_at', { ascending: false })

  if (error) {
    console.error('Error fetching todos:', error)
    return []
  }
  return data
}

export async function addTodo(text: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) throw new Error('Niet ingelogd')

  // Haal naam op uit profiles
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

  const { error } = await supabase.from('todos').insert({
    text,
    user_id: user.id,
    user_name: userName,
  })

  if (error) throw error
  revalidatePath('/dashboard')
}

export async function toggleTodo(id: string, completed: boolean) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('todos')
    .update({
      completed,
      completed_at: completed ? new Date().toISOString() : null,
    })
    .eq('id', id)
    .select()

  if (error) {
    console.error('Error toggling todo:', error)
    throw new Error('Kon de status van de taak niet bijwerken')
  }

  if (!data || data.length === 0) {
    throw new Error('Geen rechten om deze taak bij te werken of de taak bestaat niet')
  }

  revalidatePath('/dashboard')
}

export async function deleteTodo(id: string) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('todos')
    .delete()
    .eq('id', id)
    .select()

  if (error) {
    console.error('Error deleting todo:', error)
    throw new Error('Kon de taak niet verwijderen')
  }

  if (!data || data.length === 0) {
    throw new Error('Geen rechten om deze taak te verwijderen of de taak bestaat niet')
  }

  revalidatePath('/dashboard')
}
