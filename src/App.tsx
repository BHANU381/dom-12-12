import { useEffect, useRef, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import DoctorForm from './components/DoctorForm'
import { MOCK_CLINICAL_SCENARIOS as samples, runMockStt, runMockTextToJson } from './services/pipelineService'
import { emptyForm, fields, safeJsonParser } from './utils/safeJsonParser'
import { readNotes, saveNote, type SavedNote } from './utils/localStorageNotes'
import type { DoctorFormData } from './types/handover'

const native = Capacitor.isNativePlatform()
const available = Capacitor.isPluginAvailable('LocalPipeline')
const mode = native ? (available ? 'Native · Mock' : 'Native · Mock fallback') : 'Web · Mock'

// The mock inserts normal vitals and suggests actions even when absent.
// Accept only explicitly labelled text and never infer checklist selections.
function fromNote(note: string, mock?: DoctorFormData): DoctorFormData {
  const capture = (pattern: RegExp) => note.match(pattern)?.[1]?.trim() ?? ''
  const section = (label: string) => capture(new RegExp(
    '(?:^|[.;\\n]\\s*)' + label + '\\s*:\\s*([^;\\n]*?)(?=\\.(?:\\s|$)|[;\\n]|$)', 'i'))
  const confirmed = (key: keyof typeof fields, pattern: RegExp) => {
    const text = capture(pattern)
    return !mock || mock[key].trim() === text ? text : ''
  }
  const checklist = (text: string) => text.split(/,\s+/).filter(Boolean)
    .map((label, index) => ({ id: String(index), label, checked: false }))
  return {
    encounterTime: confirmed('encounterTime', /\b(?:arrived at|encounter time:?)\s+(\d{1,2}:\d{2}(?:\s*[ap]m)?)(?=[\s,.;]|$)/i),
    temp: confirmed('temp', /\btemp(?:erature)?[: ]+(\d+(?:\.\d+)?(?:\s*°?[CF])?)(?=[,;\n]|\.(?:\s|$)|$)/i),
    bp: confirmed('bp', /\bBP[: ]+(\d+\s*\/\s*\d+)\b/i),
    hr: confirmed('hr', /\bHR[: ]+(\d+(?:\s*bpm)?)(?=[,;\n]|\.(?:\s|$)|$)/i),
    symptoms: section('symptoms?') || capture(/\barrived at \d{1,2}:\d{2} with (.+?)(?=\.(?:\s|$)|$)/i),
    medicationsTaken: section('medications?(?: taken)?'),
    allergies: section('allerg(?:y|ies)'),
    flags: checklist(section('flags')),
    nextActions: checklist(section('next actions')),
    rawFallbackNote: mock?.rawFallbackNote ?? note,
  }
}

function Icon({ path }: { path: string }) {
  return <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24"
    fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
    <path d={path} /></svg>
}

function Duration() {
  const [seconds, setSeconds] = useState(0)
  useEffect(() => {
    const start = performance.now()
    const timer = window.setInterval(() => setSeconds(Math.floor((performance.now() - start) / 1000)), 250)
    return () => clearInterval(timer)
  }, [])
  return <time>{[Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2, '0')).join(':')}</time>
}

