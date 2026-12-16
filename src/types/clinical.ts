export type LlmProvider = "gemini" | "openai";
export type DocType = "ficha" | "indicaciones" | "interconsulta";
export type AudioMode = "prerecorded" | "streaming";

export interface ByokConfig {
  deepgramKey: string;
  audioMode: AudioMode;
  diarize: boolean;
  useIntegratedLlm: boolean;
  llmProvider: LlmProvider;
  llmKey: string;
  llmModel: string;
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
