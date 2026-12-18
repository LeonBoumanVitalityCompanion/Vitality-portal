'use server'

import { createClient } from '@/utils/supabase/server'
import { revalidatePath, unstable_noStore } from 'next/cache'
import { sendMail } from '@/lib/mail'
import { renderToBuffer } from '@react-pdf/renderer'
import { InvoiceTemplate } from './InvoiceTemplate'
import React from 'react'

export async function getInvoices() {
  unstable_noStore()
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('invoices')
    .select('*, customers(*)')
    .order('invoice_number', { ascending: false })

  if (error) {
    console.error('Error fetching invoices:', error)
    return []
  }
  return data
}

export async function getNextInvoiceNumber() {
  const supabase = await createClient()
  const prefix = 'VC26'
  
  const { data, error } = await supabase
    .from('invoices')
    .select('invoice_number')
    .ilike('invoice_number', `${prefix}%`)
    .order('invoice_number', { ascending: false })
    .limit(1)

  if (error || !data || data.length === 0) {
    return `${prefix}101`
  }

  // Extract the numeric part after 'VC26'
  const lastFullNumber = data[0].invoice_number
  const lastSequence = parseInt(lastFullNumber.replace(prefix, ''))
  
  // Als de conversie mislukt (bijv. geen nummer), begin bij 101
  if (isNaN(lastSequence)) return `${prefix}101`
  
  const nextSequence = lastSequence + 1
  return `${prefix}${nextSequence}`
}

export async function createInvoice(data: any) {
  const supabase = await createClient()
  
  const { items, ...invoiceData } = data

  // 1. Insert invoice
  const { data: invoice, error: invoiceError } = await supabase
    .from('invoices')
    .insert(invoiceData)
    .select()
    .single()

  if (invoiceError) throw invoiceError

  // 2. Insert items
  const itemsWithId = items.map((item: any) => ({
    ...item,
    invoice_id: invoice.id
  }))

  const { error: itemsError } = await supabase
    .from('invoice_items')
    .insert(itemsWithId)

  if (itemsError) throw itemsError

  revalidatePath('/dashboard/invoices')
  return invoice
}

export async function updateInvoice(id: string, data: any) {
  const supabase = await createClient()
  
  const { items, ...invoiceData } = data

  // 1. Update invoice metadata
  const { error: invoiceError } = await supabase
    .from('invoices')
    .update(invoiceData)
    .eq('id', id)

  if (invoiceError) throw invoiceError

  // 2. Delete old items and insert new ones (simpler than syncing)
  await supabase.from('invoice_items').delete().eq('invoice_id', id)

  const itemsWithId = items.map((item: any) => ({
    ...item,
    invoice_id: id
  }))

  const { error: itemsError } = await supabase
    .from('invoice_items')
    .insert(itemsWithId)

  if (itemsError) throw itemsError

  revalidatePath('/dashboard/invoices')
  return { success: true }
}

export async function getInvoiceDetails(id: string) {
  unstable_noStore()
  const supabase = await createClient()
  
  const { data: invoice, error: invoiceError } = await supabase
    .from('invoices')
    .select('*, customers(*), invoice_items(*)')
    .eq('id', id)
    .single()

  if (invoiceError) throw invoiceError
  return invoice
}

export async function sendInvoiceEmail(invoiceId: string) {
  const supabase = await createClient()
  
  // 1. Fetch full invoice details
  const invoice = await getInvoiceDetails(invoiceId)
  if (!invoice.customers?.email) {
    throw new Error('Klant heeft geen e-mailadres.')
  }

  // 2. Generate PDF Buffer
  const logoPath = `${process.cwd()}/public/logo_text.jpg`
  
  const pdfBuffer = await renderToBuffer(
    React.createElement(InvoiceTemplate, { 
      invoice, 
      logoPath
    }) as any
  )

  // 3. Send Email
  await sendMail({
    to: invoice.customers.email,
    bcc: 'avant.560680@mailtobasecone.com',
    subject: `Factuur ${invoice.invoice_number} - Vitality Companion`,
    html: `
      <div style="font-family: Arial, sans-serif; color: #333;">
        <p>Beste ${invoice.customers.name},</p>
        <p>Hierbij ontvangt u de factuur <b>${invoice.invoice_number}</b> voor uw bestelling bij Vitality Companion.</p>
        <p>U kunt de factuur in de bijlage vinden.</p>
        <br/>
        <p>Met vriendelijke groet,</p>
        <p><b>Vitality Companion</b></p>
      </div>
    `,
    attachments: [
      {
        filename: `Factuur_${invoice.invoice_number}.pdf`,
        content: pdfBuffer
      }
    ]
  })

  // 4. Update invoice status and sent_at
  const { data, error } = await supabase
    .from('invoices')
    .update({ 
      status: 'sent', 
      sent_at: new Date().toISOString() 
    })
    .eq('id', invoiceId)
    .select()
    .single()

  if (error) throw error

  revalidatePath('/dashboard/invoices')
  return data
}
