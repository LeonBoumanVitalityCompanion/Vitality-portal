'use server'

import { createClient } from '@/utils/supabase/server'
import { revalidatePath } from 'next/cache'

export async function getLeads() {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('leads')
    .select('*, customers(*)')
    .order('created_at', { ascending: false })

  if (error) {
    console.error('Error fetching leads:', error)
    return []
  }
  return data
}

export async function getCustomers() {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('customers')
    .select('*')
    .order('name')

  if (error) {
    console.error('Error fetching customers:', error)
    return []
  }
  return data
}

export async function createLead(formData: FormData) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Not authenticated')

  const title = formData.get('title') as string
  const description = formData.get('description') as string
  const value = parseFloat(formData.get('value') as string || '0')
  const status = formData.get('status') as string || 'new'
  const customerId = formData.get('customerId') as string

  const { error } = await supabase
    .from('leads')
    .insert({
      title,
      description,
      value,
      status,
      customer_id: customerId || null,
      created_by: user.id
    })

  if (error) throw error

  revalidatePath('/dashboard/sales')
  return { success: true }
}

export async function updateLeadStatus(id: string, status: string) {
  const supabase = await createClient()
  
  const { error } = await supabase
    .from('leads')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', id)

  if (error) throw error

  revalidatePath('/dashboard/sales')
  
  // If the lead is won, automatically create a production order
  if (status === 'won') {
    const { data: lead } = await supabase.from('leads').select('*').eq('id', id).single()
    if (lead) {
      await supabase.from('production_orders').insert({
        title: lead.title,
        description: lead.description,
        status: 'queue',
        lead_id: lead.id,
        customer_id: lead.customer_id
      })
      revalidatePath('/dashboard/production')
    }
  }

  return { success: true }
}

export async function createCustomer(formData: FormData) {
  const supabase = await createClient()
  
  const name = formData.get('name') as string
  const email = formData.get('email') as string
  const phone = formData.get('phone') as string
  const company = formData.get('company') as string
  const type = formData.get('type') as string || 'business'
  const address = formData.get('address') as string
  const zip_code = formData.get('zip_code') as string
  const city = formData.get('city') as string
  const country = formData.get('country') as string || 'Nederland'

  const { data, error } = await supabase
    .from('customers')
    .insert({ name, email, phone, company, type, address, zip_code, city, country })
    .select()
    .single()

  if (error) throw error

  revalidatePath('/dashboard/sales')
  revalidatePath('/dashboard/invoices')
  revalidatePath('/dashboard/customers')
  return data
}

export async function updateCustomer(id: string, formData: FormData) {
  const supabase = await createClient()
  
  const name = formData.get('name') as string
  const email = formData.get('email') as string
  const phone = formData.get('phone') as string
  const company = formData.get('company') as string
  const type = formData.get('type') as string
  const address = formData.get('address') as string
  const zip_code = formData.get('zip_code') as string
  const city = formData.get('city') as string
  const country = formData.get('country') as string

  const { error } = await supabase
    .from('customers')
    .update({ name, email, phone, company, type, address, zip_code, city, country })
    .eq('id', id)

  if (error) throw error

  revalidatePath('/dashboard/customers')
  revalidatePath('/dashboard/sales')
  revalidatePath('/dashboard/invoices')
  return { success: true }
}

export async function deleteCustomer(id: string) {
  const supabase = await createClient()
  const { error } = await supabase.from('customers').delete().eq('id', id)
  if (error) throw error
  revalidatePath('/dashboard/customers')
  return { success: true }
}