export function App() {
  const [note, setNote] = useState('')
  const [form, setForm] = useState(emptyForm)
  const [phase, setPhase] = useState<'idle'|'recording'|'transcribing'|'populating'>('idle')
  const [history, setHistory] = useState<SavedNote[] | null>(null)
  const [message, setMessage] = useState('')
  const [sample, setSample] = useState(samples[0])
  const [source, setSource] = useState('Manual')
  const [latency, setLatency] = useState('')
  const [speech, setSpeech] = useState('')
  const [edited, setEdited] = useState(false)
  const [snapshot, setSnapshot] = useState<string>()
  const [version, setVersion] = useState(0)
  const heading = useRef<HTMLHeadingElement>(null)
  const busy = phase !== 'idle'
  const recording = phase === 'recording'
  const stale = snapshot !== undefined && snapshot !== note
  const hasData = !!note.trim() || Object.values(form).some(v =>
    typeof v === 'string' ? v.trim() : v?.length)
  useEffect(() => {
    document.title = 'MediScribe'
    document.querySelector('link[rel="icon"]')?.remove()
  }, [])

  function replace(text: string, origin: string) {
    setNote(text)
    setSource(origin)
    setForm(emptyForm())
    setVersion(v => v + 1)
    setEdited(false)
    setMessage('')
    setSnapshot(undefined)
    setLatency('')
    setSpeech('')
  }

  function canReplace() {
    return !hasData || window.confirm('Replace the current note and form? Unsaved changes will be lost.')
  }

  async function toggleRecording() {
    if (!recording) {
      if (canReplace()) {
        setMessage('')
        setPhase('recording')
      }
      return
    }
    setPhase('transcribing')
    try {
      if (!available) throw new Error()
      const result = await runMockStt(sample.transcript)
      if (!result.transcript.trim()) throw new Error()
      replace(result.transcript, 'Mock transcription')
      setSpeech('Mock transcription · ' + result.latencyMs + ' ms')
    } catch {
      replace(sample.transcript, 'Demo sample')
      setSpeech('Transcription unavailable. Loaded the demo sample locally.')
    } finally { setPhase('idle') }
  }

  async function populate() {
    if (edited && !window.confirm('Replace your edits and checklist with a new form?')) return
    setPhase('populating')
    setLatency('')
    setMessage('')
    try {
      if (!available) throw new Error()
      const result = await runMockTextToJson(note)
      const parsed = safeJsonParser(result.form, note)
      if (parsed.valid) {
        setForm(fromNote(note, parsed.form))
        setLatency('Mock inference · ' + result.latencyMs + ' ms')
      } else {
        setForm(parsed.form)
        setLatency('Invalid output. Original note retained for manual entry.')
      }
    } catch {
      setForm(fromNote(note))
      setLatency('Mock unavailable · Local text fallback')
    } finally {
      setSnapshot(note)
      setEdited(false)
      setVersion(v => v + 1)
      setPhase('idle')
      requestAnimationFrame(() => {
        heading.current?.focus({ preventScroll: true })
        heading.current?.scrollIntoView({ block: 'start' })
      })
    }
  }

  function showHistory(save = false) {
    try {
      const notes = save ? saveNote({ savedAt: new Date().toISOString(), note, form,
        source: [source, speech, latency].filter(Boolean).join(' · ') }) : readNotes()
      setHistory(notes)
      if (save) {
        replace('', 'Manual')
        setMessage('Handover saved on this device.')
      } else setMessage('')
      window.scrollTo(0, 0)
    } catch {
      setMessage('Local storage unavailable, full or damaged. Your draft is still here.')
      window.scrollTo(0, 0)
    }
  }

  return <>
    <style>{styles}</style>
    <header><div className="wrap between">
      <div className="brand">
        <span className="mark"><Icon path="M4 10V3h10l6 6v12H4v-4M14 3v6h6M1 14h6l2-4 3 8 2-4h3" /></span>
        <div><strong>Medi<span>Scribe</span></strong><p>Speak. Structure. Handover.</p></div>
      </div>
      <button className="plain" disabled={busy} onClick={() => {
        if (history) { setHistory(null); setMessage('') } else showHistory()
      }}><Icon path="M3 4v6h6M3 10a9 9 0 1 1 2 8M12 7v5l3 2" />{history ? 'Back to draft' : 'History'}</button>
    </div></header>
    <main className="wrap">
      <div className="between title"><h1>{history ? 'Handover history' : 'New handover'}</h1>
        <span className="mode">Offline · {mode}</span></div>
      {message && <p role="status" className="notice">{message}</p>}
      {history ? <>
        <p>Stored in local storage on this device.</p>
        {!history.length && <section className="panel">No handovers saved yet.</section>}
        {history.map((entry, i) => <details className="panel" key={i}>
          <summary>
            <time dateTime={entry.savedAt}>{new Date(entry.savedAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</time>
            <p className="preview">{entry.note.trim() || entry.form.symptoms || 'Manual handover'}</p>
          </summary>
          <p className="origin">{entry.source}</p>
          <h3>Clinical note</h3><p>{entry.note || '—'}</p>
          {Object.entries(fields).map(([key, title]) => <div key={key}><h3>{title}</h3>
            <p>{entry.form[key as keyof typeof fields] || '—'}</p></div>)}
          {(['flags','nextActions'] as const).map(key => <div key={key}>
            <h3>{key === 'flags' ? 'Red flags' : 'Next actions'}</h3>
            {entry.form[key].map(item => <p key={item.id}>{item.checked ? '☑' : '☐'} {item.label}</p>)}
          </div>)}
          {entry.form.rawFallbackNote && entry.form.rawFallbackNote !== entry.note &&
            <p>Original input — {entry.form.rawFallbackNote}</p>}
        </details>)}
      </> : <div className="layout">
        <section className="panel capture">
          <h2><b>01</b>Clinical capture</h2>
          <div className={recording ? 'voice active' : 'voice'}>
            <div className="between">
              <strong role="status">{recording ? 'Recording · Mock' :
                phase === 'transcribing' ? 'Transcribing sample…' :
                phase === 'populating' ? 'Extracting clinical information…' : 'Voice simulation'}</strong>
              {recording ? <Duration /> : <span>Mic off</span>}
            </div>
            <div className="row sound">
              <button className={recording ? 'stop' : 'primary'} disabled={busy && !recording} onClick={toggleRecording}>
                <Icon path={recording ? 'M6 6h12v12H6z' : 'M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zM5 10v1a7 7 0 0 0 14 0v-1M12 18v4M9 22h6'} />
                {recording ? 'Stop' : 'Start'}
              </button>
              <div className="wave" aria-hidden="true">{Array.from({length: 56}, (_, i) =>
                <i key={i} style={{height: 4 + Math.abs(Math.sin(i*.51)*Math.cos(i*.15))*46,
                  animationDelay: -(i%9)*.13 + 's'}} />)}</div>
            </div>
            <p>{recording ? 'Stop to transcribe the selected sample.' : 'Demo script · ' + sample.label}</p>
          </div>
          <h3>Sample notes</h3>
          <div className="row samples">{samples.map(s => <button key={s.id} disabled={busy}
            onClick={() => { if (canReplace()) { setSample(s); replace(s.transcript, 'Demo sample') } }}>
            {s.id === 'respiratory' ? 'Respiratory fever' : s.id === 'chest-pain' ? 'Chest tightness' : s.label}
          </button>)}</div>
          <label className="note">Clinical note <small>{source}</small>
            <textarea rows={5} disabled={busy} spellCheck={false} value={note}
              placeholder="Type the handover here or choose a sample note…"
              onChange={e => { setNote(e.target.value); setMessage('') }} />
          </label>
          {speech && <p>{speech}</p>}
          <button className="primary full" disabled={busy || !note.trim()} onClick={populate}>
            {phase === 'populating' ? 'Extracting clinical information…' : 'Populate Doctor Form'}
            <Icon path="M4 12h16m-6-6 6 6-6 6" /></button>
        </section>
        <section className="panel review">
          <h2 ref={heading} tabIndex={-1}><b>02</b>Doctor form</h2>
          <p role="status">{stale ? 'Note changed. Populate again or confirm your edits below.' : phase === 'populating' ? 'Extracting clinical information…' :
            snapshot !== undefined && !latency.startsWith('Invalid') ? 'Ready for clinician review' : ''}</p>
          {latency && !stale && <p className="origin">{latency}</p>}
          <p>Review every field. Mock extraction may miss details.</p>
          <fieldset disabled={busy}>
          <DoctorForm key={version} value={form} update={value => { setForm(value); setEdited(true) }} />
          {stale && <button onClick={() => { setSnapshot(note); setEdited(true) }}>Keep form for edited note</button>}
          </fieldset>
          <div className="save">
          <button className="primary full" disabled={busy || !hasData || stale} onClick={() => showHistory(true)}>
            <Icon path="M5 3h11l5 5v13H3V3zM8 3v6h8V3M8 21v-7h8v7" />Save Handover</button>
          <p className="center">Saved locally in unencrypted browser storage.</p>
          </div>
        </section>
      </div>}
    </main>
  </>
}

export default App

const styles = `
:root { color-scheme:light; --ink:#102A43; --teal:#007F78; --line:#d9e4e7;
background:#F5F8FA;color:var(--ink);font:16px/1.5 system-ui,sans-serif;letter-spacing:normal }
#root {width:100%;border:0;text-align:left}
* {box-sizing:border-box}
.wrap {width:min(1080px,94%);margin:auto}
header {background:white;border-bottom:1px solid var(--line);padding:calc(12px + env(safe-area-inset-top)) 0 12px}
.row,.between,h2,.brand,button,.mark,.check,.wave {display:flex;align-items:center;gap:9px}
.between {justify-content:space-between;flex-wrap:wrap}
.brand {font-size:20px;letter-spacing:-.9px;gap:0}
.brand p {font-size:12px;letter-spacing:0;line-height:1.25}
.brand strong {display:block;line-height:1.2}
.mark svg {width:26px;height:26px}
.brand strong span {color:var(--teal)}
.mark {background:var(--teal);color:white;padding:7px;border-radius:11px;margin-right:8px}
.title {margin:18px 0 14px}
h1,h2,h3 {margin:0;font-weight:680;color:var(--ink)}
h1 {font-size:clamp(20px,3vw,28px);letter-spacing:-.55px;line-height:1.25}
h2 {font-size:19px;letter-spacing:-.5px;margin-bottom:14px}
h2 b,.mode,.notice {background:#ddf5ef;color:#00665c;border-radius:6px;padding:5px 8px;font:600 12px/1.5 system-ui}
.mode:before {content:'●';margin-right:6px;font-size:11px}
.notice {padding:12px 16px;margin-bottom:16px;border-radius:10px}
h3,label,summary {font-size:14px;font-weight:630}
h3,.note {margin:20px 0 8px}
small {float:right;color:var(--teal);font-weight:500}
p {color:#4e6779;font:400 14px/1.5 system-ui;overflow-wrap:anywhere}
p[role=status]:not(:empty) {color:var(--teal);font-weight:600;margin-bottom:6px}
main {padding-bottom:calc(40px + env(safe-area-inset-bottom))}
.layout,.lists {display:grid;gap:18px;align-items:start}
.panel {background:white;border:1px solid var(--line);border-radius:14px;padding:clamp(13px,3.8vw,24px);margin:0;min-width:0;box-shadow:0 4px 12px #15345005}
button,summary,.check {cursor:pointer}
button {justify-content:center;min-height:44px;border:1px solid #bcdad8;border-radius:11px;background:white;color:var(--teal);font:640 14px/1.3 system-ui;padding:10px 14px}
button:hover:enabled {filter:brightness(.95)}
button:disabled {opacity:.58;cursor:default}
button.plain {border:none;padding:5px}
button.primary,.stop {background:white;color:var(--ink)}
.stop {background:#ae303e}
.full {width:100%;margin:18px 0 0}
.voice {background:var(--ink);color:white;border-radius:12px;padding:16px;font-size:15px}
.voice .between span,.voice time {font-size:13px;color:#9ce6de;font-variant-numeric:tabular-nums}
.voice p {font-size:13px;color:#d3e3ee}
.sound {margin:16px 0;gap:17px}
.sound button {width:76px;height:76px;flex:none;border-radius:50%;flex-direction:column;gap:2px;
  padding:0;font-size:14px;box-shadow:0 0 0 5px #ffffff14}
.sound button.primary {color:var(--ink);background:#83e8d6}
.sound svg {width:26px;height:26px}
.wave {flex:1;gap:clamp(2px,.8vw,5px);overflow:hidden;justify-content:center;height:56px}
.wave i {background:#81dfd4;border-radius:3px;min-width:3px}
@media(prefers-reduced-motion:no-preference){
  .active .wave i {animation:pulse .72s ease-in-out infinite alternate}
  @keyframes pulse {from{transform:scaleY(.23)} to{transform:scaleY(1.1)}}
}
.samples {flex-wrap:wrap;gap:7px}
.samples button {font-size:13px;padding:8px 10px;border-radius:8px}
label {display:block;min-width:0}
textarea,input {display:block;width:100%;min-width:0;background:#fff;color:var(--ink);border:1px solid #bdcfd7;border-radius:10px;font:400 16px/1.45 system-ui;padding:10px 11px;resize:vertical}
label textarea,label input {margin-top:6px}
::placeholder {color:#697b89}
:focus-visible {outline:3px solid #13897e;outline-offset:2px}
fieldset {border:none;min-width:0;padding:0;margin:0}
.fields {display:block}
.fields h3,.list h3 {font-size:16px;letter-spacing:-.25px}
.fields h3 {border-top:1px solid var(--line);padding-top:16px;margin:16px 0 10px}
.fields h3 label {font-size:inherit}
.fields .encounter {display:grid;grid-template-columns:1fr 49%}
.encounter input {margin:0}
.vitals {display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}
.vitals label {background:#f5f9fa;border:1px solid var(--line);border-radius:9px;padding:9px 4px 6px;text-align:center}
.vitals .row {justify-content:center;gap:4px;font-size:13px}
.vitals svg {color:var(--teal)}
.vitals input {padding:6px 0;text-align:center;font-weight:650;border:0;border-bottom:1px solid #bed3d8;background:transparent;border-radius:0;margin:0;min-height:44px}
.unit {font-size:12px;font-weight:500;color:#506575}
.allergy {margin-top:12px}
.allergy textarea {border-left:3px solid #526f83}
.flags .check:has(:checked) {color:#a12834;background:#fff4f4}
.flags input {accent-color:#a12834}
.pending {background:#fff3d7;color:#805009;padding:3px 6px;border-radius:4px;font-size:12px}
.origin {font-size:13px;margin:6px 0}
.preview {overflow:hidden;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;margin-top:6px}
.review {padding-bottom:0}
.save {position:sticky;bottom:0;background:white;border-top:1px solid var(--line);
  padding:10px 0 calc(10px + env(safe-area-inset-bottom))}
.save button {margin:0}
html {scroll-padding:16px 0 110px}
@media(max-height:530px){.save {position:static}}
.lists {border-top:1px solid var(--line);margin:20px 0 14px;gap:10px}

.check {min-height:44px;font-weight:500;overflow-wrap:anywhere}
.check input {width:21px;height:21px;margin:0;flex:none;accent-color:var(--teal)}
form {margin-top:8px}
.center {text-align:center;margin-top:10px;font-size:13px}
details.panel {margin-top:12px}
details p {white-space:pre-wrap}
summary {font-size:16px}
@media(min-width:840px){.layout {grid-template-columns: .88fr 1.12fr;gap:24px}.title {margin:34px 0 24px}}
@media(min-width:1000px){.lists {grid-template-columns:1fr 1fr;gap:20px}}
@media(max-width:370px){.brand {font-size:18px}.samples button {padding-inline:8px}.center{font-size:12px}}
`
