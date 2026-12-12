import { useState } from 'react'
import type { DoctorFormData } from '../types/handover'
import { fields } from '../utils/safeJsonParser'

type Items = DoctorFormData['flags']

function Checklist({ title, items, update }: {
  title: string, items: Items, update: (items: Items) => void
}) {
  const [draft, setDraft] = useState('')
  return <section className={title === 'Red flags' ? 'list flags' : 'list'}>
    <h3 className="between">{title === 'Red flags' ? 'Clinical red flags' : title}
      {title === 'Next actions' && items.some(item => !item.checked) &&
        <small className="pending">{items.filter(item => !item.checked).length} pending</small>}
    </h3>
    {title === 'Red flags' && ['Fever', 'Tachycardia', 'Allergy alert'].map(label => {
      // Review options stay out of the clinical record until explicitly chosen.
      const id = 'review-' + label
      if (items.some(item => item.id !== id && item.label.toLowerCase() === label.toLowerCase())) return null
      const selected = items.some(item => item.id === id)
      return <label className="check" key={id}>
        <input type="checkbox" checked={selected} onChange={() => update(selected
          ? items.filter(item => item.id !== id)
          : [...items, { id, label, checked: true }])} />
        {label}
      </label>
    })}
    {items.filter(item => !item.id.startsWith('review-')).map(item => <label className="check" key={item.id}>
      <input type="checkbox" checked={item.checked} onChange={() =>
        update(items.map(i => i.id === item.id ? { ...i, checked: !i.checked } : i))} />
      {item.label}
    </label>)}
    <form className="row" onSubmit={event => {
      event.preventDefault()
      if (!draft.trim()) return
      update([...items, { id: 'custom-' + Date.now(), label: draft.trim(), checked: false }])
      setDraft('')
    }}>
      <input aria-label={'Add to ' + title} placeholder={title === 'Red flags' ? 'New flag' : 'New action'}
        value={draft} onChange={e => setDraft(e.target.value)} />
      <button disabled={!draft.trim()} aria-label={'Add item to ' + title}>Add</button>
    </form>
  </section>
}

const vitals = [
  { key: 'temp', name: 'Temp', unit: '°C / °F', path: 'M9 14V5a3 3 0 0 1 6 0v9a5 5 0 1 1-6 0M12 10v8' },
  { key: 'bp', name: 'BP', unit: 'mmHg', path: 'M4 18a10 10 0 1 1 16 0H4ZM12 14l4-6M6 12h1M12 6v1' },
  { key: 'hr', name: 'HR', unit: 'bpm', path: 'M2 12h5l3-7 4 14 3-7h5' },
] as const

export default function DoctorForm({ value, update }: {
  value: DoctorFormData, update: (data: DoctorFormData) => void
}) {
  function bind(key: keyof typeof fields) {
    return {
      value: value[key], 'aria-label': fields[key], placeholder: 'Not entered',
      onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        update({ ...value, [key]: event.target.value }),
    }
  }
  return <>
    <div className="fields">
      <h3>Encounter details</h3>
      <label className="between encounter">Encounter time<input {...bind('encounterTime')} /></label>
      <h3>Vital signs</h3>
      <div className="vitals">
        {vitals.map(({ key, name, unit, path }) => <label key={key}>
          <span className="row">
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none"
              stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d={path} /></svg>
            {name}
          </span>
          <input {...bind(key)} placeholder="—" />
          <span className="unit">{/(?:[°\d]\s*[cf]|bpm|mmhg)$/i.test(value[key].trim())
            ? fields[key] : unit}</span>
        </label>)}
      </div>
      <h3><label htmlFor="symptoms">Clinical symptoms</label></h3>
      <textarea id="symptoms" rows={2} {...bind('symptoms')} />
      <h3>Medications and allergies</h3>
      <label>Medications taken<textarea rows={2} {...bind('medicationsTaken')} /></label>
      <label className="allergy">Allergies<textarea rows={2} {...bind('allergies')} /></label>
    </div>
    <div className="lists">
      <Checklist title="Red flags" items={value.flags} update={flags => update({ ...value, flags })} />
      <Checklist title="Next actions" items={value.nextActions} update={nextActions => update({ ...value, nextActions })} />
    </div>
  </>
}
