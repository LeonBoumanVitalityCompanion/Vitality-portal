'use client'

import { useState, useEffect, useRef, useMemo, useCallback } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import JSZip from 'jszip'
import { 
  Folder, File as LucideFile, Trash2, ChevronRight, ChevronLeft, ChevronDown, 
  Upload, Search, Grid, List as ListIcon, FolderPlus, Loader2, CheckCircle2,
  Edit2, FileText, FileSpreadsheet, Archive, Image as ImageIcon, Video, Music, X,
  Check, FolderInput, Eye, Download, ExternalLink, ZoomIn, ZoomOut, RotateCw, Globe,
  Sparkles, Award, GitPullRequest, History, ShieldCheck, DatabaseBackup, PenTool,
  MoreVertical, MoreHorizontal, ArrowUp, PanelRight, Star, HardDrive, Filter,
  ArrowUpDown, SlidersHorizontal, CheckSquare, Square, RefreshCw, Copy, Scissors, Printer,
  MessageSquare, Info, BookOpen
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { createClient } from '@/utils/supabase/client'
import { 
  getFileManagerData, 
  createFolder, 
  getOrCreateFolder,
  deleteItem, 
  renameFolder, 
  renameFile, 
  bulkDeleteItems, 
  bulkMoveItems, 
  getAllFoldersList,
  getItemsForDownload,
  DocumentControlMetadata,
  getAllControlMetadata,
  getDocumentControl,
  getCompleteSystemBackup
} from './actions'
import { OnlineDocumentEditor } from '@/components/mdr/OnlineDocumentEditor'
import { DocumentApprovalModal } from '@/components/mdr/DocumentApprovalModal'
import { DcrModal } from '@/components/mdr/DcrModal'
import { VersionHistoryModal } from '@/components/mdr/VersionHistoryModal'
import { cn } from '@/lib/utils'
import { downloadDocumentAsPdf, printDocumentAsPdf } from '@/lib/pdfGenerator'
import { fileProxyUrl } from '@/lib/storageUrls'
import { CommentsPanel } from '@/components/mdr/CommentsPanel'
import { getMyAccess, getOpenCommentCounts, type MyAccess } from '@/app/dashboard/opmerkingen/actions'
import Link from 'next/link'

function formatDocumentTitle(name: string, code?: string) {
  let clean = name.replace(/\.docx?$/i, '').replace(/_v\d+(\.\d+)?$/i, '')
  if (code && clean.startsWith(code)) {
    clean = clean.substring(code.length).replace(/^[-_\s]+/, '')
  }
  clean = clean.replace(/_/g, ' ')
  return code ? `${code} — ${clean}` : clean
}

function getFileTypeInfo(name: string, fileType: string) {
  const ext = name.split('.').pop()?.toLowerCase() || ''
  const type = fileType?.toLowerCase() || ''

  if (type.includes('image') || ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'bmp'].includes(ext)) {
    return {
      icon: ImageIcon,
      color: 'text-emerald-600 bg-emerald-50 border-emerald-200',
      label: 'Afbeelding',
      isImage: true,
      badge: 'Afbeelding'
    }
  }
  if (type.includes('pdf') || ext === 'pdf') {
    return {
      icon: FileText,
      color: 'text-rose-600 bg-rose-50 border-rose-200',
      label: 'PDF Document',
      badge: 'PDF'
    }
  }
  if (type.includes('word') || type.includes('officedocument.wordprocessingml') || ['doc', 'docx', 'odt'].includes(ext)) {
    return {
      icon: FileText,
      color: 'text-blue-600 bg-blue-50 border-blue-200',
      label: 'Word Document',
      badge: 'Word'
    }
  }
  if (type.includes('excel') || type.includes('spreadsheet') || type.includes('officedocument.spreadsheetml') || ['xls', 'xlsx', 'csv', 'ods'].includes(ext)) {
    return {
      icon: FileSpreadsheet,
      color: 'text-teal-600 bg-teal-50 border-teal-200',
      label: 'Excel Blad',
      badge: 'Excel'
    }
  }
  if (type.includes('presentation') || type.includes('powerpoint') || ['ppt', 'pptx', 'odp'].includes(ext)) {
    return {
      icon: FileText,
      color: 'text-orange-600 bg-orange-50 border-orange-200',
      label: 'Presentatie',
      badge: 'PPT'
    }
  }
  if (type.includes('zip') || type.includes('tar') || type.includes('rar') || ['zip', 'rar', '7z', 'tar', 'gz'].includes(ext)) {
    return {
      icon: Archive,
      color: 'text-amber-600 bg-amber-50 border-amber-200',
      label: 'ZIP Archief',
      badge: 'ZIP'
    }
  }
  if (type.includes('video') || ['mp4', 'mov', 'avi', 'mkv', 'webm'].includes(ext)) {
    return {
      icon: Video,
      color: 'text-purple-600 bg-purple-50 border-purple-200',
      label: 'Video',
      badge: 'Video'
    }
  }
  if (type.includes('audio') || ['mp3', 'wav', 'ogg', 'm4a', 'flac'].includes(ext)) {
    return {
      icon: Music,
      color: 'text-pink-600 bg-pink-50 border-pink-200',
      label: 'Audio',
      badge: 'Audio'
    }
  }
  if (type.includes('text') || ['txt', 'md', 'json', 'xml'].includes(ext)) {
    return {
      icon: FileText,
      color: 'text-slate-600 bg-slate-50 border-slate-200',
      label: 'Tekstdocument',
      badge: 'TXT'
    }
  }
  return {
    icon: LucideFile,
    color: 'text-slate-500 bg-slate-50 border-slate-200',
    label: 'Bestand',
    badge: ext.toUpperCase() || 'BESTAND'
  }
}

interface UploadFileItem {
  file: File
  relativePath: string
}

async function extractZipFile(zipFile: File): Promise<UploadFileItem[]> {
  try {
    const zip = new JSZip()
    const loadedZip = await zip.loadAsync(zipFile)
    const results: UploadFileItem[] = []
    const entries = Object.values(loadedZip.files)

    for (const entry of entries) {
      if (entry.dir) continue
      if (entry.name.includes('__MACOSX') || entry.name.endsWith('.DS_Store') || entry.name.endsWith('Thumbs.db')) continue

      const blob = await entry.async('blob')
      const fileName = entry.name.split('/').filter(Boolean).pop() || 'bestand'
      const file = new File([blob], fileName, { type: blob.type || 'application/octet-stream', lastModified: entry.date?.getTime() || Date.now() })
      
      const cleanPath = entry.name.replace(/\\/g, '/').replace(/^\/+/, '')
      results.push({
        file,
        relativePath: cleanPath
      })
    }
    return results
  } catch (err) {
    console.error('ZIP extraction error:', err)
    return [{ file: zipFile, relativePath: zipFile.name }]
  }
}

function readAllEntriesFromReader(dirReader: any): Promise<any[]> {
  const entries: any[] = []
  return new Promise((resolve) => {
    function readBatch() {
      dirReader.readEntries(
        (results: any[]) => {
          if (!results || results.length === 0) {
            resolve(entries)
          } else {
            entries.push(...results)
            readBatch()
          }
        },
        (error: any) => {
          console.warn('readEntries error:', error)
          resolve(entries)
        }
      )
    }
    readBatch()
  })
}

async function getFilesFromEntry(entry: any, basePath = ''): Promise<UploadFileItem[]> {
  if (!entry) return []
  const entryName = entry.name || ''
  const currentPath = basePath ? `${basePath}/${entryName}` : entryName

  if (entry.isFile) {
    return new Promise<UploadFileItem[]>((resolve) => {
      entry.file(
        async (f: File) => {
          if (f.name.toLowerCase().endsWith('.zip')) {
            const unzipped = await extractZipFile(f)
            const adjusted = unzipped.map(u => ({
              file: u.file,
              relativePath: basePath ? `${basePath}/${u.relativePath}` : u.relativePath
            }))
            resolve(adjusted)
          } else {
            resolve([{ file: f, relativePath: currentPath }])
          }
        },
        (err: any) => {
          console.warn('Could not read file from entry:', entryName, err)
          resolve([])
        }
      )
    })
  } else if (entry.isDirectory) {
    try {
      const dirReader = entry.createReader()
      const entries = await readAllEntriesFromReader(dirReader)
      const childPromises = entries.map(child => getFilesFromEntry(child, currentPath))
      const childResults = await Promise.all(childPromises)
      return childResults.flat()
    } catch (err) {
      console.warn('Directory read failed on:', entryName, err)
      return []
    }
  }
  return []
}

interface ModalState {
  type: 'create_folder' | 'rename_folder' | 'rename_file' | 'delete'
  id?: string
  currentName?: string
  itemType?: 'file' | 'folder'
}

type SortField = 'name' | 'date' | 'type' | 'status' | 'version'
type SortOrder = 'asc' | 'desc'
type FilterStatus = 'all' | 'draft' | 'in_review' | 'released'

