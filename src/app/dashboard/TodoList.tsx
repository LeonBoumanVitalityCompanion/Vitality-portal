'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { addTodo, toggleTodo, deleteTodo } from './todo-actions'
import { Check, Trash2, Plus, Loader2, User2 } from 'lucide-react'
import { toast } from 'sonner'

interface Todo {
  id: string
  text: string
  completed: boolean
  created_at: string
  user_name: string | null
}

export function TodoList({ todos: initialTodos }: { todos: Todo[] }) {
  const [todos, setTodos] = useState<Todo[]>(initialTodos)
  const [input, setInput] = useState('')
  const [isPending, startTransition] = useTransition()
  const router = useRouter()

  const handleAdd = () => {
    if (!input.trim()) return
    const text = input.trim()
    setInput('')

    // Optimistische update: voeg direct toe aan de lokale state
    const tempTodo: Todo = {
      id: `temp-${Date.now()}`,
      text,
      completed: false,
      created_at: new Date().toISOString(),
      user_name: null, // Wordt op server ingevuld
    }
    setTodos(prev => [tempTodo, ...prev])

    startTransition(async () => {
      try {
        await addTodo(text)
        router.refresh() // Haal echte data op (inclusief user_name)
      } catch (err: any) {
        // Rollback bij fout
        setTodos(prev => prev.filter(t => t.id !== tempTodo.id))
        toast.error(err.message || 'Kon de taak niet toevoegen')
      }
    })
  }

  const handleToggle = (id: string, completed: boolean) => {
    const oldTodos = [...todos]
    
    // Optimistische update: verander direct in state
    setTodos(prev => prev.map(t => t.id === id ? { ...t, completed } : t))
    
    startTransition(async () => {
      try {
        await toggleTodo(id, completed)
      } catch (err: any) {
        // Rollback bij fout
        setTodos(oldTodos)
        toast.error(err.message || 'Kon de taak niet bijwerken')
      }
    })
  }

  const handleDelete = (id: string) => {
    const oldTodos = [...todos]
    
    // Optimistische update: verwijder direct uit state
    setTodos(prev => prev.filter(t => t.id !== id))
    
    startTransition(async () => {
      try {
        await deleteTodo(id)
      } catch (err: any) {
        // Rollback bij fout
        setTodos(oldTodos)
        toast.error(err.message || 'Kon de taak niet verwijderen')
      }
    })
  }

  const open = todos.filter(t => !t.completed)
  const done = todos.filter(t => t.completed)

  return (
    <div className="flex flex-col gap-4">
      {/* Input */}
      <div className="flex items-center gap-2">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleAdd()}
          placeholder="Nieuwe taak toevoegen..."
          className="flex-1 h-10 rounded-xl border border-slate-200 bg-slate-50 px-4 text-sm font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition"
        />
        <button
          onClick={handleAdd}
          disabled={isPending || !input.trim()}
          className="h-10 w-10 rounded-xl bg-primary text-white flex items-center justify-center shadow hover:bg-primary/90 active:scale-95 transition disabled:opacity-50"
        >
          {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
        </button>
      </div>

      {/* Open taken */}
      {open.length === 0 && done.length === 0 && (
        <p className="text-center text-sm text-slate-400 py-6">Geen taken. Voeg er één toe! 🎉</p>
      )}

      {open.length > 0 && (
        <div className="space-y-2">
          {open.map(todo => (
            <div
              key={todo.id}
              className="group flex items-center gap-3 rounded-xl border border-slate-100 bg-white px-4 py-3 shadow-sm hover:shadow-md transition-all"
            >
              <button
                onClick={() => handleToggle(todo.id, true)}
                className="flex-shrink-0 w-5 h-5 rounded-full border-2 border-slate-300 hover:border-primary transition group-hover:border-primary"
              />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-slate-800 truncate">{todo.text}</p>
                <div className="flex items-center gap-1 mt-0.5">
                  <User2 className="h-3 w-3 text-slate-400" />
                  <span className="text-[10px] text-slate-400 font-medium">{todo.user_name || 'Onbekend'}</span>
                </div>
              </div>
              <button
                onClick={() => handleDelete(todo.id)}
                className="opacity-0 group-hover:opacity-100 transition text-slate-400 hover:text-red-500"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Afgeronde taken */}
      {done.length > 0 && (
        <div className="space-y-2">
          <p className="text-[10px] uppercase font-bold tracking-widest text-slate-400 px-1">Afgerond ({done.length})</p>
          {done.map(todo => (
            <div
              key={todo.id}
              className="group flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/80 px-4 py-3 transition"
            >
              <button
                onClick={() => handleToggle(todo.id, false)}
                className="flex-shrink-0 w-5 h-5 rounded-full bg-green-100 border-2 border-green-400 flex items-center justify-center"
              >
                <Check className="h-3 w-3 text-green-600" />
              </button>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-slate-400 line-through truncate">{todo.text}</p>
                <div className="flex items-center gap-1 mt-0.5">
                  <User2 className="h-3 w-3 text-slate-300" />
                  <span className="text-[10px] text-slate-400 font-medium">{todo.user_name || 'Onbekend'}</span>
                </div>
              </div>
              <button
                onClick={() => handleDelete(todo.id)}
                className="opacity-0 group-hover:opacity-100 transition text-slate-300 hover:text-red-400"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
