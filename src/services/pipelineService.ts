import { LocalPipeline } from '../plugins/localPipeline';
import type { PipelineResult } from '../types/handover';

export const MOCK_CLINICAL_SCENARIOS: { id: string; label: string; transcript: string }[] = [
  {
    id: 'respiratory',
    label: 'Respiratory Fever Handover',
    transcript:
      'Patient arrived at 14:20 with fever and persistent dry cough for 3 days. ' +
      'Temp 38.6 C, BP 138/86, HR 104 bpm. ' +
      'Medications taken: Paracetamol 500mg at 10:00. ' +
      'Allergies: Penicillin. ' +
      'Next actions: Order CBC and chest X-ray, monitor vitals every 2 hours.',
  },
  {
    id: 'chest-pain',
    label: 'Acute Chest Tightness',
    transcript:
      'Patient arrived at 09:45 with substernal chest tightness and mild dyspnea on exertion. ' +
      'Temp 37.1 C, BP 154/94, HR 112 bpm. ' +
      'Medications taken: Aspirin 325mg chewable en route. ' +
      'Allergies: None known. ' +
      'Next actions: Immediate ECG, troponin lab panel, continuous vitals monitoring.',
  },
];

/**
 * Step 1 (Mock STT): Simulates on-device speech-to-text transcription.
 */
export async function runMockStt(mockScenario?: string): Promise<{
  transcript: string;
  latencyMs: number;
}> {
  return LocalPipeline.transcribeAudio({ mockScenario });
}

/**
 * Step 2 (Mock Text-to-JSON): Converts a clinical transcript into structured DoctorFormData.
 */
export async function runMockTextToJson(transcript: string): Promise<PipelineResult> {
  const result = await LocalPipeline.extractHandoverJson({ transcript });
  return {
    transcript,
    form: result.form,
    latencyMs: result.latencyMs,
  };
}

/**
 * Convenience end-to-end mock pipeline: Audio -> STT -> Structured JSON.
 */
export async function runFullMockPipeline(mockScenario?: string): Promise<PipelineResult> {
  const stt = await runMockStt(mockScenario);
  const parsed = await runMockTextToJson(stt.transcript);
  return {
    transcript: stt.transcript,
    form: parsed.form,
    latencyMs: stt.latencyMs + parsed.latencyMs,
  };
}
