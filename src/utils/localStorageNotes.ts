import type { DoctorFormData } from '../types/handover'
import { isForm } from './safeJsonParser'

const key = 'handoverlocal.notes.v1'

export interface SavedNote {
  savedAt: string
  note: string
  form: DoctorFormData
  source: string
}

export function readNotes(): SavedNote[] {
  const data: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
  if (!Array.isArray(data) || !data.every(row => row && typeof row.note === 'string'
    && typeof row.source === 'string' && typeof row.savedAt === 'string'
    && Number.isFinite(Date.parse(row.savedAt)) && isForm(row.form))) {
    throw new Error('Unreadable handover history')
  }
  return data
}

export function saveNote(entry: SavedNote) {
  const notes = [entry, ...readNotes()]
  localStorage.setItem(key, JSON.stringify(notes))
  return notes
}
