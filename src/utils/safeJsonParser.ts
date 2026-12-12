import type { DoctorFormData } from '../types/handover'

export const fields = {
  encounterTime: 'Encounter time', temp: 'Temperature', bp: 'Blood pressure',
  hr: 'Heart rate', symptoms: 'Symptoms', medicationsTaken: 'Medications taken',
  allergies: 'Allergies',
}

export function emptyForm(): DoctorFormData {
  return { encounterTime: '', temp: '', bp: '', hr: '', symptoms: '',
    medicationsTaken: '', allergies: '', flags: [], nextActions: [] }
}

function checklist(value: unknown) {
  if (!Array.isArray(value)) return false
  const ids = new Set<string>()
  for (const item of value) {
    if (!item || typeof item.id !== 'string' || !item.id.trim() || ids.has(item.id)
      || typeof item.label !== 'string' || !item.label.trim()
      || typeof item.checked !== 'boolean') return false
    ids.add(item.id)
  }
  return true
}

export function isForm(value: unknown): value is DoctorFormData {
  if (!value || typeof value !== 'object') return false
  const data = value as Record<string, unknown>
  return Object.keys(fields).every(key => typeof data[key] === 'string')
    && checklist(data.flags) && checklist(data.nextActions)
    && (data.rawFallbackNote === undefined || typeof data.rawFallbackNote === 'string')
}

export function safeJsonParser(input: unknown, note?: string) {
  let value = input
  if (typeof input === 'string') {
    const clean = input.trim().replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/i, '$1')
    try { value = JSON.parse(clean) } catch { value = null }
  }
  if (isForm(value)) return { valid: true, form: value }
  const raw = value && typeof value === 'object' && 'rawFallbackNote' in value
    ? value.rawFallbackNote : undefined
  return { valid: false, form: { ...emptyForm(), rawFallbackNote:
    typeof raw === 'string' ? raw : note ?? (typeof input === 'string' ? input : '') } }
}
