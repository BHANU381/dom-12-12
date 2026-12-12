export interface DoctorFormData {
  encounterTime: string;
  temp: string;
  bp: string;
  hr: string;
  symptoms: string;
  medicationsTaken: string;
  allergies: string;
  flags: { id: string; label: string; checked: boolean }[];
  nextActions: { id: string; label: string; checked: boolean }[];
  rawFallbackNote?: string;
}

export interface PipelineResult {
  transcript?: string;
  form: DoctorFormData;
  latencyMs: number;
}
