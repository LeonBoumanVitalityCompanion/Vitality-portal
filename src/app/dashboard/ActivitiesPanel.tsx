'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { addActivity, deleteActivity } from './activity-actions'
import { CalendarDays, Clock, Plus, Trash2, User2, Loader2, X, ChevronDown } from 'lucide-react'

interface Activity {
  id: string
  title: string
  description?: string | null
  activity_date: string
  type: string
  user_name: string | null
}

const TYPE_LABELS: Record<string, { label: string; color: string; bg: string }> = {
  afspraak:   { label: 'Afspraak',   color: 'text-blue-700',   bg: 'bg-blue-50 border-blue-200' },
  vergadering: { label: 'Vergadering', color: 'text-purple-700', bg: 'bg-purple-50 border-purple-200' },
  activiteit:  { label: 'Activiteit',  color: 'text-teal-700',   bg: 'bg-teal-50 border-teal-200' },
  herinnering: { label: 'Herinnering', color: 'text-amber-700',  bg: 'bg-amber-50 border-amber-200' },
}

function formatDate(dateStr: string) {
  const d = new Date(dateStr)
  const today = new Date()
  const tomorrow = new Date(today)
  tomorrow.setDate(today.getDate() + 1)

  const isToday = d.toDateString() === today.toDateString()
  const isTomorrow = d.toDateString() === tomorrow.toDateString()

  const time = d.toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' })
  const date = d.toLocaleDateString('nl-NL', { weekday: 'short', day: 'numeric', month: 'short' })

  if (isToday) return { label: `Vandaag om ${time}`, urgent: true }
  if (isTomorrow) return { label: `Morgen om ${time}`, urgent: false }
  return { label: `${date} om ${time}`, urgent: false }
}

export function ActivitiesPanel({ activities: initialActivities }: { activities: Activity[] }) {
  const [activities, setActivities] = useState<Activity[]>(initialActivities)
  const [showForm, setShowForm] = useState(false)
  const [isPending, startTransition] = useTransition()
  const router = useRouter()

  const [form, setForm] = useState({
    title: '',
    description: '',
    activity_date: '',
    type: 'afspraak',
  })

  const handleAdd = () => {
    if (!form.title.trim() || !form.activity_date) return

    // Optimistic update
    const temp: Activity = {
      id: `temp-${Date.now()}`,
      title: form.title,
      description: form.description || null,
      activity_date: form.activity_date,
      type: form.type,
      user_name: null,
    }
    setActivities(prev => [...prev, temp].sort((a, b) =>
      new Date(a.activity_date).getTime() - new Date(b.activity_date).getTime()
    ))
    setForm({ title: '', description: '', activity_date: '', type: 'afspraak' })
    setShowForm(false)

    startTransition(async () => {
      await addActivity({
        title: form.title,
        description: form.description || undefined,
        activity_date: form.activity_date,
        type: form.type,
      })
      router.refresh()
    })
  }

  const handleDelete = (id: string) => {
    setActivities(prev => prev.filter(a => a.id !== id))
    startTransition(async () => {
      await deleteActivity(id)
    })
  }

  return (
    <div className="flex flex-col gap-3">
      {/* Add button */}
      <button
        onClick={() => setShowForm(!showForm)}
        className="flex items-center gap-2 text-sm font-bold text-primary hover:text-primary/80 transition"
      >
        {showForm ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
        {showForm ? 'Annuleren' : 'Activiteit toevoegen'}
      </button>

      {/* Form */}
      {showForm && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
          <input
            type="text"
            placeholder="Titel*"
            value={form.title}
            onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
            className="w-full h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/30"
          />
          <textarea
            placeholder="Omschrijving (optioneel)"
            value={form.description}
            onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
            rows={2}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/30 resize-none"
          />
          <div className="flex gap-2">
            <input
              type="datetime-local"
              value={form.activity_date}
              onChange={e => setForm(f => ({ ...f, activity_date: e.target.value }))}
              className="flex-1 h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
            <div className="relative">
              <select
                value={form.type}
                onChange={e => setForm(f => ({ ...f, type: e.target.value }))}
                className="h-9 rounded-lg border border-slate-200 bg-white pl-3 pr-8 text-sm font-medium appearance-none focus:outline-none focus:ring-2 focus:ring-primary/30"
              >
                {Object.entries(TYPE_LABELS).map(([val, { label }]) => (
                  <option key={val} value={val}>{label}</option>
                ))}
              </select>
              <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400 pointer-events-none" />
            </div>
          </div>
          <button
            onClick={handleAdd}
            disabled={isPending || !form.title.trim() || !form.activity_date}
            className="w-full h-9 rounded-lg bg-primary text-white text-sm font-bold hover:bg-primary/90 transition disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            Toevoegen
          </button>
        </div>
      )}

      {/* List */}
      {activities.length === 0 && !showForm && (
        <p className="text-center text-sm text-slate-400 py-6">Geen komende activiteiten gepland.</p>
      )}

      {activities.map(act => {
        const typeInfo = TYPE_LABELS[act.type] || TYPE_LABELS.activiteit
        const { label: dateLabel, urgent } = formatDate(act.activity_date)

        return (
          <div
            key={act.id}
            className="group flex items-start gap-3 rounded-xl border border-slate-100 bg-white px-4 py-3 shadow-sm hover:shadow-md transition-all"
          >
            {/* Date indicator */}
            <div className="flex-shrink-0 flex flex-col items-center justify-center w-10 pt-0.5">
              <CalendarDays className={`h-5 w-5 ${urgent ? 'text-red-500' : 'text-slate-400'}`} />
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-bold text-slate-800 truncate">{act.title}</span>
                <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${typeInfo.bg} ${typeInfo.color}`}>
                  {typeInfo.label}
                </span>
              </div>
              {act.description && (
                <p className="text-xs text-slate-500 mt-0.5 truncate">{act.description}</p>
              )}
              <div className="flex items-center gap-3 mt-1">
                <div className={`flex items-center gap-1 text-[11px] font-semibold ${urgent ? 'text-red-500' : 'text-slate-400'}`}>
                  <Clock className="h-3 w-3" />
                  {dateLabel}
                </div>
                {act.user_name && (
                  <div className="flex items-center gap-1 text-[10px] text-slate-400">
                    <User2 className="h-3 w-3" />
                    {act.user_name}
                  </div>
                )}
              </div>
            </div>

            <button
              onClick={() => handleDelete(act.id)}
              className="opacity-0 group-hover:opacity-100 transition text-slate-300 hover:text-red-500 mt-0.5"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        )
      })}
    </div>
  )
}
