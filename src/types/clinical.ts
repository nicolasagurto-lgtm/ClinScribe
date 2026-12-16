export type LlmProvider = "gemini" | "anthropic";
export type DocType = "ficha" | "indicaciones" | "interconsulta";
export type AudioMode = "prerecorded" | "streaming";

export interface LlmModelOption {
  id: string;
  label: string;
  inputPerMTok: number;
  outputPerMTok: number;
}

export const LLM_MODELS_BY_PROVIDER: Record<LlmProvider, LlmModelOption[]> = {
  gemini: [
    {
      id: "gemini-4-neon",
      label: "Gemini 4 Neon (Alta precisión clínica · ~$22 CLP/ficha | $3/$15 MTok)",
      inputPerMTok: 3,
      outputPerMTok: 15,
    },
    {
      id: "gemini-4-hydrogen",
      label: "Gemini 4 Hydrogen (Rápido y económico · ~$11 CLP/ficha | $1.50/$7.50 MTok)",
      inputPerMTok: 1.5,
      outputPerMTok: 7.5,
    },
    {
      id: "gemini-4-carbon",
      label: "Gemini 4 Carbon (Casos complejos · ~$29 CLP/ficha | $4/$20 MTok)",
      inputPerMTok: 4,
      outputPerMTok: 20,
    },
  ],
  anthropic: [
    {
      id: "claude-sonnet-5-5",
      label: "Claude Sonnet 5.5 (Equilibrio ideal / Alta precisión · ~$14 CLP/ficha | $2/$10 MTok)",
      inputPerMTok: 2,
      outputPerMTok: 10,
    },
    {
      id: "claude-haiku-5-5",
      label: "Claude Haiku 5.5 (Ultra ahorro / Morbilidad simple · <$1 CLP/ficha | $0.10/$0.50 MTok)",
      inputPerMTok: 0.1,
      outputPerMTok: 0.5,
    },
  ],
};

export interface ByokConfig {
  deepgramKey: string;
  audioMode: AudioMode;
  diarize: boolean;
  useIntegratedLlm: boolean;
  llmProvider: LlmProvider;
  llmKey: string;
  llmModel: string;
  syncKeysToCloud?: boolean;
}

export interface ClinicalTemplate {
  id: string;
  name: string;
  prompt: string;
  isDefault?: boolean;
}

export const DEFAULT_TEMPLATES: ClinicalTemplate[] = [
  {
    id: "morbilidad-aguda-aps",
    name: "Morbilidad Aguda APS",
    prompt:
      "Estructura en texto plano limpio (sin ** ni ###): Motivo de consulta, Anamnesis próxima, Examen físico segmentario (solo lo referido o visto), Hipótesis diagnóstica, Indicaciones y Signos de alarma.",
    isDefault: true,
  },
  {
    id: "control-cronico-pscv",
    name: "Control Crónico (PSCV - HTA/DM2/DLP)",
    prompt:
      "Estructura en texto plano limpio (sin ** ni ###): Adherencia farmacológica y dieta/actividad física, Síntomas de descompensación y órgano blanco, Antropometría y PA, Resumen de exámenes vigentes (HbA1c, LDL, Crea/VFG, RAC, ELP), Conducta y ajuste de fármacos GES, Próximo control.",
    isDefault: true,
  },
  {
    id: "salud-mental-aps",
    name: "Salud Mental APS",
    prompt:
      "Estructura en texto plano limpio (sin ** ni ###): Estado anímico/ansioso, Sueño y apetito, Adherencia y efectos adversos de psicofármacos, Evaluación explícita de riesgo suicida, Plan terapéutico y red de apoyo.",
    isDefault: true,
  },
  {
    id: "sic-nivel-secundario",
    name: "Solicitud de Interconsulta (SIC Nivel Secundario)",
    prompt:
      "Estructura en texto plano limpio (sin ** ni ###): Antecedentes mórbidos relevantes, Fundamento clínico de derivación, Exámenes realizados y tratamientos previos intentados en APS, Prioridad clínica sugerida.",
    isDefault: true,
  },
];
