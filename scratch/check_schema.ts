import { createClient } from './src/utils/supabase/server'

async function checkSchema() {
  const supabase = await createClient()
  const { data, error } = await supabase.from('invoices').select('*').limit(1)
  if (error) {
    console.error('Error fetching invoices:', error)
    return
  }
  if (data && data.length > 0) {
    console.log('Invoice columns:', Object.keys(data[0]))
  } else {
    console.log('No invoices found to check columns.')
  }
}

checkSchema()
