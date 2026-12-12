import { registerPlugin } from '@capacitor/core';
import type { DoctorFormData } from '../types/handover';

export interface TranscribeAudioOptions {
  /** Optional preset transcript to simulate different clinical handovers. */
  mockScenario?: string;
}

export interface TranscribeAudioResult {
  transcript: string;
  latencyMs: number;
}

export interface ExtractHandoverOptions {
  transcript: string;
}

export interface ExtractHandoverResult {
  form: DoctorFormData;
  latencyMs: number;
}

export interface LocalPipelinePlugin {
  transcribeAudio(options?: TranscribeAudioOptions): Promise<TranscribeAudioResult>;
  extractHandoverJson(options: ExtractHandoverOptions): Promise<ExtractHandoverResult>;
}

const DEFAULT_MOCK_TRANSCRIPT =
  'Patient arrived at 14:20 with fever and persistent dry cough for 3 days. ' +
  'Temp 38.6 C, BP 138/86, HR 104 bpm. ' +
  'Medications taken: Paracetamol 500mg at 10:00. ' +
  'Allergies: Penicillin. ' +
  'Flags: Fever, Tachycardia. ' +
  'Next actions: Order CBC and chest X-ray, monitor vitals every 2 hours.';

function extractField(text: string, pattern: RegExp, fallback: string): string {
  const match = text.match(pattern);
  return match?.[1]?.trim() || fallback;
}

function buildMockFormFromTranscript(transcript: string): DoctorFormData {
  const lower = transcript.toLowerCase();

  const encounterTime = extractField(
    transcript,
    /(?:at|time[:\s]+)\s*(\d{1,2}:\d{2}(?:\s*[ap]m)?)/i,
    new Date().toTimeString().slice(0, 5),
  );
  const temp = extractField(
    transcript,
    /temp(?:erature)?[:\s]+(\d{2}(?:\.\d)?\s*°?[CF]?)/i,
    '37.0 C',
  );
  const bp = extractField(
    transcript,
    /bp[:\s]+(\d{2,3}\s*\/\s*\d{2,3})/i,
    '120/80',
  );
  const hr = extractField(
    transcript,
    /hr[:\s]+(\d{2,3}(?:\s*bpm)?)/i,
    '76 bpm',
  );
  const symptoms = extractField(
    transcript,
    /(?:with|symptoms?[:\s]+)\s*([^.]+?)(?:\.|temp|bp|hr|$)/i,
    transcript.slice(0, 120),
  );
  const medicationsTaken = extractField(
    transcript,
    /medications?(?:\s+taken)?[:\s]+([^.]+)/i,
    'None reported',
  );
  const allergies = extractField(
    transcript,
    /allerg(?:y|ies)[:\s]+([^.]+)/i,
    'No known drug allergies',
  );

  const flags = [
    {
      id: 'fever',
      label: 'Fever / Elevated Temp',
      checked: /fever|38\.|39\.|40\./i.test(lower),
    },
    {
      id: 'tachycardia',
      label: 'Tachycardia (HR > 100)',
      checked: /tachycardia|hr[:\s]+1\d{2}/i.test(lower),
    },
    {
      id: 'allergy-alert',
      label: 'Allergy Alert',
      checked: /penicillin|sulfa|allergy|allergies:\s*(?!none|no known)/i.test(lower),
    },
  ];

  const nextActions = [
    {
      id: 'labs',
      label: 'Order CBC / Basic Labs',
      checked: /cbc|blood|lab/i.test(lower),
    },
    {
      id: 'imaging',
      label: 'Order Chest X-Ray / Imaging',
      checked: /x-?ray|imaging|ct|scan/i.test(lower),
    },
    {
      id: 'monitor',
      label: 'Monitor Vitals q2h',
      checked: /monitor|vitals|observe/i.test(lower),
    },
  ];

  return {
    encounterTime,
    temp,
    bp,
    hr,
    symptoms,
    medicationsTaken,
    allergies,
    flags,
    nextActions,
    rawFallbackNote: transcript,
  };
}

/**
 * Capacitor plugin bridge for on-device STT + Text-to-JSON.
 * Falls back to a deterministic in-memory mock on Web / before native Android implementation.
 */
export const LocalPipeline = registerPlugin<LocalPipelinePlugin>('LocalPipeline', {
  web: async () => ({
    async transcribeAudio(options?: TranscribeAudioOptions): Promise<TranscribeAudioResult> {
      const started = performance.now();
      await new Promise((resolve) => setTimeout(resolve, 450));
      const transcript = options?.mockScenario?.trim() || DEFAULT_MOCK_TRANSCRIPT;
      return {
        transcript,
        latencyMs: Math.round(performance.now() - started),
      };
    },

    async extractHandoverJson(options: ExtractHandoverOptions): Promise<ExtractHandoverResult> {
      const started = performance.now();
      await new Promise((resolve) => setTimeout(resolve, 300));
      const form = buildMockFormFromTranscript(options.transcript);
      return {
        form,
        latencyMs: Math.round(performance.now() - started),
      };
    },
  }),
});
