'use client'

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Button } from '@/components/ui/button'
import { getDocumentUrl } from './actions'
import { DocumentCategory } from '@/lib/constants'

export function DocumentTable({ documents, categories }: { documents: any[], categories: DocumentCategory[] }) {
  
  const handleDownload = async (storagePath: string) => {
    try {
      const url = await getDocumentUrl(storagePath)
      if (url) {
        window.open(url, '_blank')
      } else {
        alert('Kan bestand niet openen.')
      }
    } catch (error) {
      console.error(error)
      alert('Er is een fout opgetreden.')
    }
  }

  const getCategoryName = (id: string) => {
    return categories.find(c => c.id === id)?.name || id
  }

  const formatSize = (bytes: number) => {
    if (bytes === 0) return '0 B'
    const k = 1024
    const sizes = ['B', 'KB', 'MB', 'GB']
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i]
  }

  if (!documents || documents.length === 0) {
    return <div className="p-4 text-center text-muted-foreground">Geen documenten gevonden in deze map.</div>
  }

  return (
    <div className="rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Bestandsnaam</TableHead>
            <TableHead>Map</TableHead>
            <TableHead>Grootte</TableHead>
            <TableHead>Datum</TableHead>
            <TableHead className="text-right">Actie</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {documents.map((doc) => (
            <TableRow key={doc.id}>
              <TableCell className="font-medium">{doc.file_name}</TableCell>
              <TableCell>{getCategoryName(doc.category_id)}</TableCell>
              <TableCell>{formatSize(doc.file_size)}</TableCell>
              <TableCell>{new Date(doc.created_at).toLocaleDateString('nl-NL')}</TableCell>
              <TableCell className="text-right">
                <Button variant="outline" size="sm" onClick={() => handleDownload(doc.storage_path)}>
                  Download
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
