'use server'

import { createClient } from '@/utils/supabase/server'
import { revalidatePath } from 'next/cache'

export async function getQuotes() {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('quotes')
    .select('*, customers(*)')
    .order('quote_number', { ascending: false })

  if (error) {
    console.error('Error fetching quotes:', error)
    return []
  }
  return data
}

export async function getNextQuoteNumber() {
  const supabase = await createClient()
  const yearShort = new Date().getFullYear().toString().slice(-2)
  const prefix = `O${yearShort}`
  
  const { data, error } = await supabase
    .from('quotes')
    .select('quote_number')
    .ilike('quote_number', `${prefix}%`)
    .order('quote_number', { ascending: false })
    .limit(1)

  if (error || !data || data.length === 0) {
    return `${prefix}101`
  }

  const lastFullNumber = data[0].quote_number
  const lastSequence = parseInt(lastFullNumber.replace(prefix, ''))
  const nextSequence = lastSequence + 1
  
  return `${prefix}${nextSequence}`
}

export async function createQuote(data: any) {
  const supabase = await createClient()
  
  const { items, ...quoteData } = data

  const { data: quote, error: quoteError } = await supabase
    .from('quotes')
    .insert(quoteData)
    .select()
    .single()

  if (quoteError) throw quoteError

  const itemsWithId = items.map((item: any) => ({
    ...item,
    quote_id: quote.id
  }))

  const { error: itemsError } = await supabase
    .from('quote_items')
    .insert(itemsWithId)

  if (itemsError) throw itemsError

  revalidatePath('/dashboard/quotes')
  return quote
}

export async function getQuoteDetails(id: string) {
  const supabase = await createClient()
  
  const { data: quote, error: quoteError } = await supabase
    .from('quotes')
    .select('*, customers(*), quote_items(*)')
    .eq('id', id)
    .single()

  if (quoteError) throw quoteError
  return quote
}
