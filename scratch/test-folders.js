const { createClient } = require('@supabase/supabase-js')
const fs = require('fs')
const path = require('path')

// Read .env.local manually
const envPath = path.join(__dirname, '..', '.env.local')
const envContent = fs.readFileSync(envPath, 'utf8')
const env = {}
envContent.split('\n').forEach(line => {
  const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/)
  if (match) {
    const key = match[1]
    let value = match[2] || ''
    if (value.startsWith('"') && value.endsWith('"')) {
      value = value.substring(1, value.length - 1)
    } else if (value.startsWith("'") && value.endsWith("'")) {
      value = value.substring(1, value.length - 1)
    }
    env[key] = value.trim()
  }
})

const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL
const supabaseAnonKey = env.NEXT_PUBLIC_SUPABASE_ANON_KEY

const supabase = createClient(supabaseUrl, supabaseAnonKey)

async function test() {
  console.log("Fetching root folders...")
  const { data: rootFolders, error: rfErr } = await supabase
    .from('folders')
    .select('*')
    .is('parent_id', null)
  
  if (rfErr) {
    console.error("Error root folders:", rfErr)
    return
  }
  console.log("Root folders found:", rootFolders.length)
  if (rootFolders.length > 0) {
    const targetFolder = rootFolders[0]
    console.log("Testing breadcrumbs for folder:", targetFolder.id, targetFolder.name)
    
    // Simulating breadcrumbs loop
    const breadcrumbs = []
    let currentFolderId = targetFolder.id
    let iterations = 0
    while (currentFolderId && iterations < 20) {
      iterations++
      const { data: folder, error: pathErr } = await supabase
        .from('folders')
        .select('id, name, parent_id')
        .eq('id', currentFolderId)
        .single()
      
      if (pathErr) {
        console.error("Path error:", pathErr)
        break
      }
      if (!folder) {
        console.log("No folder found for id:", currentFolderId)
        break
      }
      console.log(`Iteration ${iterations}: folder=${folder.name}, parent_id=${folder.parent_id}`)
      breadcrumbs.unshift({ id: folder.id, name: folder.name })
      currentFolderId = folder.parent_id
    }
    console.log("Breadcrumbs:", breadcrumbs)
  }
}

test()
