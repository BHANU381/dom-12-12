import { useState } from 'react';
import {
  MOCK_CLINICAL_SCENARIOS,
  runFullMockPipeline,
  runMockStt,
  runMockTextToJson,
} from './services/pipelineService';
import type { PipelineResult } from './types/handover';
import './App.css';

export function App() {
  const [selectedScenarioId, setSelectedScenarioId] = useState(MOCK_CLINICAL_SCENARIOS[0].id);
  const [transcript, setTranscript] = useState('');
  const [sttLatencyMs, setSttLatencyMs] = useState<number | null>(null);
  const [result, setResult] = useState<PipelineResult | null>(null);
  const [status, setStatus] = useState<'idle' | 'recording' | 'parsing'>('idle');

  const selectedScenario =
    MOCK_CLINICAL_SCENARIOS.find((s) => s.id === selectedScenarioId) ?? MOCK_CLINICAL_SCENARIOS[0];

  const handleMockStt = async () => {
    setStatus('recording');
    try {
      const stt = await runMockStt(selectedScenario.transcript);
      setTranscript(stt.transcript);
      setSttLatencyMs(stt.latencyMs);
      setResult(null);
    } finally {
      setStatus('idle');
    }
  };

  const handleTextToJson = async () => {
    if (!transcript.trim()) return;
    setStatus('parsing');
    try {
      const parsed = await runMockTextToJson(transcript);
      setResult(parsed);
    } finally {
      setStatus('idle');
    }
  };

  const handleRunFullFlow = async () => {
    setStatus('recording');
    try {
      const full = await runFullMockPipeline(selectedScenario.transcript);
      setTranscript(full.transcript ?? '');
      setSttLatencyMs(null);
      setResult(full);
    } finally {
      setStatus('idle');
    }
  };

  return (
    <main className="app-shell">
      <header className="app-header">
        <span className="badge">Offline-First Mock Pipeline</span>
        <h1>HandoverLocal</h1>
        <p className="subtitle">
          Sample on-device flow: Push-to-Talk (Mock STT) &rarr; Clinical Transcript &rarr; Structured JSON
        </p>
      </header>

      <section className="card">
        <div className="card-header">
          <h2>1. Mock Speech-to-Text (STT)</h2>
          {sttLatencyMs !== null && <span className="meta">{sttLatencyMs} ms</span>}
        </div>

        <label className="field-label" htmlFor="scenario-select">
          Mock Audio Scenario
        </label>
        <select
          id="scenario-select"
          value={selectedScenarioId}
          onChange={(e) => setSelectedScenarioId(e.target.value)}
          disabled={status !== 'idle'}
        >
          {MOCK_CLINICAL_SCENARIOS.map((scenario) => (
            <option key={scenario.id} value={scenario.id}>
              {scenario.label}
            </option>
          ))}
        </select>

        <div className="button-row">
          <button type="button" onClick={handleMockStt} disabled={status !== 'idle'}>
            {status === 'recording' ? 'Listening (Mock)...' : 'Simulate STT'}
          </button>
          <button
            type="button"
            className="secondary"
            onClick={handleRunFullFlow}
            disabled={status !== 'idle'}
          >
            Run Full Flow (STT &rarr; JSON)
          </button>
        </div>

        <label className="field-label" htmlFor="transcript-input">
          Transcript (editable)
        </label>
        <textarea
          id="transcript-input"
          rows={4}
          value={transcript}
          onChange={(e) => setTranscript(e.target.value)}
          placeholder="Click 'Simulate STT' or type a clinical handover note..."
        />
      </section>

      <section className="card">
        <div className="card-header">
          <h2>2. Mock Text-to-JSON</h2>
          {result && <span className="meta">Total / Parse: {result.latencyMs} ms</span>}
        </div>

        <button
          type="button"
          onClick={handleTextToJson}
          disabled={status !== 'idle' || !transcript.trim()}
        >
          {status === 'parsing' ? 'Extracting JSON...' : 'Convert Text to JSON'}
        </button>

        {result && (
          <div className="result-block">
            <div className="vitals-grid">
              <div>
                <strong>Time:</strong> {result.form.encounterTime}
              </div>
              <div>
                <strong>Temp:</strong> {result.form.temp}
              </div>
              <div>
                <strong>BP:</strong> {result.form.bp}
              </div>
              <div>
                <strong>HR:</strong> {result.form.hr}
              </div>
            </div>

            <pre className="json-preview">{JSON.stringify(result.form, null, 2)}</pre>
          </div>
        )}
      </section>
    </main>
  );
}

export default App;
