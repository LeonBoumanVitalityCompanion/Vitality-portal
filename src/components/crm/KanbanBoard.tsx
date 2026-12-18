'use client'

import { useState, useEffect } from 'react'
import { DragDropContext, Droppable, Draggable, DropResult } from '@hello-pangea/dnd'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'

type KanbanItem = {
  id: string
  title: string
  description?: string
  status: string
  [key: string]: any
}

type KanbanColumn = {
  id: string
  name: string
  color: string
}

type KanbanBoardProps = {
  items: KanbanItem[]
  columns: KanbanColumn[]
  onMove: (itemId: string, newStatus: string) => Promise<any>
  type: 'sales' | 'production'
}

export function KanbanBoard({ items, columns, onMove, type }: KanbanBoardProps) {
  const [data, setData] = useState<Record<string, KanbanItem[]>>({})
  const [isReady, setIsReady] = useState(false)

  // Wait for client-side hydration
  useEffect(() => {
    const grouped = columns.reduce((acc, col) => {
      acc[col.id] = items.filter(item => item.status === col.id)
      return acc
    }, {} as Record<string, KanbanItem[]>)
    
    setData(grouped)
    setIsReady(true)
  }, [items, columns])

  const onDragEnd = async (result: DropResult) => {
    const { source, destination, draggableId } = result

    if (!destination) return
    if (source.droppableId === destination.droppableId && source.index === destination.index) return

    const sourceCol = source.droppableId
    const destCol = destination.droppableId

    // Local update for snappiness
    const newData = { ...data }
    const [movedItem] = newData[sourceCol].splice(source.index, 1)
    newData[destCol].splice(destination.index, 0, { ...movedItem, status: destCol })
    setData(newData)

    // DB update
    try {
      await onMove(draggableId, destCol)
    } catch (error) {
      console.error('Failed to move item', error)
    }
  }

  if (!isReady) return null

  return (
    <DragDropContext onDragEnd={onDragEnd}>
      <div className="flex gap-4 overflow-x-auto pb-4 h-full min-h-[600px]">
        {columns.map((column) => (
          <div key={column.id} className="flex-1 min-w-[280px] max-w-[320px] bg-slate-100/50 rounded-xl p-3 flex flex-col">
            <div className="flex items-center justify-between mb-4 px-2">
              <h3 className="font-semibold text-sm flex items-center gap-2">
                {column.name}
                <Badge variant="secondary" className="text-[10px] h-4 px-1.5">
                  {data[column.id]?.length || 0}
                </Badge>
              </h3>
            </div>

            <Droppable droppableId={column.id}>
              {(provided, snapshot) => (
                <div
                  {...provided.droppableProps}
                  ref={provided.innerRef}
                  className={`flex-1 space-y-3 p-1 rounded-lg transition-colors ${
                    snapshot.isDraggingOver ? 'bg-slate-200/50' : ''
                  }`}
                >
                  {data[column.id]?.map((item, index) => (
                    <Draggable key={item.id} draggableId={item.id} index={index}>
                      {(provided, snapshot) => (
                        <div
                          ref={provided.innerRef}
                          {...provided.draggableProps}
                          {...provided.dragHandleProps}
                          className={`group ${snapshot.isDragging ? 'shadow-2xl' : ''}`}
                        >
                          <Card className="hover:border-primary/30 transition-all cursor-grab active:cursor-grabbing border-slate-200/60 shadow-sm">
                            <CardHeader className="p-3 space-y-1">
                              <CardTitle className="text-sm font-semibold leading-tight">
                                {item.title}
                              </CardTitle>
                              {item.customers?.name && (
                                <p className="text-[11px] text-muted-foreground font-medium">
                                  {item.customers.name}
                                </p>
                              )}
                            </CardHeader>
                            <CardContent className="p-3 pt-0">
                              {item.description && (
                                <p className="text-xs text-muted-foreground line-clamp-2 mb-2">
                                  {item.description}
                                </p>
                              )}
                              
                              {/* Type specific rendering */}
                              {type === 'sales' && (
                                <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-50">
                                  <span className="text-[10px] font-bold text-primary bg-primary/5 px-1.5 py-0.5 rounded">
                                    €{Number(item.value).toLocaleString('nl-NL')}
                                  </span>
                                  <span className="text-[10px] text-muted-foreground italic">
                                    {new Date(item.created_at).toLocaleDateString('nl-NL')}
                                  </span>
                                </div>
                              )}

                              {type === 'production' && (
                                <div className="mt-2 pt-2 border-t border-slate-50 flex items-center justify-between">
                                  <span className="text-[10px] text-muted-foreground">
                                    Ingevoerd: {new Date(item.created_at).toLocaleDateString('nl-NL')}
                                  </span>
                                </div>
                              )}
                            </CardContent>
                          </Card>
                        </div>
                      )}
                    </Draggable>
                  ))}
                  {provided.placeholder}
                </div>
              )}
            </Droppable>
          </div>
        ))}
      </div>
    </DragDropContext>
  )
}
