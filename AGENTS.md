# HandoverLocal — Agent & Team Guardrails

This project (`com.hackathon.handoverlocal`) is an offline-first Android application built with React + TypeScript + Vite + Capacitor. All future agent runs and contributors must strictly follow the rules below.

## 1. Zero Cloud APIs & Offline-First Constraint
- **No external/cloud network calls:** Do not install, import, or call any cloud AI SDKs (`openai`, `@google/genai`, `@anthropic-ai/sdk`, etc.) or external HTTP/HTTPS endpoints.
- **100% On-Device Execution:** All speech/audio capture, inference, parsing, and persistence must run locally on-device.

## 2. Strict 3-Member File Ownership
Each team member (and any agent acting on their behalf) must only create or modify files within their assigned boundary:

- **Member 1 (Infrastructure & Android):**
  - `AGENTS.md`
  - `package.json`
  - `vite.config.ts`
  - `capacitor.config.ts`
  - `android/**`
  - `src/types/handover.ts`
  - `src/plugins/localPipeline.ts`
  - `src/services/pipelineService.ts`

- **Member 2 (UI, Doctor Form & Storage):**
  - `src/App.tsx`
  - `src/components/DoctorForm.tsx`
  - `src/utils/safeJsonParser.ts`
  - `src/utils/localStorageNotes.ts`

- **Member 3 (Prompts & Clinical Samples):**
  - `src/prompts/handoverPrompt.ts`
  - `src/data/sampleNotes.ts`

## 3. Shared TypeScript Contract
- `src/types/handover.ts` is the locked shared contract between all members (`DoctorFormData`, `PipelineResult`). Do not modify its shape without team-wide coordination.