export function FileManager() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const supabase = createClient()
  
  // Active folder & data state
  const [currentFolderId, setCurrentFolderId] = useState<string | undefined>(undefined)
  const [data, setData] = useState<{ folders: any[], files: any[], breadcrumbs?: any[], totalGlobalDocs?: number }>({ folders: [], files: [], breadcrumbs: [], totalGlobalDocs: 0 })
  const [allFolders, setAllFolders] = useState<any[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [view, setView] = useState<'details' | 'grid'>('details')
  const [showPreviewPane, setShowPreviewPane] = useState(true)
  const [isDragging, setIsDragging] = useState(false)
  const [userId, setUserId] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<FilterStatus>('all')
  const [downloadingPdfId, setDownloadingPdfId] = useState<string | null>(null)

  // Sorting State
  const [sortField, setSortField] = useState<SortField>('name')
  const [sortOrder, setSortOrder] = useState<SortOrder>('asc')

  // Multi-Selection State & Context Menu
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [lastSelectedId, setLastSelectedId] = useState<string | null>(null)
  const [openMenuId, setOpenMenuId] = useState<string | null>(null)
  const [contextMenuPos, setContextMenuPos] = useState<{ x: number, y: number } | null>(null)
  const [isNewMenuOpen, setIsNewMenuOpen] = useState(false)
  const [isSortMenuOpen, setIsSortMenuOpen] = useState(false)
  const [isViewMenuOpen, setIsViewMenuOpen] = useState(false)

  // Navigation History (Back / Forward)
  const [navHistory, setNavHistory] = useState<(string | undefined)[]>([undefined])
  const [historyIndex, setHistoryIndex] = useState<number>(0)
  
  // Tree expanded nodes
  const [expandedFolderIds, setExpandedFolderIds] = useState<Set<string>>(new Set())

  // MDR Document Control State & Modals
  const [controlMap, setControlMap] = useState<Record<string, DocumentControlMetadata>>({})
  const [userEmail, setUserEmail] = useState<string | undefined>(undefined)
  const [editingDoc, setEditingDoc] = useState<{ doc: any, control: DocumentControlMetadata } | null>(null)
  const [approvingDoc, setApprovingDoc] = useState<{ doc: any, control: DocumentControlMetadata } | null>(null)
  const [dcrDoc, setDcrDoc] = useState<{ doc: any, control: DocumentControlMetadata } | null>(null)
  const [historyDoc, setHistoryDoc] = useState<{ doc: any, control: DocumentControlMetadata } | null>(null)
  const [isPreparingMdrAction, setIsPreparingMdrAction] = useState<string | null>(null)

  // Bulk action modals
  const [showBulkDeleteModal, setShowBulkDeleteModal] = useState(false)
  const [showBulkMoveModal, setShowBulkMoveModal] = useState(false)
  const [isPerformingBulkAction, setIsPerformingBulkAction] = useState(false)
  const [allFoldersList, setAllFoldersList] = useState<{ id: string, name: string, parent_id: string | null }[]>([])
  const [targetMoveFolderId, setTargetMoveFolderId] = useState<string | null>(null)
  
  // Single-item modal dialog states
  const [modalState, setModalState] = useState<ModalState | null>(null)
  const [modalInput, setModalInput] = useState('')
  const [isSubmittingModal, setIsSubmittingModal] = useState(false)
  const modalInputRef = useRef<HTMLInputElement>(null)

  // Progress & debug states
  const [uploadProgress, setUploadProgress] = useState<{ current: number, total: number, fileName: string } | null>(null)
  const [status, setStatus] = useState<{ type: 'success' | 'error' | 'info', message: string } | null>(null)
  const [debugInfo, setDebugInfo] = useState<string>('')

  // Refs for file inputs & content area
  const folderInputRef = useRef<HTMLInputElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const contentAreaRef = useRef<HTMLDivElement>(null)

  // Client-side cache for instantaneous folder transitions (0ms delay)
  const folderCacheRef = useRef<Map<string, any>>(new Map())

  // Previewer State
  const [previewFile, setPreviewFile] = useState<any | null>(null)

  // Rol & opmerkingen (auditors: alleen lezen + opmerkingen plaatsen)
  const [access, setAccess] = useState<MyAccess | null>(null)
  const isAuditor = access?.isAuditor === true
  const canEdit = access?.isInternal === true
  const [commentCounts, setCommentCounts] = useState<Record<string, number>>({})
  const [commentsDoc, setCommentsDoc] = useState<any | null>(null)

  const refreshCommentCounts = useCallback(() => {
    getOpenCommentCounts().then(setCommentCounts).catch(() => {})
  }, [])

  useEffect(() => {
    getMyAccess().then(setAccess).catch(() => setAccess(null))
    refreshCommentCounts()
  }, [refreshCommentCounts])

  // Update current folder ID state when URL searchParams changes
  useEffect(() => {
    const fid = searchParams.get('folder') || undefined
    setCurrentFolderId(fid)
    setSelectedIds(new Set())
    setLastSelectedId(null)
    setOpenMenuId(null)
  }, [searchParams])

  // Close dropdown menus on global click
  useEffect(() => {
    const handleGlobalClick = () => {
      setOpenMenuId(null)
      setIsNewMenuOpen(false)
      setIsSortMenuOpen(false)
      setIsViewMenuOpen(false)
      setContextMenuPos(null)
    }
    window.addEventListener('click', handleGlobalClick)
    return () => window.removeEventListener('click', handleGlobalClick)
  }, [])

  // Reload file manager data
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setUserId(data.user?.id || null)
      setUserEmail(data.user?.email || undefined)
    })
    loadData(currentFolderId)
  }, [currentFolderId])

  // Focus input on modal open
  useEffect(() => {
    if (modalState && modalState.type !== 'delete') {
      setTimeout(() => {
        modalInputRef.current?.focus()
        modalInputRef.current?.select()
      }, 50)
    }
  }, [modalState])

  async function loadData(targetFolderId = currentFolderId, silent = false) {
    const cacheKey = targetFolderId || '__root__'
    const cached = folderCacheRef.current.get(cacheKey)

    // Instant paint from cache if available (0ms perceived latency)
    if (cached) {
      setData(cached.data)
      if (cached.allFolders) setAllFolders(cached.allFolders)
    } else if (!silent) {
      setIsLoading(true)
    }

    try {
      const [result, controlMetadata] = await Promise.all([
        getFileManagerData(targetFolderId),
        getAllControlMetadata()
      ])
      
      if ('error' in result && result.error) {
        setStatus({ type: 'error', message: String(result.error) })
        return
      }
      
      if ('folders' in result) {
        const newData = {
          folders: result.folders || [],
          files: result.files || [],
          breadcrumbs: result.breadcrumbs || [],
          totalGlobalDocs: result.totalGlobalDocs
        }
        setData(newData)
        let ctrlMeta = controlMetadata
        // Auditors kunnen de centrale index niet lezen: haal metadata per document op
        if ((!ctrlMeta || Object.keys(ctrlMeta).length === 0) && newData.files.length > 0) {
          ctrlMeta = await getAllControlMetadata(newData.files.map((f: any) => f.id))
          setControlMap(prev => ({ ...prev, ...ctrlMeta }))
        } else if (ctrlMeta) {
          setControlMap(ctrlMeta)
        }
        if (result.allFolders) setAllFolders(result.allFolders)

        // Store in fast memory cache
        folderCacheRef.current.set(cacheKey, {
          data: newData,
          allFolders: result.allFolders
        })

        // Auto expand MDR folder in tree
        const mdr = (result.allFolders || []).find((f: any) => f.name.includes('1. MDR-Certificering'))
        if (mdr) {
          setExpandedFolderIds(prev => new Set([...prev, mdr.id]))
        }
      }
    } catch (error: any) {
      console.error('Load data error:', error)
      setDebugInfo(`Fout bij laden: ${error.message}`)
    } finally {
      setIsLoading(false)
    }
  }

  // Check whether we are inside MDR context or default root
  const isMdrContext = useMemo(() => {
    if (!data.breadcrumbs || data.breadcrumbs.length === 0) return true
    return data.breadcrumbs.some(b => {
      const n = (b.name || '').toLowerCase().trim()
      return (
        n.includes('mdr') ||
        n.startsWith('01_') ||
        n.startsWith('02_') ||
        n.startsWith('03_') ||
        n.startsWith('04_') ||
        n.startsWith('05_') ||
        n.startsWith('06_') ||
        n.includes('iso13485') ||
        n.includes('iso14971') ||
        n.includes('iec62304') ||
        n.includes('clinical') ||
        n.includes('technical_file') ||
        n.includes('kwaliteit') ||
        n.includes('risk')
      )
    })
  }, [data.breadcrumbs])

  // MDR Control Info Helper
  const getDocumentControlInfo = useCallback((file: any): DocumentControlMetadata => {
    const raw = controlMap[file.id]
    if (raw) {
      return {
        ...raw,
        docDate: raw.docDate || '28-09-2026'
      }
    }
    
    const versionMatch = file.name.match(/_v(\d+\.\d+)/i)
    const inferredVersion = versionMatch ? versionMatch[1] : '0.1'
    const defaultStatus = 'draft'

    return {
      documentId: file.id,
      documentName: file.name,
      status: defaultStatus,
      version: inferredVersion,
      author: 'Léon Bouman',
      lastModifiedBy: 'Léon Bouman',
      lastModifiedAt: file.created_at || new Date().toISOString(),
      docDate: '28-09-2026',
      history: [
        {
          version: inferredVersion,
          status: defaultStatus,
          updatedAt: file.created_at || new Date().toISOString(),
          updatedBy: 'Systeem (MDR Import)',
          changeReason: 'Initiële documentopzet conform MDR 2017/745'
        }
      ]
    }
  }, [controlMap])

  // Filter & Sort Items
  const filteredFolders = useMemo(() => {
    let list = data.folders.filter(f => !searchQuery || f.name.toLowerCase().includes(searchQuery.toLowerCase()))
    return list.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
  }, [data.folders, searchQuery])

  const filteredFiles = useMemo(() => {
    let list = data.files.filter(f => {
      const matchSearch = !searchQuery || f.name.toLowerCase().includes(searchQuery.toLowerCase())
      if (!matchSearch) return false
      if (statusFilter === 'all') return true
      const ctrl = getDocumentControlInfo(f)
      return ctrl.status === statusFilter
    })

    list.sort((a, b) => {
      let comp = 0
      if (sortField === 'name') {
        comp = a.name.localeCompare(b.name, undefined, { numeric: true })
      } else if (sortField === 'date') {
        comp = new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      } else if (sortField === 'type') {
        const extA = a.name.split('.').pop() || ''
        const extB = b.name.split('.').pop() || ''
        comp = extA.localeCompare(extB)
      } else if (sortField === 'status') {
        const sA = getDocumentControlInfo(a).status
        const sB = getDocumentControlInfo(b).status
        comp = sA.localeCompare(sB)
      } else if (sortField === 'version') {
        const vA = parseFloat(getDocumentControlInfo(a).version) || 0
        const vB = parseFloat(getDocumentControlInfo(b).version) || 0
        comp = vA - vB
      }
      return sortOrder === 'asc' ? comp : -comp
    })

    return list
  }, [data.files, searchQuery, statusFilter, sortField, sortOrder, getDocumentControlInfo])

  const allVisibleItems = useMemo(() => {
    return [
      ...filteredFolders.map(f => ({ id: f.id, name: f.name, type: 'folder' as const, raw: f })),
      ...filteredFiles.map(f => ({ id: f.id, name: f.name, type: 'file' as const, raw: f }))
    ]
  }, [filteredFolders, filteredFiles])

  // Selected Item for Preview Pane
  const selectedItem = useMemo(() => {
    if (selectedIds.size !== 1) return null
    const id = Array.from(selectedIds)[0]
    return allVisibleItems.find(i => i.id === id) || null
  }, [selectedIds, allVisibleItems])

  // Navigation handlers
  const navigateToFolder = (id: string | undefined, addToHistory = true) => {
    if (addToHistory && id !== currentFolderId) {
      const newHist = navHistory.slice(0, historyIndex + 1)
      newHist.push(id)
      setNavHistory(newHist)
      setHistoryIndex(newHist.length - 1)
    }

    setCurrentFolderId(id)
    if (id) {
      router.push(`/dashboard/documents?folder=${id}`)
    } else {
      router.push('/dashboard/documents')
    }
  }

  const navigateBack = () => {
    if (historyIndex > 0) {
      const newIdx = historyIndex - 1
      setHistoryIndex(newIdx)
      navigateToFolder(navHistory[newIdx], false)
    }
  }

  const navigateForward = () => {
    if (historyIndex < navHistory.length - 1) {
      const newIdx = historyIndex + 1
      setHistoryIndex(newIdx)
      navigateToFolder(navHistory[newIdx], false)
    }
  }

  const navigateUp = () => {
    if (data.breadcrumbs && data.breadcrumbs.length > 1) {
      const parentCrumb = data.breadcrumbs[data.breadcrumbs.length - 2]
      navigateToFolder(parentCrumb.id)
    } else if (data.breadcrumbs && data.breadcrumbs.length === 1) {
      navigateToFolder(undefined)
    }
  }

  // Selection toggling
  const selectAll = useCallback(() => {
    const next = new Set<string>()
    allVisibleItems.forEach(item => next.add(item.id))
    setSelectedIds(next)
  }, [allVisibleItems])

  const clearSelection = useCallback(() => {
    setSelectedIds(new Set())
    setLastSelectedId(null)
  }, [])

  const toggleSelectItem = useCallback((id: string, isCtrl: boolean, isShift: boolean) => {
    setSelectedIds(prev => {
      const next = new Set(prev)
      if (isShift && lastSelectedId) {
        const idx1 = allVisibleItems.findIndex(i => i.id === lastSelectedId)
        const idx2 = allVisibleItems.findIndex(i => i.id === id)
        if (idx1 !== -1 && idx2 !== -1) {
          const start = Math.min(idx1, idx2)
          const end = Math.max(idx1, idx2)
          for (let i = start; i <= end; i++) {
            next.add(allVisibleItems[i].id)
          }
          return next
        }
      }

      if (isCtrl) {
        if (next.has(id)) {
          next.delete(id)
        } else {
          next.add(id)
        }
      } else {
        next.clear()
        next.add(id)
      }
      return next
    })
    setLastSelectedId(id)
  }, [allVisibleItems, lastSelectedId])

  // Tree toggle
  const toggleTreeExpand = (folderId: string, e: React.MouseEvent) => {
    e.stopPropagation()
    setExpandedFolderIds(prev => {
      const next = new Set(prev)
      if (next.has(folderId)) {
        next.delete(folderId)
      } else {
        next.add(folderId)
      }
      return next
    })
  }

  // MDR Document Actions
  const handleOpenOnlineEditor = async (file: any) => {
    setIsPreparingMdrAction(file.id)
    try {
      const ctrl = await getDocumentControl(file.id, file.name, file.file_url)
      setControlMap(prev => ({ ...prev, [file.id]: ctrl }))
      setEditingDoc({ doc: file, control: ctrl })
    } catch (err: any) {
      const fallback = controlMap[file.id]
      if (fallback) {
        setEditingDoc({ doc: file, control: fallback })
      } else {
        setStatus({ type: 'error', message: `Fout bij openen editor: ${err.message}` })
      }
    } finally {
      setIsPreparingMdrAction(null)
    }
  }

  const handleOpenApproveModal = async (file: any) => {
    const existing = controlMap[file.id]
    if (existing) {
      setApprovingDoc({ doc: file, control: existing })
      return
    }

    setIsPreparingMdrAction(file.id)
    try {
      const ctrl = await getDocumentControl(file.id, file.name, file.file_url)
      setControlMap(prev => ({ ...prev, [file.id]: ctrl }))
      setApprovingDoc({ doc: file, control: ctrl })
    } catch (err: any) {
      setStatus({ type: 'error', message: `Fout bij openen goedkeuring: ${err.message}` })
    } finally {
      setIsPreparingMdrAction(null)
    }
  }

  const handleOpenDcrModal = async (file: any) => {
    const existing = controlMap[file.id]
    if (existing) {
      setDcrDoc({ doc: file, control: existing })
      return
    }

    setIsPreparingMdrAction(file.id)
    try {
      const ctrl = await getDocumentControl(file.id, file.name, file.file_url)
      setControlMap(prev => ({ ...prev, [file.id]: ctrl }))
      setDcrDoc({ doc: file, control: ctrl })
    } catch (err: any) {
      setStatus({ type: 'error', message: `Fout bij openen DCR: ${err.message}` })
    } finally {
      setIsPreparingMdrAction(null)
    }
  }

  const handleOpenHistoryModal = async (file: any) => {
    const existing = controlMap[file.id]
    if (existing) {
      setHistoryDoc({ doc: file, control: existing })
      return
    }

    setIsPreparingMdrAction(file.id)
    try {
      const ctrl = await getDocumentControl(file.id, file.name, file.file_url)
      setControlMap(prev => ({ ...prev, [file.id]: ctrl }))
      setHistoryDoc({ doc: file, control: ctrl })
    } catch (err: any) {
      setStatus({ type: 'error', message: `Fout bij openen geschiedenis: ${err.message}` })
    } finally {
      setIsPreparingMdrAction(null)
    }
  }

  // Full System Backup Export (10-Year MDR Retention)
  const handleFullSystemBackup = async () => {
    setUploadProgress({ current: 0, total: 1, fileName: 'MDR Systeemback-up voorbereiden...' })
    try {
      const { files, auditJson } = await getCompleteSystemBackup()
      if (!files || files.length === 0) {
        setStatus({ type: 'error', message: 'Geen bestanden gevonden voor back-up.' })
        return
      }

      const zip = new JSZip()
      zip.file('MDR_ISO13485_Audit_Trail_Report.json', auditJson)
      zip.file('LEESMIJ_MDR_BACKUP_INSTRUCTIES.txt', 
`VITALITY COMPANION B.V. - MDR / ISO 13485 KLUIS BACK-UP
Datum export: ${new Date().toLocaleString('nl-NL')}
Totaal documenten: ${files.length}

Deze back-up bevat de volledige hiërarchie van kwaliteitsdocumenten, technische dossiers,
concepten en vrijgegeven documenten conform de 10-jarige bewaarplicht (MDR 2017/745 Annex II & IX).
De audit trail en digitale handtekeningen zijn opgeslagen in 'MDR_ISO13485_Audit_Trail_Report.json'.
`
      )

      let count = 0
      for (const f of files) {
        setUploadProgress({
          current: count,
          total: files.length,
          fileName: `Inpakken: ${f.name}`
        })
        try {
          const res = await fetch(fileProxyUrl(f.file_url, { cacheBust: true }), { cache: 'no-store' })
          if (!res.ok) throw new Error(`HTTP ${res.status}`)
          const blob = await res.blob()
          zip.file(f.relativePath, blob)
        } catch (e) {
          console.warn('Backup fetch failed for:', f.name, e)
        }
        count++
      }

      setUploadProgress({
        current: count,
        total: files.length,
        fileName: 'Volledig ZIP-archief genereren...'
      })

      const zipBlob = await zip.generateAsync({ type: 'blob' })
      const filename = `Vitality_MDR_Full_Backup_${new Date().toISOString().split('T')[0]}.zip`
      const url = URL.createObjectURL(zipBlob)
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      setTimeout(() => URL.revokeObjectURL(url), 1000)

      setStatus({ type: 'success', message: `Complete MDR Systeemback-up (${count} bestanden) succesvol gedownload!` })
    } catch (err: any) {
      console.error('System backup error:', err)
      setStatus({ type: 'error', message: `Fout bij systeemback-up: ${err.message}` })
    } finally {
      setUploadProgress(null)
    }
  }

  // Single Item Modals
  const handleOpenCreateFolder = () => {
    setModalInput('')
    setModalState({ type: 'create_folder' })
  }

  const handleOpenRenameFolder = (id: string, currentName: string) => {
    setModalInput(currentName)
    setModalState({ type: 'rename_folder', id, currentName })
  }

  const handleOpenRenameFile = (id: string, currentName: string) => {
    setModalInput(currentName)
    setModalState({ type: 'rename_file', id, currentName })
  }

  const handleOpenDelete = (id: string, currentName: string, itemType: 'file' | 'folder') => {
    setModalState({ type: 'delete', id, currentName, itemType })
  }

  const handleModalSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    if (!modalState) return

    setIsSubmittingModal(true)
    try {
      if (modalState.type === 'create_folder') {
        const trimmed = modalInput.trim()
        if (trimmed) {
          await createFolder(trimmed, currentFolderId)
          await loadData()
        }
      } else if (modalState.type === 'rename_folder') {
        const trimmed = modalInput.trim()
        if (trimmed && modalState.id && trimmed !== modalState.currentName) {
          await renameFolder(modalState.id, trimmed)
          await loadData()
        }
      } else if (modalState.type === 'rename_file') {
        const trimmed = modalInput.trim()
        if (trimmed && modalState.id && trimmed !== modalState.currentName) {
          await renameFile(modalState.id, trimmed)
          await loadData()
        }
      } else if (modalState.type === 'delete') {
        if (modalState.id && modalState.itemType) {
          await deleteItem(modalState.id, modalState.itemType)
          await loadData()
        }
      }
      setModalState(null)
    } catch (err: any) {
      setStatus({ type: 'error', message: `Fout: ${err.message}` })
    } finally {
      setIsSubmittingModal(false)
    }
  }

  // Bulk Actions
  const handleOpenBulkMove = async () => {
    try {
      const folders = await getAllFoldersList()
      const availableFolders = (folders || []).filter((f: any) => !selectedIds.has(f.id))
      setAllFoldersList(availableFolders)
      setTargetMoveFolderId(currentFolderId || null)
      setShowBulkMoveModal(true)
    } catch (err: any) {
      setStatus({ type: 'error', message: `Kon mappenlijst niet laden: ${err.message}` })
    }
  }

  const executeBulkDelete = async () => {
    setIsPerformingBulkAction(true)
    try {
      const itemsToDelete = allVisibleItems
        .filter(item => selectedIds.has(item.id))
        .map(item => ({ id: item.id, type: item.type }))

      await bulkDeleteItems(itemsToDelete)
      setStatus({ type: 'success', message: `${itemsToDelete.length} item(s) verwijderd!` })
      clearSelection()
      setShowBulkDeleteModal(false)
      await loadData()
    } catch (err: any) {
      setStatus({ type: 'error', message: `Fout: ${err.message}` })
    } finally {
      setIsPerformingBulkAction(false)
    }
  }

  const executeBulkMove = async () => {
    setIsPerformingBulkAction(true)
    try {
      const itemsToMove = allVisibleItems
        .filter(item => selectedIds.has(item.id))
        .map(item => ({ id: item.id, type: item.type }))

      await bulkMoveItems(itemsToMove, targetMoveFolderId)
      setStatus({ type: 'success', message: `${itemsToMove.length} item(s) verplaatst!` })
      clearSelection()
      setShowBulkMoveModal(false)
      await loadData()
    } catch (err: any) {
      setStatus({ type: 'error', message: `Fout: ${err.message}` })
    } finally {
      setIsPerformingBulkAction(false)
    }
  }

  // Download Helpers
  const downloadSingleFile = async (fileUrl: string, fileName: string) => {
    if (!fileUrl) return
    try {
      const res = await fetch(fileProxyUrl(fileUrl, { cacheBust: true }), { cache: 'no-store' })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = fileName
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (err) {
      window.open(fileProxyUrl(fileUrl, { download: true, name: fileName }), '_blank')
    }
  }

  const downloadBulkSelected = async () => {
    const selectedItems = allVisibleItems
      .filter(item => selectedIds.has(item.id))
      .map(item => ({ id: item.id, type: item.type }))

    if (selectedItems.length === 1 && selectedItems[0].type === 'file') {
      const fileItem = allVisibleItems.find(i => i.id === selectedItems[0].id)
      if (fileItem?.raw?.file_url) {
        await downloadSingleFile(fileItem.raw.file_url, fileItem.name)
        return
      }
    }

    setUploadProgress({ current: 0, total: 1, fileName: 'Bestanden inpakken voor download...' })
    try {
      const filesToDownload = await getItemsForDownload(selectedItems)
      if (!filesToDownload || filesToDownload.length === 0) {
        setStatus({ type: 'error', message: 'Geen bestanden om te downloaden.' })
        return
      }

      const zip = new JSZip()
      let count = 0
      for (const f of filesToDownload) {
        setUploadProgress({ current: count, total: filesToDownload.length, fileName: `Inpakken: ${f.name}` })
        try {
          const res = await fetch(fileProxyUrl(f.file_url, { cacheBust: true }), { cache: 'no-store' })
          if (!res.ok) throw new Error(`HTTP ${res.status}`)
          const blob = await res.blob()
          zip.file(f.relativePath, blob)
        } catch (e) {}
        count++
      }

      const zipBlob = await zip.generateAsync({ type: 'blob' })
      const safeName = `Vitality_Export_${new Date().toISOString().split('T')[0]}.zip`
      const url = URL.createObjectURL(zipBlob)
      const a = document.createElement('a')
      a.href = url
      a.download = safeName
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      setTimeout(() => URL.revokeObjectURL(url), 1000)
      setStatus({ type: 'success', message: `${count} item(s) gedownload als ZIP!` })
    } catch (err: any) {
      setStatus({ type: 'error', message: `Fout: ${err.message}` })
    } finally {
      setUploadProgress(null)
    }
  }

  // Single PDF Generator & Downloader
  const handleDownloadAsPdf = async (file: any) => {
    if (!file) return
    setDownloadingPdfId(file.id)
    try {
      const ext = (file.name || '').split('.').pop()?.toLowerCase() || ''
      if (ext === 'pdf' || (file.file_type || '').includes('pdf')) {
        await downloadSingleFile(file.file_url, file.name)
        return
      }

      // Check if we already have control metadata
      let ctrl = controlMap[file.id]
      if (!ctrl || !ctrl.content) {
        ctrl = await getDocumentControl(file.id, file.name, file.file_url)
        setControlMap(prev => ({ ...prev, [file.id]: ctrl }))
      }

      if (!ctrl || !ctrl.content) {
        setStatus({ 
          type: 'error', 
          message: `Kon inhoud van "${file.name}" niet ophalen om PDF te genereren. Open het document eerst in de editor.` 
        })
        return
      }

      const activeFolder = data.breadcrumbs && data.breadcrumbs.length > 0 
        ? data.breadcrumbs[data.breadcrumbs.length - 1].name 
        : '01_QMS_ISO13485'

      await downloadDocumentAsPdf({
        title: formatDocumentTitle(file.name, ctrl.docCode),
        code: ctrl.docCode,
        version: ctrl.version || '0.1',
        status: ctrl.status || 'draft',
        date: ctrl.docDate || '28-09-2026',
        author: ctrl.lastModifiedBy || 'Léon Bouman',
        reviewer: ctrl.reviewer,
        approver: ctrl.approver,
        signature: ctrl.signature,
        content: ctrl.content,
        folderName: activeFolder
      })

      setStatus({ type: 'success', message: `PDF van "${file.name}" succesvol gegenereerd en gedownload!` })
    } catch (err: any) {
      console.error('PDF download error:', err)
      setStatus({ type: 'error', message: `Fout bij PDF downloaden: ${err.message}` })
    } finally {
      setDownloadingPdfId(null)
    }
  }

  // Bulk PDF Downloader (Exports all selected files as individual PDFs)
  const downloadSelectedAsPdf = async () => {
    const selectedFiles = allVisibleItems
      .filter(item => selectedIds.has(item.id) && item.type === 'file')
      .map(item => item.raw)

    if (selectedFiles.length === 0) {
      setStatus({ type: 'error', message: 'Selecteer minimaal één bestand om als PDF te exporteren.' })
      return
    }

    if (selectedFiles.length === 1) {
      await handleDownloadAsPdf(selectedFiles[0])
      return
    }

    setUploadProgress({ current: 0, total: selectedFiles.length, fileName: 'PDF export voorbereiden...' })
    try {
      for (let i = 0; i < selectedFiles.length; i++) {
        const file = selectedFiles[i]
        setUploadProgress({
          current: i + 1,
          total: selectedFiles.length,
          fileName: `PDF genereren (${i + 1}/${selectedFiles.length}): ${file.name}`
        })
        await handleDownloadAsPdf(file)
        if (i < selectedFiles.length - 1) {
          await new Promise(r => setTimeout(r, 650))
        }
      }
      setStatus({ type: 'success', message: `${selectedFiles.length} PDF bestand(en) succesvol geëxporteerd!` })
    } catch (err: any) {
      setStatus({ type: 'error', message: `Fout tijdens PDF export: ${err.message}` })
    } finally {
      setUploadProgress(null)
    }
  }

  // High-Fidelity Vector PDF Print Engine (Native Browser Quality)
  const handlePrintVectorPdf = async (file: any) => {
    if (!file) return
    try {
      let ctrl = controlMap[file.id]
      if (!ctrl || !ctrl.content) {
        ctrl = await getDocumentControl(file.id, file.name, file.file_url)
        setControlMap(prev => ({ ...prev, [file.id]: ctrl }))
      }
      if (!ctrl || !ctrl.content) {
        setStatus({ type: 'error', message: 'Geen inhoud gevonden om af te drukken.' })
        return
      }
      const activeFolder = data.breadcrumbs && data.breadcrumbs.length > 0 
        ? data.breadcrumbs[data.breadcrumbs.length - 1].name 
        : '01_QMS_ISO13485'

      printDocumentAsPdf({
        title: formatDocumentTitle(file.name, ctrl.docCode),
        code: ctrl.docCode,
        version: ctrl.version || '0.1',
        status: ctrl.status || 'draft',
        date: ctrl.docDate || '28-09-2026',
        author: ctrl.lastModifiedBy || 'Léon Bouman',
        reviewer: ctrl.reviewer,
        approver: ctrl.approver,
        signature: ctrl.signature,
        content: ctrl.content,
        folderName: activeFolder
      })
    } catch (err: any) {
      setStatus({ type: 'error', message: `Fout bij openen printweergave: ${err.message}` })
    }
  }

  // Upload Logic
  const handleFileInputUpload = async (files: FileList | null, inputElement?: HTMLInputElement | null) => {
    if (!files || files.length === 0) return
    if (!canEdit) {
      setStatus({ type: 'info', message: 'Je hebt leestoegang. Uploaden is niet mogelijk; plaats een opmerking als je iets wilt aanleveren.' })
      return
    }
    const uploadQueue: UploadFileItem[] = []
    for (const file of Array.from(files)) {
      if (file.name.toLowerCase().endsWith('.zip')) {
        const unzipped = await extractZipFile(file)
        uploadQueue.push(...unzipped)
      } else {
        const relativePath = (file as any).webkitRelativePath || file.name
        uploadQueue.push({ file, relativePath })
      }
    }

    setUploadProgress({ current: 0, total: uploadQueue.length, fileName: 'Bestanden uploaden...' })
    try {
      let count = 0
      for (const item of uploadQueue) {
        setUploadProgress({ current: count, total: uploadQueue.length, fileName: item.file.name })
        const fileName = `${Date.now()}-${Math.random().toString(36).substring(7)}.${item.file.name.split('.').pop() || 'bin'}`
        
        const { error: uploadError } = await supabase.storage.from('documents').upload(fileName, item.file, { upsert: true })
        if (uploadError) throw uploadError

        const { data: { publicUrl } } = supabase.storage.from('documents').getPublicUrl(fileName)

        await supabase.from('documents').insert({
          name: item.file.name,
          file_url: publicUrl,
          folder_id: currentFolderId || null,
          file_type: item.file.type || 'application/octet-stream',
          user_id: userId
        })
        count++
      }
      setStatus({ type: 'success', message: `${count} bestand(en) geüpload!` })
      await loadData()
    } catch (err: any) {
      setStatus({ type: 'error', message: `Fout bij uploaden: ${err.message}` })
    } finally {
      setUploadProgress(null)
      if (inputElement) inputElement.value = ''
    }
  }

  return (
    <div 
      className={cn(
        "flex-1 flex flex-col h-full bg-[#F3F3F3] text-slate-800 rounded-2xl border border-slate-300/80 shadow-md overflow-hidden select-none font-sans",
        isDragging && "ring-2 ring-blue-500 bg-blue-50/20"
      )}
      onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); if (canEdit) setIsDragging(true); }}
      onDragEnter={(e) => { e.preventDefault(); e.stopPropagation(); if (canEdit) setIsDragging(true); }}
      onDragLeave={(e) => { e.preventDefault(); e.stopPropagation(); setIsDragging(false); }}
      onDrop={(e) => {
        e.preventDefault()
        e.stopPropagation()
        setIsDragging(false)
        if (e.dataTransfer) {
          handleFileInputUpload(e.dataTransfer.files)
        }
      }}
    >
      {/* 1. TOP WINDOW TAB & SYSTEM HEADER */}
      <div className="px-4 py-2 bg-[#EBEBEB] border-b border-slate-300 flex items-center justify-between text-xs text-slate-700 shrink-0">
        <div className="flex items-center gap-2 font-medium">
          <div className="h-4 w-4 bg-amber-500 rounded flex items-center justify-center text-white shadow-2xs">
            <Folder className="h-3 w-3 fill-white" />
          </div>
          <span className="font-semibold text-slate-800">Vitality Verkenner</span>
          <span className="text-slate-400">|</span>
          <span className="text-slate-600 text-[11px]">Kwaliteitskluissysteem (MDR 2017/745 & ISO 13485:2016)</span>
        </div>
        <div className="flex items-center gap-2 text-[11px] text-slate-500 font-mono">
          <span className="inline-flex items-center gap-1 bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded border border-emerald-300 font-sans font-semibold">
            <ShieldCheck className="h-3 w-3 text-emerald-600" /> Audit Beveiligd
          </span>
        </div>
      </div>

      {/* Welkomstbalk voor externe auditors (bijv. Holland Innovative) */}
      {isAuditor && (
        <div className="px-4 py-3 bg-[#11A99A]/10 border-b border-[#11A99A]/30 text-xs text-slate-700 shrink-0 flex items-start gap-3">
          <Info className="h-4 w-4 text-[#11A99A] shrink-0 mt-0.5" />
          <div className="space-y-1 flex-1">
            <p className="font-bold text-[#1C4070]">
              Welkom{access?.fullName ? `, ${access.fullName}` : ''}{access?.organisation ? ` (${access.organisation})` : ''}. Je hebt leestoegang tot het MDR / ISO 13485-dossier.
            </p>
            <p>
              <strong>Lezen &amp; downloaden:</strong> open een map en dubbelklik op een document, of gebruik <em>PDF</em> / <em>Word (.docx)</em> rechts in het detailvenster.{' '}
              <strong>Opmerking plaatsen:</strong> in het geopende document staat rechts het paneel <em>Opmerkingen</em>; je kunt ook een document selecteren en op <em>Opmerking plaatsen</em> klikken.{' '}
              Al je opmerkingen en de afhandeling door Vitality Companion zie je onder{' '}
              <Link href="/dashboard/opmerkingen" className="font-bold text-[#11A99A] underline">Opmerkingen</Link>.
            </p>
          </div>
        </div>
      )}

      {/* 2. WINDOWS 11 COMMAND RIBBON TOOLBAR */}
      <div className="px-3 py-1.5 bg-white border-b border-slate-200 flex items-center justify-between gap-2 text-xs shrink-0 flex-wrap shadow-2xs">
        {/* Left Action Controls */}
        <div className="flex items-center gap-1 flex-wrap">
          
          {canEdit && (<>
          {/* + Nieuw Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                setIsNewMenuOpen(!isNewMenuOpen)
                setIsSortMenuOpen(false)
                setIsViewMenuOpen(false)
              }}
              className="h-8 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold flex items-center gap-1.5 shadow-xs transition-all cursor-pointer"
            >
              <FolderPlus className="h-4 w-4" />
              <span>Nieuw</span>
              <ChevronDown className="h-3 w-3 opacity-80" />
            </button>

            {isNewMenuOpen && (
              <div 
                className="absolute left-0 top-9.5 w-52 bg-white rounded-xl shadow-xl border border-slate-200 py-1.5 z-50 text-slate-700 animate-in fade-in-0 zoom-in-95 duration-100"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={() => {
                    setIsNewMenuOpen(false)
                    handleOpenCreateFolder()
                  }}
                  className="w-full px-3 py-2 text-left text-xs font-semibold hover:bg-slate-50 flex items-center gap-2.5 transition-colors cursor-pointer"
                >
                  <FolderPlus className="h-4 w-4 text-amber-500 shrink-0" />
                  <span>Nieuwe Map</span>
                </button>

                <div className="my-1 border-t border-slate-100" />

                <label className="w-full px-3 py-2 text-left text-xs font-semibold hover:bg-slate-50 flex items-center gap-2.5 transition-colors cursor-pointer text-slate-700">
                  <Upload className="h-4 w-4 text-blue-500 shrink-0" />
                  <span>Bestanden uploaden</span>
                  <input 
                    ref={fileInputRef}
                    type="file" 
                    multiple 
                    className="hidden" 
                    onChange={(e) => {
                      setIsNewMenuOpen(false)
                      handleFileInputUpload(e.target.files, fileInputRef.current)
                    }} 
                  />
                </label>

                <label className="w-full px-3 py-2 text-left text-xs font-semibold hover:bg-slate-50 flex items-center gap-2.5 transition-colors cursor-pointer text-slate-700">
                  <Folder className="h-4 w-4 text-amber-500 shrink-0" />
                  <span>Volledige map uploaden</span>
                  <input 
                    ref={folderInputRef}
                    type="file" 
                    // @ts-ignore
                    webkitdirectory="" 
                    directory="" 
                    multiple 
                    className="hidden" 
                    onChange={(e) => {
                      setIsNewMenuOpen(false)
                      handleFileInputUpload(e.target.files, folderInputRef.current)
                    }} 
                  />
                </label>
              </div>
            )}
          </div>

          <span className="text-slate-300 mx-1">|</span>

          {/* Contextual Actions (active when selected) */}
          <button
            type="button"
            disabled={selectedIds.size === 0}
            onClick={handleOpenBulkMove}
            className={cn(
              "h-8 px-2.5 rounded-lg flex items-center gap-1.5 font-medium transition-colors cursor-pointer",
              selectedIds.size > 0 ? "text-slate-700 hover:bg-slate-100" : "text-slate-300 cursor-not-allowed"
            )}
            title="Verplaatsen naar een andere map"
          >
            <FolderInput className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Verplaatsen</span>
          </button>

          <button
            type="button"
            disabled={selectedIds.size !== 1}
            onClick={() => {
              if (selectedItem) {
                if (selectedItem.type === 'folder') {
                  handleOpenRenameFolder(selectedItem.id, selectedItem.name)
                } else {
                  handleOpenRenameFile(selectedItem.id, selectedItem.name)
                }
              }
            }}
            className={cn(
              "h-8 px-2.5 rounded-lg flex items-center gap-1.5 font-medium transition-colors cursor-pointer",
              selectedIds.size === 1 ? "text-slate-700 hover:bg-slate-100" : "text-slate-300 cursor-not-allowed"
            )}
            title="Naam wijzigen"
          >
            <Edit2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Hernoemen</span>
          </button>
          </>)}

          {canEdit && (
          <button
            type="button"
            disabled={selectedIds.size === 0}
            onClick={() => setShowBulkDeleteModal(true)}
            className={cn(
              "h-8 px-2.5 rounded-lg flex items-center gap-1.5 font-medium transition-colors cursor-pointer",
              selectedIds.size > 0 ? "text-red-600 hover:bg-red-50" : "text-slate-300 cursor-not-allowed"
            )}
            title="Verwijderen"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Verwijderen</span>
          </button>
          )}

          <button
            type="button"
            disabled={selectedIds.size === 0}
            onClick={downloadBulkSelected}
            className={cn(
              "h-8 px-2.5 rounded-lg flex items-center gap-1.5 font-medium transition-colors cursor-pointer",
              selectedIds.size > 0 ? "text-emerald-700 hover:bg-emerald-50" : "text-slate-300 cursor-not-allowed"
            )}
            title="Geselecteerde bestanden downloaden (Word / ZIP)"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Downloaden</span>
          </button>

          <button
            type="button"
            disabled={selectedIds.size === 0 || downloadingPdfId !== null}
            onClick={downloadSelectedAsPdf}
            className={cn(
              "h-8 px-2.5 rounded-lg flex items-center gap-1.5 font-medium transition-colors cursor-pointer",
              selectedIds.size > 0 ? "text-rose-700 hover:bg-rose-50" : "text-slate-300 cursor-not-allowed"
            )}
            title="Geselecteerde documenten exporteren als officiële A4 PDF"
          >
            {downloadingPdfId ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-rose-600" />
            ) : (
              <FileText className="h-3.5 w-3.5 text-rose-600" />
            )}
            <span className="hidden sm:inline">Als PDF</span>
          </button>

          <span className="text-slate-300 mx-1">|</span>

          {/* Sorteren Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                setIsSortMenuOpen(!isSortMenuOpen)
                setIsNewMenuOpen(false)
                setIsViewMenuOpen(false)
              }}
              className="h-8 px-2.5 rounded-lg text-slate-700 hover:bg-slate-100 font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <ArrowUpDown className="h-3.5 w-3.5 text-slate-500" />
              <span className="hidden md:inline">Sorteren</span>
              <ChevronDown className="h-3 w-3 text-slate-400" />
            </button>

            {isSortMenuOpen && (
              <div 
                className="absolute left-0 top-9.5 w-48 bg-white rounded-xl shadow-xl border border-slate-200 py-1.5 z-50 text-slate-700 animate-in fade-in-0 zoom-in-95 duration-100"
                onClick={(e) => e.stopPropagation()}
              >
                {[
                  { field: 'name', label: 'Op Naam' },
                  { field: 'date', label: 'Op Datum' },
                  { field: 'status', label: 'Op Keuringsstatus' },
                  { field: 'type', label: 'Op Bestandstype' },
                  { field: 'version', label: 'Op Versie' }
                ].map(({ field, label }) => (
                  <button
                    key={field}
                    type="button"
                    onClick={() => {
                      if (sortField === field) {
                        setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')
                      } else {
                        setSortField(field as SortField)
                        setSortOrder('asc')
                      }
                      setIsSortMenuOpen(false)
                    }}
                    className="w-full px-3 py-1.5 text-left text-xs font-semibold hover:bg-slate-50 flex items-center justify-between transition-colors cursor-pointer"
                  >
                    <span>{label}</span>
                    {sortField === field && (
                      <span className="text-blue-600 font-bold text-[10px]">
                        {sortOrder === 'asc' ? '▲ A-Z' : '▼ Z-A'}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Weergave Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                setIsViewMenuOpen(!isViewMenuOpen)
                setIsNewMenuOpen(false)
                setIsSortMenuOpen(false)
              }}
              className="h-8 px-2.5 rounded-lg text-slate-700 hover:bg-slate-100 font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              {view === 'details' ? <ListIcon className="h-3.5 w-3.5 text-slate-500" /> : <Grid className="h-3.5 w-3.5 text-slate-500" />}
              <span className="hidden md:inline">Weergave</span>
              <ChevronDown className="h-3 w-3 text-slate-400" />
            </button>

            {isViewMenuOpen && (
              <div 
                className="absolute left-0 top-9.5 w-52 bg-white rounded-xl shadow-xl border border-slate-200 py-1.5 z-50 text-slate-700 animate-in fade-in-0 zoom-in-95 duration-100"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={() => {
                    setView('details')
                    setIsViewMenuOpen(false)
                  }}
                  className={cn(
                    "w-full px-3 py-1.5 text-left text-xs font-semibold hover:bg-slate-50 flex items-center justify-between transition-colors cursor-pointer",
                    view === 'details' && "text-blue-600 bg-blue-50/60"
                  )}
                >
                  <div className="flex items-center gap-2">
                    <ListIcon className="h-4 w-4" />
                    <span>Details (Lijstweergave)</span>
                  </div>
                  {view === 'details' && <Check className="h-3.5 w-3.5" />}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setView('grid')
                    setIsViewMenuOpen(false)
                  }}
                  className={cn(
                    "w-full px-3 py-1.5 text-left text-xs font-semibold hover:bg-slate-50 flex items-center justify-between transition-colors cursor-pointer",
                    view === 'grid' && "text-blue-600 bg-blue-50/60"
                  )}
                >
                  <div className="flex items-center gap-2">
                    <Grid className="h-4 w-4" />
                    <span>Grote pictogrammen</span>
                  </div>
                  {view === 'grid' && <Check className="h-3.5 w-3.5" />}
                </button>

                <div className="my-1 border-t border-slate-100" />

                <button
                  type="button"
                  onClick={() => {
                    setShowPreviewPane(!showPreviewPane)
                    setIsViewMenuOpen(false)
                  }}
                  className="w-full px-3 py-1.5 text-left text-xs font-semibold hover:bg-slate-50 flex items-center justify-between transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <PanelRight className="h-4 w-4 text-slate-500" />
                    <span>Voorbeeldvenster</span>
                  </div>
                  {showPreviewPane && <Check className="h-3.5 w-3.5 text-blue-600" />}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Right Tools: Full System Backup */}
        <div className="flex items-center gap-2">
          {isAuditor && (
            <Link href="/dashboard/opmerkingen">
              <Button
                size="sm"
                className="h-8 rounded-lg bg-[#1C4070] hover:bg-[#11A99A] text-white text-xs font-semibold cursor-pointer"
              >
                <MessageSquare className="h-3.5 w-3.5 mr-1.5" />
                Mijn opmerkingen
              </Button>
            </Link>
          )}
          {canEdit && (
          <Button
            size="sm"
            variant="outline"
            onClick={handleFullSystemBackup}
            className="h-8 rounded-lg border-slate-300 text-slate-700 hover:bg-emerald-50 hover:text-emerald-800 hover:border-emerald-300 text-xs font-semibold cursor-pointer shadow-2xs"
            title="Download volledige ZIP van alle mappen inclusief ISO 13485 audit trail"
          >
            <DatabaseBackup className="h-3.5 w-3.5 mr-1.5 text-emerald-600" />
            <span className="hidden lg:inline">MDR Systeemback-up (ZIP)</span>
            <span className="lg:hidden">Back-up</span>
          </Button>
          )}
        </div>
      </div>

      {/* 3. WINDOWS 11 ADDRESS & NAVIGATION BAR */}
      <div className="px-3 py-1.5 bg-[#F9FAFB] border-b border-slate-200 flex items-center gap-2 text-xs shrink-0">
        {/* Navigation Buttons: Back, Forward, Up, Refresh */}
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={navigateBack}
            disabled={historyIndex === 0}
            className={cn(
              "h-7 w-7 rounded-md flex items-center justify-center transition-colors cursor-pointer",
              historyIndex > 0 ? "hover:bg-slate-200 text-slate-700" : "text-slate-300 cursor-not-allowed"
            )}
            title="Vorige map (Terug)"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={navigateForward}
            disabled={historyIndex >= navHistory.length - 1}
            className={cn(
              "h-7 w-7 rounded-md flex items-center justify-center transition-colors cursor-pointer",
              historyIndex < navHistory.length - 1 ? "hover:bg-slate-200 text-slate-700" : "text-slate-300 cursor-not-allowed"
            )}
            title="Volgende map"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={navigateUp}
            disabled={!currentFolderId}
            className={cn(
              "h-7 w-7 rounded-md flex items-center justify-center transition-colors cursor-pointer",
              currentFolderId ? "hover:bg-slate-200 text-slate-700" : "text-slate-300 cursor-not-allowed"
            )}
            title="Bovenliggende map (Omhoog)"
          >
            <ArrowUp className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => loadData()}
            className="h-7 w-7 rounded-md flex items-center justify-center hover:bg-slate-200 text-slate-700 transition-colors cursor-pointer"
            title="Vernieuwen"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", isLoading && "animate-spin")} />
          </button>
        </div>

        {/* Windows Breadcrumb Address Bar */}
        <div className="flex-1 flex items-center gap-1 px-2.5 h-8 bg-white border border-slate-300 rounded-lg shadow-inner overflow-hidden">
          <Folder className="h-4 w-4 text-amber-500 shrink-0 mr-1" />
          
          <button
            type="button"
            onClick={() => navigateToFolder(undefined)}
            className="font-medium text-slate-600 hover:text-blue-600 hover:underline shrink-0"
          >
            Deze PC
          </button>

          <ChevronRight className="h-3.5 w-3.5 text-slate-400 shrink-0" />

          <button
            type="button"
            onClick={() => navigateToFolder(undefined)}
            className="font-medium text-slate-600 hover:text-blue-600 hover:underline shrink-0"
          >
            Documenten
          </button>

          {data.breadcrumbs && data.breadcrumbs.map((crumb: any, idx: number) => {
            const isLast = idx === data.breadcrumbs!.length - 1
            return (
              <div key={crumb.id} className="flex items-center gap-1 shrink-0">
                <ChevronRight className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                <button
                  type="button"
                  onClick={() => navigateToFolder(crumb.id)}
                  className={cn(
                    "px-1.5 py-0.5 rounded font-medium transition-colors truncate max-w-[160px]",
                    isLast ? "font-bold text-slate-900 bg-slate-100" : "text-slate-600 hover:text-blue-600 hover:underline"
                  )}
                  title={crumb.name}
                >
                  {crumb.name}
                </button>
              </div>
            )
          })}
        </div>

        {/* Windows Search Box */}
        <div className="relative w-56 sm:w-64 shrink-0">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={data.breadcrumbs && data.breadcrumbs.length > 0 ? `Zoeken in ${data.breadcrumbs[data.breadcrumbs.length - 1].name}...` : "Zoeken in Documenten..."}
            className="h-8 pl-8 pr-7 text-xs bg-white border-slate-300 rounded-lg shadow-inner"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* 4. MAIN THREE-PANE BODY (Left Navigation Tree + Center Content + Right Preview Pane) */}
      <div className="flex-1 flex overflow-hidden bg-white">
        
        {/* === A. LEFT NAVIGATION PANE (Windows Verkenner Mappenboom) === */}
        <div className="w-64 border-r border-slate-200 bg-[#FBFBFB] flex flex-col shrink-0 overflow-y-auto custom-scrollbar select-none">
          
          {/* Quick Access / Snelle Toegang */}
          <div className="p-3 space-y-1">
            <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Star className="h-3 w-3 text-amber-500 fill-amber-500" />
              <span>Snelle Toegang</span>
            </div>

            {/* 1. MDR Certificering Quick Access Card */}
            {(() => {
              const mdrFolder = allFolders.find(f => f.name.includes('1. MDR-Certificering'))
              const mdrSubfolders = allFolders.filter(f => mdrFolder && f.parent_id === mdrFolder.id)
              const isMdrActive = currentFolderId === mdrFolder?.id || mdrSubfolders.some(s => s.id === currentFolderId)
              const isExpanded = mdrFolder ? expandedFolderIds.has(mdrFolder.id) : true

              return (
                <div className="space-y-0.5">
                  <div
                    onClick={() => mdrFolder && navigateToFolder(mdrFolder.id)}
                    className={cn(
                      "flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors group",
                      currentFolderId === mdrFolder?.id 
                        ? "bg-blue-100/90 text-blue-900 font-bold" 
                        : isMdrActive 
                        ? "bg-blue-50 text-blue-800" 
                        : "hover:bg-slate-200/70 text-slate-700"
                    )}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {mdrFolder && (
                        <button
                          type="button"
                          onClick={(e) => toggleTreeExpand(mdrFolder.id, e)}
                          className="h-4 w-4 rounded hover:bg-slate-300 flex items-center justify-center shrink-0"
                        >
                          <ChevronDown className={cn("h-3.5 w-3.5 text-slate-500 transition-transform", !isExpanded && "-rotate-90")} />
                        </button>
                      )}
                      <Folder className="h-4 w-4 text-amber-500 fill-amber-500/30 shrink-0" />
                      <span className="truncate">1. MDR-Certificering</span>
                    </div>
                    <span className="text-[10px] bg-white border border-slate-200 px-1.5 py-0.2 rounded font-mono text-slate-500 font-bold">
                      6
                    </span>
                  </div>

                  {/* 6 MDR Subfolders in tree */}
                  {isExpanded && mdrSubfolders.length > 0 && (
                    <div className="pl-6 space-y-0.5">
                      {mdrSubfolders.map(sub => (
                        <div
                          key={sub.id}
                          onClick={() => navigateToFolder(sub.id)}
                          className={cn(
                            "flex items-center gap-2 px-2 py-1 rounded-md text-[11.5px] cursor-pointer transition-colors truncate",
                            currentFolderId === sub.id 
                              ? "bg-blue-600 text-white font-bold shadow-xs" 
                              : "hover:bg-slate-200/60 text-slate-600 hover:text-slate-900"
                          )}
                          title={sub.name}
                        >
                          <Folder className={cn("h-3.5 w-3.5 shrink-0", currentFolderId === sub.id ? "text-white fill-white/30" : "text-amber-500 fill-amber-500/20")} />
                          <span className="truncate">{sub.name}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )
            })()}

            {/* Quick Filter: All Files */}
            <div
              onClick={() => {
                setStatusFilter('all')
                navigateToFolder(undefined)
              }}
              className={cn(
                "flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors",
                !currentFolderId && statusFilter === 'all' 
                  ? "bg-blue-100/90 text-blue-900 font-bold" 
                  : "hover:bg-slate-200/70 text-slate-700"
              )}
            >
              <HardDrive className="h-4 w-4 text-blue-600 shrink-0" />
              <span>Alle Documenten</span>
            </div>

            {/* Quick Filter: Concepten */}
            <div
              onClick={() => setStatusFilter(statusFilter === 'draft' ? 'all' : 'draft')}
              className={cn(
                "flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors",
                statusFilter === 'draft' ? "bg-amber-100 text-amber-900 font-bold" : "hover:bg-slate-200/70 text-slate-700"
              )}
            >
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-amber-500 shrink-0" />
                <span>Concepten</span>
              </div>
              {statusFilter === 'draft' && <span className="text-[10px] font-bold text-amber-800">Filter aan</span>}
            </div>

            {/* Quick Filter: In Review */}
            <div
              onClick={() => setStatusFilter(statusFilter === 'in_review' ? 'all' : 'in_review')}
              className={cn(
                "flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors",
                statusFilter === 'in_review' ? "bg-blue-100 text-blue-900 font-bold" : "hover:bg-slate-200/70 text-slate-700"
              )}
            >
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-blue-500 shrink-0" />
                <span>In Keuring (Review)</span>
              </div>
              {statusFilter === 'in_review' && <span className="text-[10px] font-bold text-blue-800">Filter aan</span>}
            </div>

            {/* Quick Filter: Vrijgegeven */}
            <div
              onClick={() => setStatusFilter(statusFilter === 'released' ? 'all' : 'released')}
              className={cn(
                "flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors",
                statusFilter === 'released' ? "bg-emerald-100 text-emerald-900 font-bold" : "hover:bg-slate-200/70 text-slate-700"
              )}
            >
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-emerald-500 shrink-0" />
                <span>Vrijgegeven (v1.0+)</span>
              </div>
              {statusFilter === 'released' && <span className="text-[10px] font-bold text-emerald-800">Filter aan</span>}
            </div>
          </div>

          <div className="my-1 border-t border-slate-200" />

          {/* Full Root Folder Tree */}
          <div className="p-3 space-y-1">
            <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Folder className="h-3 w-3 text-slate-400" />
              <span>Deze PC / Mappen</span>
            </div>

            {allFolders.filter(f => !f.parent_id).map(rootFolder => {
              const isSelected = currentFolderId === rootFolder.id
              const subfolders = allFolders.filter(f => f.parent_id === rootFolder.id)
              const isExpanded = expandedFolderIds.has(rootFolder.id)

              return (
                <div key={rootFolder.id} className="space-y-0.5">
                  <div
                    onClick={() => navigateToFolder(rootFolder.id)}
                    className={cn(
                      "flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs cursor-pointer transition-colors truncate",
                      isSelected ? "bg-blue-600 text-white font-bold shadow-xs" : "hover:bg-slate-200/70 text-slate-700"
                    )}
                  >
                    {subfolders.length > 0 ? (
                      <button
                        type="button"
                        onClick={(e) => toggleTreeExpand(rootFolder.id, e)}
                        className="h-4 w-4 rounded hover:bg-slate-300 flex items-center justify-center shrink-0"
                      >
                        <ChevronDown className={cn("h-3.5 w-3.5 text-slate-500 transition-transform", isSelected && "text-white", !isExpanded && "-rotate-90")} />
                      </button>
                    ) : (
                      <span className="w-4" />
                    )}
                    <Folder className={cn("h-4 w-4 shrink-0", isSelected ? "text-white fill-white/20" : "text-amber-500 fill-amber-500/20")} />
                    <span className="truncate">{rootFolder.name}</span>
                  </div>

                  {/* Subfolder list */}
                  {isExpanded && subfolders.length > 0 && (
                    <div className="pl-6 space-y-0.5">
                      {subfolders.map(sub => (
                        <div
                          key={sub.id}
                          onClick={() => navigateToFolder(sub.id)}
                          className={cn(
                            "flex items-center gap-2 px-2 py-1 rounded-md text-[11px] cursor-pointer transition-colors truncate",
                            currentFolderId === sub.id 
                              ? "bg-blue-600 text-white font-bold shadow-xs" 
                              : "hover:bg-slate-200/60 text-slate-600"
                          )}
                          title={sub.name}
                        >
                          <Folder className={cn("h-3.5 w-3.5 shrink-0", currentFolderId === sub.id ? "text-white fill-white/20" : "text-amber-500 fill-amber-500/20")} />
                          <span className="truncate">{sub.name}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>

        {/* === B. CENTER MAIN CONTENT PANE (Bestandenlijst) === */}
        <div 
          ref={contentAreaRef}
          className="flex-1 flex flex-col overflow-y-auto bg-white custom-scrollbar"
        >
          {isLoading && !data.folders.length && !data.files.length ? (
            <div className="h-full flex flex-col items-center justify-center text-slate-400 gap-3">
              <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
              <span className="text-xs font-semibold">Bestanden laden...</span>
            </div>
          ) : (filteredFolders.length === 0 && filteredFiles.length === 0) ? (
            <div className="h-full flex flex-col items-center justify-center text-slate-400 p-8 text-center">
              <div className="h-16 w-16 bg-slate-100 rounded-full flex items-center justify-center mb-3">
                <Folder className="h-8 w-8 text-slate-300" />
              </div>
              <p className="text-sm font-bold text-slate-700">{searchQuery ? 'Geen resultaten gevonden' : 'Deze map is leeg'}</p>
              <p className="text-xs text-slate-400 mt-1">
                {searchQuery ? 'Probeer een andere zoekterm' : 'Sleep bestanden hierheen of klik op "+ Nieuw" om te uploaden'}
              </p>
            </div>
          ) : view === 'details' ? (
            /* DETAILS VIEW (Klassieke Windows Verkenner Tabel) */
            <div className="flex-1 flex flex-col min-w-[700px]">
              {/* Table Header */}
              <div className="px-4 py-2 bg-[#F9FAFB] border-b border-slate-200 flex items-center text-[11px] font-bold text-slate-600 sticky top-0 z-10 select-none">
                <div 
                  className="w-8 shrink-0 flex items-center justify-center cursor-pointer"
                  onClick={selectedIds.size === allVisibleItems.length ? clearSelection : selectAll}
                >
                  <input 
                    type="checkbox"
                    checked={allVisibleItems.length > 0 && selectedIds.size === allVisibleItems.length}
                    onChange={() => {}}
                    className="rounded border-slate-300 text-blue-600 cursor-pointer"
                  />
                </div>
                <div 
                  className="flex-1 min-w-[220px] flex items-center gap-1 cursor-pointer hover:text-slate-900"
                  onClick={() => {
                    setSortField('name')
                    setSortOrder(sortField === 'name' && sortOrder === 'asc' ? 'desc' : 'asc')
                  }}
                >
                  <span>Naam</span>
                  {sortField === 'name' && <span className="text-blue-600">{sortOrder === 'asc' ? '▲' : '▼'}</span>}
                </div>
                {isMdrContext && (
                  <div 
                    className="w-36 shrink-0 flex items-center gap-1 cursor-pointer hover:text-slate-900"
                    onClick={() => {
                      setSortField('status')
                      setSortOrder(sortField === 'status' && sortOrder === 'asc' ? 'desc' : 'asc')
                    }}
                  >
                    <span>Status / Keuring</span>
                    {sortField === 'status' && <span className="text-blue-600">{sortOrder === 'asc' ? '▲' : '▼'}</span>}
                  </div>
                )}
                <div 
                  className="w-36 shrink-0 flex items-center gap-1 cursor-pointer hover:text-slate-900"
                  onClick={() => {
                    setSortField('date')
                    setSortOrder(sortField === 'date' && sortOrder === 'asc' ? 'desc' : 'asc')
                  }}
                >
                  <span>Datum</span>
                  {sortField === 'date' && <span className="text-blue-600">{sortOrder === 'asc' ? '▲' : '▼'}</span>}
                </div>
                <div className="w-28 shrink-0">Type</div>
                <div className="w-20 shrink-0">Versie</div>
                <div className="w-32 shrink-0">Auteur</div>
                <div className="w-36 shrink-0 text-right pr-2">Acties</div>
              </div>

              {/* Table Rows: Folders First */}
              <div className="divide-y divide-slate-100 p-1">
                {filteredFolders.map(folder => {
                  const isSelected = selectedIds.has(folder.id)
                  return (
                    <div
                      key={folder.id}
                      onClick={(e) => toggleSelectItem(folder.id, e.ctrlKey || e.metaKey, e.shiftKey)}
                      onDoubleClick={() => navigateToFolder(folder.id)}
                      className={cn(
                        "flex items-center px-3 py-2 text-xs rounded-lg cursor-pointer transition-colors select-none",
                        isSelected 
                          ? "bg-blue-100/80 text-blue-950 font-semibold ring-1 ring-blue-400" 
                          : "hover:bg-slate-100/70 text-slate-800"
                      )}
                    >
                      <div className="w-8 shrink-0 flex items-center justify-center" onClick={(e) => e.stopPropagation()}>
                        <input 
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectItem(folder.id, true, false)}
                          className="rounded border-slate-300 text-blue-600 cursor-pointer"
                        />
                      </div>
                      <div className="flex-1 min-w-[220px] flex items-center gap-2.5 font-medium truncate pr-2">
                        <Folder className="h-4 w-4 text-amber-500 fill-amber-500/30 shrink-0" />
                        <span className="truncate">{folder.name}</span>
                      </div>
                      {isMdrContext && <div className="w-36 shrink-0 text-slate-400 text-[11px]">—</div>}
                      <div className="w-36 shrink-0 text-slate-500 text-[11px] font-mono">
                        {folder.created_at ? new Date(folder.created_at).toLocaleDateString('nl-NL') : '28-09-2026'}
                      </div>
                      <div className="w-28 shrink-0 text-slate-500 text-[11px]">Bestandsmap</div>
                      <div className="w-20 shrink-0 text-slate-400 text-[11px]">—</div>
                      <div className="w-32 shrink-0 text-slate-500 text-[11px] truncate">Team</div>
                      <div className="w-36 shrink-0 flex items-center justify-end gap-1 pr-1" onClick={(e) => e.stopPropagation()}>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => navigateToFolder(folder.id)}
                          className="h-7 px-2 text-[11px] text-slate-600 hover:text-blue-600 hover:bg-slate-200"
                        >
                          Openen
                        </Button>
                      </div>
                    </div>
                  )
                })}

                {/* Table Rows: Files */}
                {filteredFiles.map(file => {
                  const isSelected = selectedIds.has(file.id)
                  const typeInfo = getFileTypeInfo(file.name, file.file_type)
                  const ctrl = getDocumentControlInfo(file)
                  const isDocx = file.name.toLowerCase().endsWith('.docx')

                  return (
                    <div
                      key={file.id}
                      onClick={(e) => toggleSelectItem(file.id, e.ctrlKey || e.metaKey, e.shiftKey)}
                      onDoubleClick={() => {
                        if (isDocx && isMdrContext) {
                          handleOpenOnlineEditor(file)
                        } else {
                          setPreviewFile(file)
                        }
                      }}
                      className={cn(
                        "flex items-center px-3 py-2 text-xs rounded-lg cursor-pointer transition-colors select-none group",
                        isSelected 
                          ? "bg-blue-100/90 text-blue-950 font-semibold ring-1 ring-blue-400 shadow-2xs" 
                          : "hover:bg-slate-100/70 text-slate-800"
                      )}
                    >
                      {/* Checkbox */}
                      <div className="w-8 shrink-0 flex items-center justify-center" onClick={(e) => e.stopPropagation()}>
                        <input 
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectItem(file.id, true, false)}
                          className="rounded border-slate-300 text-blue-600 cursor-pointer"
                        />
                      </div>

                      {/* File Name + Icon */}
                      <div className="flex-1 min-w-[220px] flex items-center gap-2.5 font-medium truncate pr-2">
                        <div className={cn("h-6 w-6 rounded flex items-center justify-center shrink-0", typeInfo.color)}>
                          <typeInfo.icon className="h-3.5 w-3.5" />
                        </div>
                        <span className="truncate group-hover:text-blue-600 transition-colors" title={file.name}>
                          {file.name}
                        </span>
                        {commentCounts[file.id] > 0 && (
                          <span
                            className="inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-[#11A99A]/15 text-[#0b7d72] shrink-0"
                            title={`${commentCounts[file.id]} open opmerking(en)`}
                          >
                            <MessageSquare className="h-3 w-3" />
                            {commentCounts[file.id]}
                          </span>
                        )}
                      </div>

                      {/* MDR Status Badge */}
                      {isMdrContext && (
                        <div className="w-36 shrink-0">
                          {ctrl.status === 'released' ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-300">
                              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                              🟢 VRIJGEGEVEN
                            </span>
                          ) : ctrl.status === 'in_review' ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-300">
                              <span className="h-1.5 w-1.5 rounded-full bg-blue-500 animate-pulse" />
                              🔵 IN REVIEW
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-300">
                              <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                              🟡 CONCEPT
                            </span>
                          )}
                        </div>
                      )}

                      {/* Modified Date */}
                      <div className="w-36 shrink-0 text-slate-500 text-[11px] font-mono">
                        {ctrl.docDate || (file.created_at ? new Date(file.created_at).toLocaleDateString('nl-NL') : '28-09-2026')}
                      </div>

                      {/* Type */}
                      <div className="w-28 shrink-0 text-slate-500 text-[11px] truncate">
                        {typeInfo.label}
                      </div>

                      {/* Version */}
                      <div className="w-20 shrink-0 font-mono font-bold text-[11px] text-slate-700">
                        v{ctrl.version}
                      </div>

                      {/* Author */}
                      <div className="w-32 shrink-0 text-slate-600 text-[11px] truncate" title={ctrl.lastModifiedBy}>
                        {ctrl.lastModifiedBy}
                      </div>

                      {/* Direct Quick Actions */}
                      <div className="w-36 shrink-0 flex items-center justify-end gap-1 pr-1" onClick={(e) => e.stopPropagation()}>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleDownloadAsPdf(file)}
                          disabled={downloadingPdfId === file.id}
                          className="h-7 px-2 text-[11px] bg-white hover:bg-rose-50 hover:text-rose-700 hover:border-rose-300 border-slate-300 font-semibold"
                          title="Download direct als PDF"
                        >
                          {downloadingPdfId === file.id ? (
                            <Loader2 className="h-3 w-3 animate-spin text-rose-600" />
                          ) : (
                            <FileText className="h-3 w-3 mr-1 text-rose-600" />
                          )}
                          PDF
                        </Button>

                        {isDocx && isMdrContext ? (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleOpenOnlineEditor(file)}
                            className="h-7 px-2 text-[11px] bg-white hover:bg-blue-50 hover:text-blue-700 border-slate-300 font-semibold"
                            title={canEdit ? 'Bewerken in Word Editor' : 'Document lezen en opmerkingen plaatsen'}
                          >
                            {canEdit ? <PenTool className="h-3 w-3 mr-1 text-blue-600" /> : <BookOpen className="h-3 w-3 mr-1 text-blue-600" />}
                            {canEdit ? 'Bewerken' : 'Lezen'}
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setPreviewFile(file)}
                            className="h-7 px-2 text-[11px] text-slate-600 hover:text-blue-600"
                          >
                            <Eye className="h-3 w-3 mr-1" />
                            Bekijken
                          </Button>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          ) : (
            /* GRID VIEW (Grote Pictogrammen / Tegels) */
            <div className="p-6 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
              {filteredFolders.map(folder => {
                const isSelected = selectedIds.has(folder.id)
                return (
                  <div
                    key={folder.id}
                    onClick={(e) => toggleSelectItem(folder.id, e.ctrlKey || e.metaKey, e.shiftKey)}
                    onDoubleClick={() => navigateToFolder(folder.id)}
                    className={cn(
                      "flex flex-col items-center p-3 rounded-xl border text-center cursor-pointer transition-all select-none relative",
                      isSelected 
                        ? "bg-blue-100/90 border-blue-400 ring-2 ring-blue-500 shadow-md" 
                        : "bg-white border-slate-200 hover:bg-slate-50 hover:border-slate-300 hover:shadow-xs"
                    )}
                  >
                    <Folder className="h-12 w-12 text-amber-500 fill-amber-500/20 mb-2" />
                    <span className="text-xs font-semibold text-slate-800 truncate max-w-full px-1">
                      {folder.name}
                    </span>
                    <span className="text-[10px] text-slate-400 mt-0.5">Map</span>
                  </div>
                )
              })}

              {filteredFiles.map(file => {
                const isSelected = selectedIds.has(file.id)
                const typeInfo = getFileTypeInfo(file.name, file.file_type)
                const ctrl = getDocumentControlInfo(file)
                const isDocx = file.name.toLowerCase().endsWith('.docx')

                return (
                  <div
                    key={file.id}
                    onClick={(e) => toggleSelectItem(file.id, e.ctrlKey || e.metaKey, e.shiftKey)}
                    onDoubleClick={() => {
                      if (isDocx && isMdrContext) {
                        handleOpenOnlineEditor(file)
                      } else {
                        setPreviewFile(file)
                      }
                    }}
                    className={cn(
                      "flex flex-col items-center p-3 rounded-xl border text-center cursor-pointer transition-all select-none relative group",
                      isSelected 
                        ? "bg-blue-100/90 border-blue-400 ring-2 ring-blue-500 shadow-md" 
                        : "bg-white border-slate-200 hover:bg-slate-50 hover:border-slate-300 hover:shadow-xs"
                    )}
                  >
                    <div className={cn("h-12 w-12 rounded-xl flex items-center justify-center mb-2", typeInfo.color)}>
                      <typeInfo.icon className="h-6 w-6" />
                    </div>
                    <span className="text-xs font-semibold text-slate-800 truncate max-w-full px-1 group-hover:text-blue-600" title={file.name}>
                      {file.name}
                    </span>
                    <div className="flex items-center gap-1 mt-1">
                      <span className="text-[10px] font-mono font-bold text-slate-500">v{ctrl.version}</span>
                      {isMdrContext && (
                        <span className={cn(
                          "text-[9px] font-extrabold uppercase px-1.5 py-0.2 rounded leading-tight",
                          ctrl.status === 'released' ? "bg-emerald-100 text-emerald-800" : ctrl.status === 'in_review' ? "bg-blue-100 text-blue-800" : "bg-amber-100 text-amber-800"
                        )}>
                          {ctrl.status === 'released' ? 'Vrijgegeven' : ctrl.status === 'in_review' ? 'Review' : 'Concept'}
                        </span>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* === C. RIGHT DETAILS & PREVIEW PANE (Voorbeeldvenster in Verkenner) === */}
        {showPreviewPane && (
          <div className="w-80 border-l border-slate-200 bg-[#FAFAFA] flex flex-col shrink-0 overflow-y-auto custom-scrollbar select-none p-4 space-y-4">
            {selectedItem ? (
              selectedItem.type === 'file' ? (
                /* File Details Card */
                (() => {
                  const file = selectedItem.raw
                  const ctrl = getDocumentControlInfo(file)
                  const typeInfo = getFileTypeInfo(file.name, file.file_type)
                  const isDocx = file.name.toLowerCase().endsWith('.docx')

                  return (
                    <div className="space-y-4 animate-in fade-in duration-150">
                      {/* Big Icon & Title */}
                      <div className="flex flex-col items-center text-center p-4 bg-white rounded-2xl border border-slate-200 shadow-2xs space-y-2">
                        <div className={cn("h-16 w-16 rounded-2xl flex items-center justify-center shadow-inner", typeInfo.color)}>
                          <typeInfo.icon className="h-8 w-8" />
                        </div>
                        <h4 className="font-bold text-sm text-slate-900 leading-snug break-all px-1" title={file.name}>
                          {file.name}
                        </h4>
                        
                        {isMdrContext && (
                          <div className="mt-1">
                            {ctrl.status === 'released' ? (
                              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">
                                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                                🟢 VRIJGEGEVEN v{ctrl.version}
                              </span>
                            ) : ctrl.status === 'in_review' ? (
                              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase px-2.5 py-1 rounded-full bg-blue-100 text-blue-800 border border-blue-300">
                                <span className="h-2 w-2 rounded-full bg-blue-500 animate-pulse" />
                                🔵 IN REVIEW (v{ctrl.version})
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 border border-amber-300">
                                <span className="h-2 w-2 rounded-full bg-amber-500" />
                                🟡 CONCEPT (v{ctrl.version})
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Primary MDR Action Buttons */}
                      <div className="space-y-2">
                        {isDocx && isMdrContext && (
                          <Button
                            size="default"
                            onClick={() => handleOpenOnlineEditor(file)}
                            className="w-full h-10 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold shadow-md shadow-blue-500/20 flex items-center justify-center gap-2 cursor-pointer"
                          >
                            {canEdit ? <PenTool className="h-4 w-4" /> : <BookOpen className="h-4 w-4" />}
                            <span>{canEdit ? 'Bewerken in Word Editor' : 'Document lezen'}</span>
                          </Button>
                        )}

                        {access && (
                          <Button
                            size="default"
                            variant="outline"
                            onClick={() => setCommentsDoc(file)}
                            className="w-full h-9 rounded-xl border-[#11A99A]/50 text-[#0b7d72] bg-[#11A99A]/10 hover:bg-[#11A99A]/20 font-bold flex items-center justify-center gap-2 cursor-pointer"
                          >
                            <MessageSquare className="h-4 w-4" />
                            <span>
                              {isAuditor ? 'Opmerking plaatsen' : 'Opmerkingen'}
                              {commentCounts[file.id] ? ` (${commentCounts[file.id]} open)` : ''}
                            </span>
                          </Button>
                        )}

                        {canEdit && isMdrContext && ctrl.status !== 'released' && (
                          <Button
                            size="default"
                            variant="outline"
                            onClick={() => handleOpenApproveModal(file)}
                            className="w-full h-9 rounded-xl border-emerald-300 text-emerald-800 bg-emerald-50/80 hover:bg-emerald-100 font-bold flex items-center justify-center gap-2 cursor-pointer"
                          >
                            <Award className="h-4 w-4 text-emerald-600" />
                            <span>Keuren & Vrijgeven (v1.0)</span>
                          </Button>
                        )}

                        {canEdit && isMdrContext && ctrl.status === 'released' && (
                          <Button
                            size="default"
                            variant="outline"
                            onClick={() => handleOpenDcrModal(file)}
                            className="w-full h-9 rounded-xl border-amber-300 text-amber-900 bg-amber-50/80 hover:bg-amber-100 font-bold flex items-center justify-center gap-2 cursor-pointer"
                          >
                            <GitPullRequest className="h-4 w-4 text-amber-600" />
                            <span>Wijziging Aanvragen (DCR)</span>
                          </Button>
                        )}

                        <div className="grid grid-cols-2 gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleDownloadAsPdf(file)}
                            disabled={downloadingPdfId === file.id}
                            className="rounded-xl h-8 text-xs font-bold bg-rose-50/70 hover:bg-rose-100 text-rose-800 border-rose-200 cursor-pointer"
                            title="Download direct als opgemaakt PDF document"
                          >
                            {downloadingPdfId === file.id ? (
                              <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin text-rose-600" />
                            ) : (
                              <FileText className="h-3.5 w-3.5 mr-1 text-rose-600" />
                            )}
                            PDF Download
                          </Button>

                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handlePrintVectorPdf(file)}
                            className="rounded-xl h-8 text-xs font-bold bg-blue-50/70 hover:bg-blue-100 text-blue-800 border-blue-200 cursor-pointer"
                            title="Opslaan als 100% haarscherpe Vector PDF of direct afdrukken"
                          >
                            <Printer className="h-3.5 w-3.5 mr-1 text-blue-600" />
                            Vector PDF
                          </Button>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => downloadSingleFile(file.file_url, file.name)}
                            className="rounded-xl h-8 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                            title="Download bronbestand (.docx)"
                          >
                            <Download className="h-3.5 w-3.5 mr-1 text-blue-600" />
                            Word (.docx)
                          </Button>

                          {isMdrContext && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleOpenHistoryModal(file)}
                              className="rounded-xl h-8 text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                              title="Versiehistorie en audit trail bekijken"
                            >
                              <History className="h-3.5 w-3.5 mr-1" />
                              Historie
                            </Button>
                          )}
                        </div>
                      </div>

                      {/* Metadata Properties Table */}
                      <div className="bg-white rounded-xl border border-slate-200 p-3 space-y-2.5 text-xs">
                        <h5 className="font-bold text-[11px] text-slate-500 uppercase tracking-wider">
                          Eigenschappen
                        </h5>
                        <div className="space-y-1.5 text-slate-700">
                          <div className="flex justify-between py-1 border-b border-slate-100">
                            <span className="text-slate-400">Type:</span>
                            <span className="font-medium">{typeInfo.label}</span>
                          </div>
                          <div className="flex justify-between py-1 border-b border-slate-100">
                            <span className="text-slate-400">Versie:</span>
                            <span className="font-bold font-mono">v{ctrl.version}</span>
                          </div>
                          <div className="flex justify-between py-1 border-b border-slate-100">
                            <span className="text-slate-400">Aangepast door:</span>
                            <span className="font-medium">{ctrl.lastModifiedBy}</span>
                          </div>
                          <div className="flex justify-between py-1 border-b border-slate-100">
                            <span className="text-slate-400">Documentdatum:</span>
                            <span className="font-mono font-medium">{ctrl.docDate || '28-09-2026'}</span>
                          </div>
                          <div className="flex justify-between py-1">
                            <span className="text-slate-400">Laatst bewerkt:</span>
                            <span className="font-mono text-slate-500">
                              {ctrl.lastModifiedAt ? new Date(ctrl.lastModifiedAt).toLocaleString('nl-NL', { dateStyle: 'short', timeStyle: 'short' }) : '28-09-2026'}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  )
                })()
              ) : (
                /* Folder Details Card */
                <div className="space-y-4">
                  <div className="flex flex-col items-center text-center p-4 bg-white rounded-2xl border border-slate-200 shadow-2xs space-y-2">
                    <Folder className="h-16 w-16 text-amber-500 fill-amber-500/20" />
                    <h4 className="font-bold text-sm text-slate-900">{selectedItem.name}</h4>
                    <span className="text-xs text-slate-400">Bestandsmap</span>
                  </div>
                  <Button
                    size="default"
                    onClick={() => navigateToFolder(selectedItem.id)}
                    className="w-full rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold"
                  >
                    Map openen
                  </Button>
                </div>
              )
            ) : (
              /* No item selected: Folder overview */
              <div className="h-full flex flex-col items-center justify-center text-center p-4 text-slate-400 space-y-3">
                <PanelRight className="h-10 w-10 text-slate-300" />
                <div>
                  <p className="text-xs font-bold text-slate-700">Selecteer een bestand</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Selecteer een document om direct eigenschappen, keuring en Word-opties te bekijken.
                  </p>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 5. BOTTOM WINDOWS STATUS BAR */}
      <div className="px-4 py-1.5 bg-[#EBEBEB] border-t border-slate-300 flex items-center justify-between text-[11px] text-slate-600 shrink-0 select-none">
        <div className="flex items-center gap-3">
          <span>{filteredFolders.length + filteredFiles.length} item(s)</span>
          {selectedIds.size > 0 && (
            <>
              <span>•</span>
              <span className="font-bold text-blue-800 bg-blue-100 px-1.5 py-0.2 rounded">
                {selectedIds.size} geselecteerd
              </span>
            </>
          )}
        </div>
        <div className="flex items-center gap-3 font-mono text-[10px]">
          <span>ISO 13485:2016 Compliant</span>
          <span>•</span>
          <span>MDR 2017/745</span>
        </div>
      </div>

      {/* MODALS */}
      {/* 1. Online Word Document Editor Modal */}
      {editingDoc && (
        <OnlineDocumentEditor
          documentId={editingDoc.doc.id}
          documentName={editingDoc.doc.name}
          fileUrl={editingDoc.doc.file_url}
          initialControl={editingDoc.control}
          currentUserEmail={userEmail}
          readOnly={!canEdit}
          access={access}
          onClose={() => {
            setEditingDoc(null)
            loadData(currentFolderId, true)
            refreshCommentCounts()
          }}
          onSaveSuccess={(updated) => {
            setControlMap(prev => ({ ...prev, [editingDoc.doc.id]: updated }))
            setEditingDoc(prev => prev ? { ...prev, control: updated } : null)
            loadData(currentFolderId, true)
          }}
        />
      )}

      {/* 2. Document Approval Modal */}
      {approvingDoc && (
        <DocumentApprovalModal
          documentId={approvingDoc.doc.id}
          documentName={approvingDoc.doc.name}
          control={approvingDoc.control}
          currentUserEmail={userEmail}
          onClose={() => setApprovingDoc(null)}
          onApprovalSuccess={(updated) => {
            setControlMap(prev => ({ ...prev, [approvingDoc.doc.id]: updated }))
            loadData()
          }}
        />
      )}

      {/* 3. DCR Modal */}
      {dcrDoc && (
        <DcrModal
          documentId={dcrDoc.doc.id}
          documentName={dcrDoc.doc.name}
          control={dcrDoc.control}
          currentUserEmail={userEmail}
          onClose={() => setDcrDoc(null)}
          onDcrSuccess={(updated) => {
            setControlMap(prev => ({ ...prev, [dcrDoc.doc.id]: updated }))
            setEditingDoc({ doc: dcrDoc.doc, control: updated })
            loadData()
          }}
        />
      )}

      {/* 4. Version History Modal */}
      {historyDoc && (
        <VersionHistoryModal
          documentName={historyDoc.doc.name}
          control={historyDoc.control}
          onClose={() => setHistoryDoc(null)}
        />
      )}

      {/* Opmerkingen-paneel (zijlade) */}
      {commentsDoc && access && (
        <div className="fixed inset-0 z-50 bg-slate-900/30 backdrop-blur-xs flex justify-end" onClick={() => { setCommentsDoc(null); refreshCommentCounts() }}>
          <div className="w-full max-w-md h-full bg-white shadow-2xl animate-in slide-in-from-right duration-200" onClick={(e) => e.stopPropagation()}>
            <CommentsPanel
              documentId={commentsDoc.id}
              documentName={commentsDoc.name}
              documentVersion={getDocumentControlInfo(commentsDoc).version}
              access={access}
              onClose={() => { setCommentsDoc(null); refreshCommentCounts() }}
            />
          </div>
        </div>
      )}

      {/* 5. Create / Rename / Delete Dialog */}
      {modalState && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl p-6 shadow-2xl border w-full max-w-md space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-bold text-base text-slate-800">
                {modalState.type === 'create_folder' && 'Nieuwe map aanmaken'}
                {modalState.type === 'rename_folder' && 'Mapnaam wijzigen'}
                {modalState.type === 'rename_file' && 'Bestandsnaam wijzigen'}
                {modalState.type === 'delete' && 'Item verwijderen'}
              </h3>
              <button type="button" onClick={() => setModalState(null)} className="text-slate-400 hover:text-slate-700">
                <X className="h-4 w-4" />
              </button>
            </div>

            {modalState.type === 'delete' ? (
              <div className="space-y-4">
                <p className="text-sm text-slate-600">
                  Weet je zeker dat je <strong>&ldquo;{modalState.currentName}&rdquo;</strong> wilt verwijderen?
                </p>
                <div className="flex justify-end gap-2">
                  <Button variant="outline" onClick={() => setModalState(null)}>Annuleren</Button>
                  <Button variant="destructive" onClick={handleModalSubmit}>Verwijderen</Button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleModalSubmit} className="space-y-4">
                <Input
                  ref={modalInputRef}
                  value={modalInput}
                  onChange={(e) => setModalInput(e.target.value)}
                  placeholder="Typ een naam..."
                  className="rounded-xl h-10"
                />
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" onClick={() => setModalState(null)}>Annuleren</Button>
                  <Button type="submit" variant="default" disabled={!modalInput.trim()}>Opslaan</Button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* 6. Bulk Delete Modal */}
      {showBulkDeleteModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl p-6 shadow-2xl border w-full max-w-md space-y-4">
            <h3 className="font-bold text-base text-slate-800">Geselecteerde items verwijderen</h3>
            <p className="text-sm text-slate-600">
              Weet je zeker dat je alle <strong>{selectedIds.size} geselecteerde items</strong> wilt verwijderen?
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setShowBulkDeleteModal(false)}>Annuleren</Button>
              <Button variant="destructive" onClick={executeBulkDelete}>Verwijderen</Button>
            </div>
          </div>
        </div>
      )}

      {/* 7. Bulk Move Modal */}
      {showBulkMoveModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl p-6 shadow-2xl border w-full max-w-md space-y-4">
            <h3 className="font-bold text-base text-slate-800">Verplaats {selectedIds.size} item(s)</h3>
            <div className="max-h-60 overflow-y-auto border rounded-xl p-2 space-y-1 bg-slate-50 text-xs">
              <div 
                onClick={() => setTargetMoveFolderId(null)}
                className={cn("p-2 rounded-lg cursor-pointer flex items-center gap-2", targetMoveFolderId === null ? "bg-blue-600 text-white font-bold" : "hover:bg-slate-200")}
              >
                <Folder className="h-4 w-4" />
                <span>Deze PC (Hoofdmap)</span>
              </div>
              {allFoldersList.map(folder => (
                <div 
                  key={folder.id}
                  onClick={() => setTargetMoveFolderId(folder.id)}
                  className={cn("p-2 rounded-lg cursor-pointer flex items-center gap-2 truncate", targetMoveFolderId === folder.id ? "bg-blue-600 text-white font-bold" : "hover:bg-slate-200")}
                >
                  <Folder className="h-4 w-4 shrink-0 opacity-80" />
                  <span className="truncate">{folder.name}</span>
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setShowBulkMoveModal(false)}>Annuleren</Button>
              <Button variant="default" onClick={executeBulkMove}>Verplaatsen</Button>
            </div>
          </div>
        </div>
      )}

      {/* 8. File Preview Modal (PDF, Images, Video, Audio) */}
      {previewFile && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex flex-col items-center justify-center p-4 sm:p-6 animate-in fade-in duration-150">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-5xl h-[85vh] flex flex-col overflow-hidden shadow-2xl">
            {/* Modal Header */}
            <div className="px-4 py-3 bg-slate-900 border-b border-slate-800 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <FileText className="h-5 w-5 text-blue-400 shrink-0" />
                <span className="font-bold text-sm text-white truncate">{previewFile.name}</span>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => handleDownloadAsPdf(previewFile)}
                  disabled={downloadingPdfId === previewFile.id}
                  className="h-8 text-xs border-rose-500/40 bg-rose-950/40 text-rose-200 hover:text-white hover:bg-rose-900/60 font-semibold"
                  title="Download direct als PDF"
                >
                  {downloadingPdfId === previewFile.id ? (
                    <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin text-rose-400" />
                  ) : (
                    <FileText className="h-3.5 w-3.5 mr-1 text-rose-400" />
                  )}
                  PDF Download
                </Button>

                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => downloadSingleFile(previewFile.file_url, previewFile.name)}
                  className="h-8 text-xs border-slate-700 bg-slate-800 text-slate-200 hover:text-white"
                >
                  <Download className="h-3.5 w-3.5 mr-1 text-emerald-400" />
                  Download
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => window.open(fileProxyUrl(previewFile.file_url), '_blank')}
                  className="h-8 w-8 p-0 text-slate-400 hover:text-white"
                >
                  <ExternalLink className="h-4 w-4" />
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setPreviewFile(null)}
                  className="h-8 w-8 p-0 text-slate-400 hover:text-white hover:bg-rose-500/20"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </div>

            {/* Modal Body */}
            <div className="flex-1 w-full h-full min-h-0 bg-slate-950 flex items-center justify-center relative overflow-hidden">
              {(() => {
                const ext = previewFile.name.split('.').pop()?.toLowerCase() || ''
                const type = (previewFile.file_type || '').toLowerCase()

                if (ext === 'pdf' || type.includes('pdf')) {
                  return (
                    <iframe
                      src={`${fileProxyUrl(previewFile.file_url)}#toolbar=1`}
                      className="w-full h-full border-0 bg-slate-900"
                      title={previewFile.name}
                    />
                  )
                }

                if (type.includes('image') || ['jpg', 'jpeg', 'png', 'webp', 'svg', 'gif', 'bmp', 'ico'].includes(ext)) {
                  return (
                    <div className="w-full h-full flex items-center justify-center p-4">
                      <img
                        src={fileProxyUrl(previewFile.file_url)}
                        alt={previewFile.name}
                        className="max-h-full max-w-full object-contain rounded-xl shadow-2xl"
                      />
                    </div>
                  )
                }

                if (type.includes('video') || ['mp4', 'webm', 'mov', 'mkv', 'avi'].includes(ext)) {
                  return (
                    <div className="w-full h-full flex items-center justify-center p-6 bg-black">
                      <video src={fileProxyUrl(previewFile.file_url)} controls autoPlay className="max-h-full max-w-full rounded-2xl shadow-2xl" />
                    </div>
                  )
                }

                if (type.includes('audio') || ['mp3', 'wav', 'ogg', 'm4a', 'flac'].includes(ext)) {
                  return (
                    <div className="w-full h-full flex flex-col items-center justify-center p-8 bg-slate-900 text-white gap-6">
                      <Music className="h-16 w-16 text-pink-400 animate-pulse" />
                      <h4 className="text-lg font-bold">{previewFile.name}</h4>
                      <audio src={fileProxyUrl(previewFile.file_url)} controls autoPlay className="w-full max-w-md rounded-xl" />
                    </div>
                  )
                }

                return (
                  <div className="flex flex-col items-center justify-center p-8 text-center space-y-4 text-white">
                    <LucideFile className="h-16 w-16 text-slate-400" />
                    <h4 className="text-base font-bold">{previewFile.name}</h4>
                    <p className="text-xs text-slate-400 max-w-sm">
                      Dit bestandstype ({ext.toUpperCase()}) heeft geen directe voorbeeldweergave. Download het bestand om het te openen.
                    </p>
                    <Button
                      onClick={() => downloadSingleFile(previewFile.file_url, previewFile.name)}
                      className="rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold h-10 px-5"
                    >
                      <Download className="h-4 w-4 mr-2" />
                      Download {previewFile.name}
                    </Button>
                  </div>
                )
              })()}
            </div>
          </div>
        </div>
      )}

      {/* 9. Progress / Notification Toast Overlay */}
      {(uploadProgress || status) && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white p-4 rounded-2xl shadow-2xl max-w-sm flex items-center gap-3 animate-in slide-in-from-bottom duration-200">
          {uploadProgress ? (
            <>
              <Loader2 className="h-5 w-5 animate-spin text-blue-400 shrink-0" />
              <div className="min-w-0 text-xs">
                <p className="font-bold truncate">{uploadProgress.fileName}</p>
                <p className="text-slate-400">{uploadProgress.current} van {uploadProgress.total} items</p>
              </div>
            </>
          ) : status && (
            <>
              {status.type === 'success' ? (
                <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" />
              ) : (
                <span className="h-5 w-5 bg-red-500 text-white rounded-full flex items-center justify-center font-bold text-xs shrink-0">!</span>
              )}
              <div className="min-w-0 text-xs flex-1">
                <p className="font-medium leading-snug">{status.message}</p>
              </div>
              <button type="button" onClick={() => setStatus(null)} className="text-slate-400 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </>
          )}
        </div>
      )}
    </div>
  )
}