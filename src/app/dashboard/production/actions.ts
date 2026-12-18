'use server'

import { createClient } from '@/utils/supabase/server'
import { revalidatePath } from 'next/cache'

export async function getProductionOrders() {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('production_orders')
    .select('*, customers(*)')
    .order('created_at', { ascending: false })

  if (error) {
    console.error('Error fetching production orders:', error)
    return []
  }
  return data
}

export async function updateProductionStatus(id: string, status: string) {
  const supabase = await createClient()
  
  const { error } = await supabase
    .from('production_orders')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', id)

  if (error) throw error

  revalidatePath('/dashboard/production')
  return { success: true }
}
