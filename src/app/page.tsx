"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Mic,
  Square,
  Pause,
  Play,
  Copy,
  Check,
  Trash2,
  Sparkles,
  MonitorSpeaker,
  Stethoscope,
  ShieldCheck,
  Settings,
  Sun,
  Moon,
  FileText,
  Clock,
  PlusCircle,
  FlaskConical,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  Cloud,
} from "lucide-react";
import type { User } from "@supabase/supabase-js";
import { useDeepgramStream } from "@/hooks/useDeepgramStream";
import { useHybridAudioCapture } from "@/hooks/useHybridAudioCapture";
import { SettingsModal } from "@/components/SettingsModal";
import { TemplatesModal } from "@/components/TemplatesModal";
import { QuickGuideModal } from "@/components/QuickGuideModal";
import { AuthModal } from "@/components/AuthModal";
import { getSupabaseBrowserClient } from "@/utils/supabaseClient";
import {
  anonymizeClinicalText,
  sanitizeClinicalTranscript,
} from "@/utils/anonymize";
import { buildClipboardPrompt } from "@/utils/promptBuilder";
import {
  DEFAULT_TEMPLATES,
  LLM_MODELS_BY_PROVIDER,
  type ByokConfig,
  type ClinicalTemplate,
  type DocType,
} from "@/types/clinical";

const SESSION_TRANSCRIPT_KEY = "cliniscribe_transcript_v2";
const SESSION_DOCS_KEY = "cliniscribe_docs_v2";
const SESSION_LABS_KEY = "cliniscribe_labs_v1";
const SESSION_CONTEXT_KEY = "cliniscribe_context_v1";
const LOCAL_BYOK_KEY = "cliniscribe_byok_v1";
const LOCAL_TEMPLATES_KEY = "cliniscribe_templates_v1";
const LOCAL_THEME_KEY = "cliniscribe_theme_v1";
const LOCAL_MODE_KEY = "cliniscribe_mode_v1";
const LOCAL_MIC_KEY = "cliniscribe_mic_v1";

const DEFAULT_BYOK: ByokConfig = {
  deepgramKey: "",
  audioMode: "prerecorded",
  diarize: false,
  useIntegratedLlm: false,
  llmProvider: "gemini",
  llmKey: "",
  llmModel: "gemini-4-neon",
};

const DOC_TABS: Array<{ id: DocType; label: string }> = [
  { id: "ficha", label: "Ficha Clínica" },
  { id: "indicaciones", label: "Indicaciones Paciente" },
  { id: "interconsulta", label: "Interconsulta" },
];

function formatTimer(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export default function ClinScribePage() {
  const [transcript, setTranscript] = useState("");
  const [redactedCount, setRedactedCount] = useState(0);
  const [labResults, setLabResults] = useState("");
  const [labsOpen, setLabsOpen] = useState(false);
  const [priorContext, setPriorContext] = useState("");
  const [contextOpen, setContextOpen] = useState(false);
  const [localFirstName, setLocalFirstName] = useState("");
  const [micDevices, setMicDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedMicId, setSelectedMicId] = useState("");
  const [docs, setDocs] = useState<Record<DocType, string>>({
    ficha: "",
    indicaciones: "",
    interconsulta: "",
  });
  const [activeDocTab, setActiveDocTab] = useState<DocType>("ficha");
  const [templates, setTemplates] =
    useState<ClinicalTemplate[]>(DEFAULT_TEMPLATES);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(
    DEFAULT_TEMPLATES[0].id
  );
  const [byok, setByok] = useState<ByokConfig>(DEFAULT_BYOK);
  const [darkMode, setDarkMode] = useState(false);

  // Modo por defecto: Box Presencial (includeTabAudio = false)
  const [includeTabAudio, setIncludeTabAudio] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [isGenerating, setIsGenerating] = useState(false);
  const [refineInstruction, setRefineInstruction] = useState("");
  const [copied, setCopied] = useState(false);
  const [copiedTranscriptOnly, setCopiedTranscriptOnly] = useState(false);
  const [uiError, setUiError] = useState<string | null>(null);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [user, setUser] = useState<User | null>(null);

  const {
    isConnected,
    interimText,
    error: dgError,
    connect,
    disconnect,
    sendAudioChunk,
  } = useDeepgramStream();

  const {
    levels,
    isPaused,
    isSilentWarning,
    startCapture,
    togglePause,
    stopCapture,
  } = useHybridAudioCapture({
    onAudioChunk: sendAudioChunk,
    includeTabAudio,
    deviceId: selectedMicId || undefined,
    mode: byok.audioMode,
  });

  const refreshMicDevices = useCallback(async () => {
    try {
      if (!navigator.mediaDevices?.enumerateDevices) return;
      const devices = await navigator.mediaDevices.enumerateDevices();
      setMicDevices(devices.filter((d) => d.kind === "audioinput"));
    } catch {
      // Ignorar si no hay permisos aún
    }
  }, []);

  useEffect(() => {
    try {
      const savedByok = localStorage.getItem(LOCAL_BYOK_KEY);
      if (savedByok) {
        const parsedByok = { ...DEFAULT_BYOK, ...JSON.parse(savedByok) } as ByokConfig;
        setByok(parsedByok);
        if (!parsedByok.deepgramKey) setGuideOpen(true);
      } else {
        setGuideOpen(true);
      }

      const savedTemplates = localStorage.getItem(LOCAL_TEMPLATES_KEY);
      if (savedTemplates) {
        const parsed = JSON.parse(savedTemplates) as ClinicalTemplate[];
        if (Array.isArray(parsed) && parsed.length > 0) setTemplates(parsed);
      }

      const savedTheme = localStorage.getItem(LOCAL_THEME_KEY);
      if (savedTheme === "dark") setDarkMode(true);

      const savedMode = localStorage.getItem(LOCAL_MODE_KEY);
      if (savedMode === "telemedicina") setIncludeTabAudio(true);

      const savedMic = localStorage.getItem(LOCAL_MIC_KEY);
      if (savedMic) setSelectedMicId(savedMic);

      const savedTranscript = sessionStorage.getItem(SESSION_TRANSCRIPT_KEY);
      if (savedTranscript) setTranscript(savedTranscript);

      const savedLabs = sessionStorage.getItem(SESSION_LABS_KEY);
      if (savedLabs) setLabResults(savedLabs);

      const savedContext = sessionStorage.getItem(SESSION_CONTEXT_KEY);
      if (savedContext) setPriorContext(savedContext);

      const savedDocs = sessionStorage.getItem(SESSION_DOCS_KEY);
      if (savedDocs) setDocs(JSON.parse(savedDocs));
    } catch {
      // Ignorar errores de parseo
    }

    void refreshMicDevices();
    navigator.mediaDevices?.addEventListener?.("devicechange", refreshMicDevices);
    return () => {
      navigator.mediaDevices?.removeEventListener?.(
        "devicechange",
        refreshMicDevices
      );
    };
  }, [refreshMicDevices]);

  useEffect(() => {
    sessionStorage.setItem(SESSION_TRANSCRIPT_KEY, transcript);
  }, [transcript]);

  useEffect(() => {
    sessionStorage.setItem(SESSION_LABS_KEY, labResults);
  }, [labResults]);

  useEffect(() => {
    sessionStorage.setItem(SESSION_CONTEXT_KEY, priorContext);
  }, [priorContext]);

  useEffect(() => {
    sessionStorage.setItem(SESSION_DOCS_KEY, JSON.stringify(docs));
  }, [docs]);

  useEffect(() => {
    if (!isRecording || isPaused) return;
    const interval = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [isRecording, isPaused]);

  const selectedTemplate = useMemo(
    () =>
      templates.find((t) => t.id === selectedTemplateId) ?? DEFAULT_TEMPLATES[0],
    [selectedTemplateId, templates]
  );

  const handleModeChange = useCallback((telemedicina: boolean) => {
    setIncludeTabAudio(telemedicina);
    localStorage.setItem(
      LOCAL_MODE_KEY,
      telemedicina ? "telemedicina" : "presencial"
    );
  }, []);

  const syncWithSupabase = useCallback(async (currentUser: User) => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;

    // 1. Fusionar plantillas locales con Supabase
    const { data: remoteTemplates } = await supabase
      .from("user_templates")
      .select("id, name, content")
      .eq("user_id", currentUser.id);

    const localCustom = templates.filter((t) => !t.isDefault);
    const remoteMap = new Map<string, ClinicalTemplate>();
    (remoteTemplates ?? []).forEach((rt) => {
      remoteMap.set(rt.id, {
        id: rt.id,
        name: rt.name,
        prompt: rt.content,
        isDefault: false,
      });
    });

    for (const lt of localCustom) {
      if (!remoteMap.has(lt.id)) {
        remoteMap.set(lt.id, lt);
        await supabase.from("user_templates").upsert({
          id: lt.id,
          user_id: currentUser.id,
          name: lt.name,
          content: lt.prompt,
        });
      }
    }

    const merged = [...DEFAULT_TEMPLATES, ...Array.from(remoteMap.values())];
    setTemplates(merged);
    localStorage.setItem(LOCAL_TEMPLATES_KEY, JSON.stringify(merged));

    // 2. Cargar preferencias y llaves cifradas si existen
    const { data: settings } = await supabase
      .from("user_settings")
      .select("*")
      .eq("user_id", currentUser.id)
      .maybeSingle();

    if (settings) {
      let decryptedDg = "";
      let decryptedLlm = "";
      if (settings.encrypted_deepgram_key || settings.encrypted_llm_key) {
        const res = await fetch("/api/settings/keys", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "decrypt",
            deepgramKey: settings.encrypted_deepgram_key,
            llmKey: settings.encrypted_llm_key,
          }),
        });
        if (res.ok) {
          const dec = (await res.json()) as {
            deepgramKey?: string;
            llmKey?: string;
          };
          decryptedDg = dec.deepgramKey || "";
          decryptedLlm = dec.llmKey || "";
        }
      }

      setByok((prev) => {
        const next: ByokConfig = {
          ...prev,
          llmProvider:
            (settings.llm_provider as ByokConfig["llmProvider"]) ||
            prev.llmProvider,
          llmModel: settings.llm_model || prev.llmModel,
          audioMode:
            (settings.audio_mode as ByokConfig["audioMode"]) || prev.audioMode,
          deepgramKey: decryptedDg || prev.deepgramKey,
          llmKey: decryptedLlm || prev.llmKey,
          syncKeysToCloud: Boolean(
            settings.encrypted_deepgram_key || settings.encrypted_llm_key
          ),
        };
        localStorage.setItem(LOCAL_BYOK_KEY, JSON.stringify(next));
        return next;
      });
    }
  }, [templates]);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;

    void supabase.auth.getUser().then(({ data }) => {
      if (data.user) {
        setUser(data.user);
        void syncWithSupabase(data.user);
      }
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      const nextUser = session?.user ?? null;
      setUser(nextUser);
      if (nextUser) {
        void syncWithSupabase(nextUser);
      }
    });

    return () => {
      sub.subscription.unsubscribe();
    };
  }, [syncWithSupabase]);

  const handleSaveByok = useCallback(
    async (next: ByokConfig) => {
      setByok(next);
      localStorage.setItem(LOCAL_BYOK_KEY, JSON.stringify(next));

      const supabase = getSupabaseBrowserClient();
      if (supabase && user) {
        let encryptedDeepgramKey: string | null = null;
        let encryptedLlmKey: string | null = null;

        if (next.syncKeysToCloud && (next.deepgramKey || next.llmKey)) {
          const res = await fetch("/api/settings/keys", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "encrypt",
              deepgramKey: next.deepgramKey,
              llmKey: next.llmKey,
            }),
          });
          if (res.ok) {
            const enc = (await res.json()) as {
              encryptedDeepgramKey?: string | null;
              encryptedLlmKey?: string | null;
            };
            encryptedDeepgramKey = enc.encryptedDeepgramKey ?? null;
            encryptedLlmKey = enc.encryptedLlmKey ?? null;
          }
        }

        await supabase.from("user_settings").upsert({
          user_id: user.id,
          llm_provider: next.llmProvider,
          llm_model: next.llmModel,
          audio_mode: next.audioMode,
          encrypted_deepgram_key: encryptedDeepgramKey,
          encrypted_llm_key: encryptedLlmKey,
          updated_at: new Date().toISOString(),
        });
      }
    },
    [user]
  );

  const handleClearByok = useCallback(() => {
    setByok(DEFAULT_BYOK);
    localStorage.removeItem(LOCAL_BYOK_KEY);
  }, []);

  const handleSaveTemplates = useCallback(
    async (next: ClinicalTemplate[]) => {
      setTemplates(next);
      localStorage.setItem(LOCAL_TEMPLATES_KEY, JSON.stringify(next));

      const supabase = getSupabaseBrowserClient();
      if (supabase && user) {
        const custom = next.filter((t) => !t.isDefault);
        await supabase
          .from("user_templates")
          .delete()
          .eq("user_id", user.id);

        if (custom.length > 0) {
          await supabase.from("user_templates").insert(
            custom.map((t) => ({
              id: t.id,
              user_id: user.id,
              name: t.name,
              content: t.prompt,
              updated_at: new Date().toISOString(),
            }))
          );
        }
      }
    },
    [user]
  );

  const handleSignOut = useCallback(async () => {
    const supabase = getSupabaseBrowserClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
    setUser(null);
  }, []);

  const toggleTheme = useCallback(() => {
    setDarkMode((prev) => {
      const next = !prev;
      localStorage.setItem(LOCAL_THEME_KEY, next ? "dark" : "light");
      return next;
    });
  }, []);

  const handleStartConsultation = useCallback(
    async (isAnnex = false) => {
      setUiError(null);
      if (!isAnnex) {
        setElapsedSeconds(0);
      }
      try {
        if (byok.audioMode === "streaming") {
          await connect(
            (finalSegment) => {
              const { sanitized, redactedCount: count } =
                sanitizeClinicalTranscript(finalSegment);
              if (count > 0) setRedactedCount((c) => c + count);
              setTranscript((prev) => {
                if (!prev) return sanitized;
                const separator = sanitized.startsWith("Hablante ")
                  ? "\n"
                  : " ";
                return `${prev}${separator}${sanitized}`;
              });
            },
            byok.deepgramKey,
            byok.diarize
          );
        }
        await startCapture();
        void refreshMicDevices();
        setIsRecording(true);
      } catch (err) {
        await stopCapture();
        disconnect();
        setIsRecording(false);
        setUiError(
          err instanceof Error
            ? err.message
            : "No se pudo iniciar la captura de audio."
        );
      }
    },
    [
      byok.audioMode,
      byok.deepgramKey,
      byok.diarize,
      connect,
      disconnect,
      startCapture,
      stopCapture,
    ]
  );

  const handleStopConsultation = useCallback(async () => {
    const audioBlob = await stopCapture();
    disconnect();
    setIsRecording(false);

    if (byok.audioMode === "prerecorded" && audioBlob && audioBlob.size > 0) {
      setIsTranscribing(true);
      setUiError(null);
      try {
        const formData = new FormData();
        formData.append("audio", audioBlob, "consulta.webm");

        const headers: Record<string, string> = {};
        if (byok.deepgramKey.trim()) {
          headers["x-deepgram-key"] = byok.deepgramKey.trim();
        }
        headers["x-diarize"] = byok.diarize ? "true" : "false";

        const res = await fetch("/api/deepgram-transcribe", {
          method: "POST",
          headers,
          body: formData,
        });

        const data = (await res.json().catch(() => ({}))) as {
          transcript?: string;
          error?: string;
        };

        if (!res.ok) {
          throw new Error(data.error || "Error al transcribir el audio.");
        }

        if (data.transcript) {
          const { sanitized, redactedCount: count } =
            sanitizeClinicalTranscript(data.transcript);
          if (count > 0) setRedactedCount((c) => c + count);
          setTranscript((prev) => (prev ? `${prev}\n${sanitized}` : sanitized));
        }
      } catch (err) {
        setUiError(
          err instanceof Error ? err.message : "Error al transcribir audio."
        );
      } finally {
        setIsTranscribing(false);
      }
    }
  }, [byok.audioMode, byok.deepgramKey, byok.diarize, disconnect, stopCapture]);

  const streamDocument = useCallback(
    async (payload: {
      transcript: string;
      labResults?: string;
      priorContext?: string;
      template: string;
      customPrompt?: string;
      docType: DocType;
      currentNote?: string;
      instruction?: string;
    }) => {
      setUiError(null);
      const localHeader =
        payload.docType === "indicaciones" && localFirstName.trim()
          ? `Indicaciones para ${localFirstName.trim()}:\n\n`
          : "";

      setDocs((prev) => ({ ...prev, [payload.docType]: localHeader }));
      setIsGenerating(true);

      try {
        const headers: Record<string, string> = {
          "Content-Type": "application/json",
        };
        if (byok.llmProvider) headers["x-llm-provider"] = byok.llmProvider;
        if (byok.llmKey) headers["x-llm-key"] = byok.llmKey;
        if (byok.llmModel) headers["x-llm-model"] = byok.llmModel;

        const sanitizedPayload = {
          ...payload,
          transcript: anonymizeClinicalText(payload.transcript),
          labResults: payload.labResults
            ? anonymizeClinicalText(payload.labResults)
            : undefined,
          priorContext: payload.priorContext
            ? anonymizeClinicalText(payload.priorContext)
            : undefined,
          currentNote: payload.currentNote
            ? anonymizeClinicalText(payload.currentNote)
            : undefined,
        };

        const response = await fetch("/api/generate-note", {
          method: "POST",
          headers,
          body: JSON.stringify(sanitizedPayload),
        });

        if (!response.ok || !response.body) {
          const errData = (await response.json().catch(() => ({}))) as {
            error?: string;
          };
          throw new Error(
            errData.error || "Error al generar el documento clínico."
          );
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          const chunkText = decoder.decode(value, { stream: true });
          setDocs((prev) => ({
            ...prev,
            [payload.docType]: prev[payload.docType] + chunkText,
          }));
        }
      } catch (err) {
        setUiError(
          err instanceof Error ? err.message : "Error al generar el documento."
        );
      } finally {
        setIsGenerating(false);
      }
    },
    [byok, localFirstName]
  );

  const handleGenerateActiveDoc = useCallback(async () => {
    if (!transcript.trim() && !labResults.trim() && !priorContext.trim()) {
      setUiError("No hay transcripción ni datos para generar el documento.");
      return;
    }
    await streamDocument({
      transcript,
      labResults,
      priorContext,
      template: selectedTemplate.name,
      customPrompt: selectedTemplate.isDefault
        ? undefined
        : selectedTemplate.prompt,
      docType: activeDocTab,
    });
  }, [
    activeDocTab,
    labResults,
    priorContext,
    selectedTemplate,
    streamDocument,
    transcript,
  ]);

  const handleRefineActiveDoc = useCallback(async () => {
    const current = docs[activeDocTab];
    if (!current.trim() || !refineInstruction.trim()) return;
    const instruction = refineInstruction.trim();
    setRefineInstruction("");
    await streamDocument({
      transcript,
      labResults,
      priorContext,
      template: selectedTemplate.name,
      customPrompt: selectedTemplate.isDefault
        ? undefined
        : selectedTemplate.prompt,
      docType: activeDocTab,
      currentNote: current,
      instruction,
    });
  }, [
    activeDocTab,
    docs,
    labResults,
    priorContext,
    refineInstruction,
    selectedTemplate,
    streamDocument,
    transcript,
  ]);

  const assembledPrompt = useMemo(
    () =>
      buildClipboardPrompt({
        docType: activeDocTab,
        templateName: selectedTemplate.name,
        templatePrompt: selectedTemplate.prompt,
        transcript: anonymizeClinicalText(transcript),
        labResults: anonymizeClinicalText(labResults),
        priorContext: anonymizeClinicalText(priorContext),
        localFirstName,
      }),
    [
      activeDocTab,
      labResults,
      localFirstName,
      priorContext,
      selectedTemplate,
      transcript,
    ]
  );

  const handleCopyActiveDoc = useCallback(async () => {
    const text = byok.useIntegratedLlm ? docs[activeDocTab] : assembledPrompt;
    if (!text.trim()) return;
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }, [activeDocTab, assembledPrompt, byok.useIntegratedLlm, docs]);

  const handleCopyTranscriptOnly = useCallback(async () => {
    const clean = anonymizeClinicalText(transcript);
    if (!clean.trim()) return;
    await navigator.clipboard.writeText(clean);
    setCopiedTranscriptOnly(true);
    setTimeout(() => setCopiedTranscriptOnly(false), 2000);
  }, [transcript]);

  const handleClearSession = useCallback(() => {
    void handleStopConsultation();
    setTranscript("");
    setRedactedCount(0);
    setLabResults("");
    setPriorContext("");
    setLocalFirstName("");
    setDocs({ ficha: "", indicaciones: "", interconsulta: "" });
    setElapsedSeconds(0);
    setUiError(null);
    sessionStorage.removeItem(SESSION_TRANSCRIPT_KEY);
    sessionStorage.removeItem(SESSION_LABS_KEY);
    sessionStorage.removeItem(SESSION_CONTEXT_KEY);
    sessionStorage.removeItem(SESSION_DOCS_KEY);
  }, [handleStopConsultation]);

  // Atajos de teclado clínicos: Alt+R (Grabar/Pausar), Alt+G (Generar), Alt+C (Copiar)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === "r") {
        e.preventDefault();
        if (!isRecording) {
          void handleStartConsultation(transcript.trim().length > 0);
        } else {
          togglePause();
        }
      } else if (key === "g") {
        e.preventDefault();
        if (
          byok.useIntegratedLlm &&
          !isGenerating &&
          (transcript.trim() || labResults.trim())
        ) {
          void handleGenerateActiveDoc();
        }
      } else if (key === "c") {
        e.preventDefault();
        void handleCopyActiveDoc();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    activeDocTab,
    docs,
    handleCopyActiveDoc,
    handleGenerateActiveDoc,
    handleStartConsultation,
    isGenerating,
    isRecording,
    labResults,
    togglePause,
    transcript,
  ]);

  const activeNoteText = docs[activeDocTab];
  const audioRatePerMin =
    byok.audioMode === "prerecorded" && !byok.diarize ? 0.0052 : 0.0078;
  const audioCostUsd = (elapsedSeconds / 60) * audioRatePerMin;

  const selectedModelMeta =
    LLM_MODELS_BY_PROVIDER[byok.llmProvider]?.find(
      (m) => m.id === byok.llmModel
    ) ?? LLM_MODELS_BY_PROVIDER[byok.llmProvider][0];

  const inputTokens = Math.ceil(
    (transcript.length + labResults.length + priorContext.length) / 4
  );
  const outputTokens = Math.ceil(activeNoteText.length / 4);
  const llmCostUsd = byok.useIntegratedLlm
    ? (inputTokens / 1_000_000) * selectedModelMeta.inputPerMTok +
      (outputTokens / 1_000_000) * selectedModelMeta.outputPerMTok
    : 0;
  const estimatedCostUsd = (audioCostUsd + llmCostUsd).toFixed(4);

  const shellCls = darkMode
    ? "bg-slate-950 text-slate-100"
    : "bg-slate-50 text-slate-900";
  const panelCls = darkMode
    ? "bg-slate-900 border-slate-800"
    : "bg-white border-slate-200";
  const subBarCls = darkMode
    ? "bg-slate-900/70 border-slate-800 text-slate-300"
    : "bg-white border-slate-200 text-slate-600";
  const textareaCls = darkMode
    ? "bg-slate-950/60 border-slate-800 text-slate-100 placeholder-slate-500"
    : "bg-slate-50 border-slate-200 text-slate-800 placeholder-slate-400";

  return (
    <div className={`min-h-screen flex flex-col transition-colors ${shellCls}`}>
      {/* Header */}
      <header
        className={`border-b px-5 py-3 flex flex-wrap items-center justify-between gap-3 ${panelCls}`}
      >
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-sky-500 to-blue-600 text-white flex items-center justify-center font-bold shadow-xs">
            CS
          </div>
          <div>
            <h1 className="text-base font-semibold leading-tight">
              ClinScribe Cloud
            </h1>
            <p className="text-[11px] opacity-70 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
              Stateless · Zero-Persistence · Nova-3
            </p>
          </div>
        </div>

        {/* Controles principales */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Selector segmentado Presencial vs Telemedicina */}
          <div
            className={`inline-flex rounded-lg p-0.5 border text-xs ${
              darkMode
                ? "bg-slate-800 border-slate-700"
                : "bg-slate-100 border-slate-200"
            }`}
          >
            <button
              type="button"
              disabled={isRecording}
              onClick={() => handleModeChange(false)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-medium transition cursor-pointer disabled:opacity-60 ${
                !includeTabAudio
                  ? "bg-sky-600 text-white shadow-xs"
                  : "opacity-75 hover:opacity-100"
              }`}
            >
              <Stethoscope className="w-3.5 h-3.5" />
              Box Presencial
            </button>
            <button
              type="button"
              disabled={isRecording}
              onClick={() => handleModeChange(true)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-medium transition cursor-pointer disabled:opacity-60 ${
                includeTabAudio
                  ? "bg-indigo-600 text-white shadow-xs"
                  : "opacity-75 hover:opacity-100"
              }`}
            >
              <MonitorSpeaker className="w-3.5 h-3.5" />
              Telemedicina
            </button>
          </div>

          <div
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-mono border ${
              isRecording && !isPaused
                ? "border-rose-500/40 bg-rose-500/10 text-rose-500"
                : darkMode
                ? "border-slate-700 bg-slate-800 text-slate-300"
                : "border-slate-200 bg-slate-100 text-slate-700"
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            {formatTimer(elapsedSeconds)}
          </div>

          {micDevices.length > 0 && (
            <select
              value={selectedMicId}
              disabled={isRecording}
              onChange={(e) => {
                setSelectedMicId(e.target.value);
                localStorage.setItem(LOCAL_MIC_KEY, e.target.value);
              }}
              title="Seleccionar micrófono"
              className={`text-xs border rounded-lg px-2 py-1.5 max-w-[150px] truncate disabled:opacity-60 ${
                darkMode
                  ? "bg-slate-800 border-slate-700 text-slate-200"
                  : "bg-white border-slate-300 text-slate-700"
              }`}
            >
              <option value="">Micrófono por defecto</option>
              {micDevices.map((d, idx) => (
                <option key={d.deviceId || idx} value={d.deviceId}>
                  {d.label || `Micrófono ${idx + 1}`}
                </option>
              ))}
            </select>
          )}

          {!isRecording ? (
            <>
              <button
                onClick={() => void handleStartConsultation(false)}
                title="Iniciar consulta (Atajo: Alt + R)"
                className="inline-flex items-center gap-1.5 bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium px-3.5 py-2 rounded-lg shadow-xs transition cursor-pointer"
              >
                <Mic className="w-3.5 h-3.5" />
                Iniciar consulta
              </button>
              {transcript.trim().length > 0 && (
                <button
                  onClick={() => void handleStartConsultation(true)}
                  className="inline-flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium px-3 py-2 rounded-lg shadow-xs transition cursor-pointer"
                  title="Dictar anexo de examen físico o laboratorio sin borrar la transcripción"
                >
                  <PlusCircle className="w-3.5 h-3.5" />
                  Dictar anexo
                </button>
              )}
            </>
          ) : (
            <>
              <button
                onClick={togglePause}
                title="Pausar / Reanudar (Atajo: Alt + R)"
                className="inline-flex items-center gap-1.5 bg-amber-500 hover:bg-amber-600 text-white text-xs font-medium px-3 py-2 rounded-lg transition cursor-pointer"
              >
                {isPaused ? (
                  <>
                    <Play className="w-3.5 h-3.5" /> Reanudar
                  </>
                ) : (
                  <>
                    <Pause className="w-3.5 h-3.5" /> Pausar
                  </>
                )}
              </button>
              <button
                onClick={() => void handleStopConsultation()}
                className="inline-flex items-center gap-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium px-3 py-2 rounded-lg transition cursor-pointer"
              >
                <Square className="w-3.5 h-3.5" /> Finalizar
              </button>
            </>
          )}

          <button
            onClick={() => setAuthOpen(true)}
            title="Iniciar sesión / Sincronizar entre boxes"
            className={`inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-2 rounded-lg border transition cursor-pointer ${
              user
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                : darkMode
                ? "border-slate-700 hover:bg-slate-800 text-slate-200"
                : "border-slate-200 hover:bg-slate-100 text-slate-700"
            }`}
          >
            <Cloud className="w-3.5 h-3.5" />
            <span className="hidden md:inline">
              {user ? user.email?.split("@")[0] : "Sincronizar"}
            </span>
          </button>

          <button
            onClick={() => setGuideOpen(true)}
            title="Guía rápida (2 minutos)"
            className={`inline-flex items-center gap-1 text-xs font-medium px-2.5 py-2 rounded-lg border transition cursor-pointer ${
              darkMode
                ? "border-slate-700 hover:bg-slate-800 text-slate-200"
                : "border-slate-200 hover:bg-slate-100 text-slate-700"
            }`}
          >
            <HelpCircle className="w-3.5 h-3.5 text-sky-500" />
            <span className="hidden md:inline">Guía rápida</span>
          </button>

          <button
            onClick={() => setTemplatesOpen(true)}
            title="Gestionar plantillas personalizadas"
            className={`p-2 rounded-lg border transition cursor-pointer ${
              darkMode
                ? "border-slate-700 hover:bg-slate-800"
                : "border-slate-200 hover:bg-slate-100"
            }`}
          >
            <FileText className="w-4 h-4" />
          </button>

          <button
            onClick={() => setSettingsOpen(true)}
            title="Configuración BYOK (API Keys)"
            className={`p-2 rounded-lg border transition cursor-pointer ${
              darkMode
                ? "border-slate-700 hover:bg-slate-800"
                : "border-slate-200 hover:bg-slate-100"
            }`}
          >
            <Settings className="w-4 h-4" />
          </button>

          <button
            onClick={toggleTheme}
            title="Cambiar tema Claro / Oscuro"
            className={`p-2 rounded-lg border transition cursor-pointer ${
              darkMode
                ? "border-slate-700 hover:bg-slate-800"
                : "border-slate-200 hover:bg-slate-100"
            }`}
          >
            {darkMode ? (
              <Sun className="w-4 h-4 text-amber-400" />
            ) : (
              <Moon className="w-4 h-4" />
            )}
          </button>

          <button
            onClick={handleClearSession}
            title="Limpiar sesión / Nueva consulta"
            className={`inline-flex items-center gap-1 text-xs font-medium px-3 py-2 rounded-lg border transition cursor-pointer ${
              darkMode
                ? "border-slate-700 hover:bg-slate-800 text-slate-200"
                : "border-slate-200 hover:bg-slate-100 text-slate-700"
            }`}
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Nueva</span>
          </button>
        </div>
      </header>

      {/* Barra de niveles y privacidad */}
      <div
        className={`border-b px-5 py-2 flex flex-wrap items-center justify-between gap-4 text-xs ${subBarCls}`}
      >
        <div className="flex flex-wrap items-center gap-5">
          <div className="flex items-center gap-2">
            <span
              className={`h-2 w-2 rounded-full ${
                isConnected ? "bg-emerald-500 animate-pulse" : "bg-slate-400"
              }`}
            />
            <span>
              {isTranscribing
                ? "Transcribiendo audio..."
                : isConnected
                ? "Streaming activo"
                : isRecording
                ? "Grabando (Pregrabado)"
                : "En espera"}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="opacity-75">Micrófono:</span>
            <div className="w-20 h-1.5 bg-slate-500/20 rounded-full overflow-hidden">
              <div
                className="h-full bg-sky-500 transition-all duration-75"
                style={{ width: `${levels.mic}%` }}
              />
            </div>
          </div>

          {includeTabAudio && (
            <div className="flex items-center gap-2">
              <span className="opacity-75">Pestaña:</span>
              <div className="w-20 h-1.5 bg-slate-500/20 rounded-full overflow-hidden">
                <div
                  className="h-full bg-indigo-500 transition-all duration-75"
                  style={{ width: `${levels.tab}%` }}
                />
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center gap-3">
          <input
            type="text"
            value={localFirstName}
            onChange={(e) => setLocalFirstName(e.target.value)}
            placeholder="Nombre de pila (solo local)"
            title="Nunca se envía a las APIs. Solo encabeza Indicaciones Paciente localmente."
            className={`rounded-md border px-2.5 py-1 text-xs w-44 focus:outline-none focus:ring-1 focus:ring-sky-500 ${
              darkMode
                ? "bg-slate-800 border-slate-700 text-slate-100"
                : "bg-slate-50 border-slate-300 text-slate-800"
            }`}
          />
          <span className="text-[11px] opacity-70 hidden md:inline">
            Anonimización local activa (RUT/Tel/Email).
          </span>
        </div>
      </div>

      {(uiError || dgError) && (
        <div className="mx-5 mt-3 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs">
          {uiError || dgError}
        </div>
      )}

      {isSilentWarning && (
        <div className="mx-5 mt-3 p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-400 text-xs">
          No se detecta audio — revisa si tu micrófono está silenciado.
        </div>
      )}

      {/* Workspace principal */}
      <main className="flex-1 grid grid-cols-1 lg:grid-cols-2 gap-5 p-5">
        {/* Panel Izquierdo: Transcripción + Bloque rápido de Exámenes */}
        <section
          className={`border rounded-2xl shadow-xs flex flex-col overflow-hidden ${panelCls}`}
        >
          <div className="px-4 py-3 border-b border-slate-500/15 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="text-xs font-semibold uppercase tracking-wider opacity-80">
                1. Transcripción en vivo
              </h2>
              {redactedCount > 0 && (
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-medium">
                  Filtro de privacidad activo: datos personales omitidos
                </span>
              )}
            </div>
            <span className="text-[11px] opacity-50">
              {transcript.length} caracteres
            </span>
          </div>

          <div className="flex-1 p-4 flex flex-col gap-3">
            <textarea
              value={transcript}
              onChange={(e) => setTranscript(e.target.value)}
              placeholder="Al iniciar la consulta, la transcripción aparecerá aquí separada por hablantes..."
              className={`w-full flex-1 min-h-[320px] resize-none rounded-xl border p-3.5 text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-sky-500 ${textareaCls}`}
            />
            {interimText && (
              <div className="text-xs italic bg-sky-500/10 border border-sky-500/20 text-sky-600 dark:text-sky-400 rounded-lg px-3 py-2">
                Escuchando: {interimText}
              </div>
            )}

            {/* Acordeón compacto de Exámenes de Laboratorio */}
            <div className="border border-slate-500/20 rounded-xl overflow-hidden">
              <button
                type="button"
                onClick={() => setLabsOpen((o) => !o)}
                className="w-full px-3.5 py-2 flex items-center justify-between text-xs font-medium hover:bg-slate-500/5 transition cursor-pointer"
              >
                <span className="inline-flex items-center gap-1.5">
                  <FlaskConical className="w-3.5 h-3.5 text-sky-500" />
                  Pegar / Dictar exámenes de laboratorio
                  {labResults.trim() && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                      Con datos
                    </span>
                  )}
                </span>
                {labsOpen ? (
                  <ChevronUp className="w-4 h-4 opacity-60" />
                ) : (
                  <ChevronDown className="w-4 h-4 opacity-60" />
                )}
              </button>
              {labsOpen && (
                <div className="p-3 border-t border-slate-500/15">
                  <textarea
                    value={labResults}
                    onChange={(e) => setLabResults(e.target.value)}
                    rows={3}
                    placeholder="Pega aquí resultados en bruto (ej. Hb 13.4, Creatinina 0.92, TSH 4.8) para integrarlos en O: OBJETIVO..."
                    className={`w-full resize-none rounded-lg border p-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-sky-500 ${textareaCls}`}
                  />
                </div>
              )}
            </div>

            {/* Acordeón opcional de Contexto / Evolución previa */}
            <div className="border border-slate-500/20 rounded-xl overflow-hidden">
              <button
                type="button"
                onClick={() => setContextOpen((o) => !o)}
                className="w-full px-3.5 py-2 flex items-center justify-between text-xs font-medium hover:bg-slate-500/5 transition cursor-pointer"
              >
                <span className="inline-flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-indigo-500" />
                  Contexto / Evolución previa
                  {priorContext.trim() && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
                      Con datos
                    </span>
                  )}
                </span>
                {contextOpen ? (
                  <ChevronUp className="w-4 h-4 opacity-60" />
                ) : (
                  <ChevronDown className="w-4 h-4 opacity-60" />
                )}
              </button>
              {contextOpen && (
                <div className="p-3 border-t border-slate-500/15">
                  <textarea
                    value={priorContext}
                    onChange={(e) => setPriorContext(e.target.value)}
                    rows={3}
                    placeholder="Pega brevemente antecedentes o el último control desde tu ficha (se anonimiza automáticamente antes de enviarse)..."
                    className={`w-full resize-none rounded-lg border p-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-sky-500 ${textareaCls}`}
                  />
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Panel Derecho: Multi-documento */}
        <section
          className={`border rounded-2xl shadow-xs flex flex-col overflow-hidden ${panelCls}`}
        >
          <div className="px-4 pt-3 border-b border-slate-500/15 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              {DOC_TABS.map((tab) => {
                const active = activeDocTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveDocTab(tab.id)}
                    className={`px-3 py-2 text-xs font-medium border-b-2 transition cursor-pointer ${
                      active
                        ? "border-sky-500 text-sky-600 dark:text-sky-400"
                        : "border-transparent opacity-60 hover:opacity-100"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 pb-2">
              {activeDocTab === "ficha" && (
                <div className="flex items-center gap-1">
                  <select
                    value={selectedTemplateId}
                    onChange={(e) => setSelectedTemplateId(e.target.value)}
                    className={`text-xs border rounded-lg px-2.5 py-1.5 ${
                      darkMode
                        ? "bg-slate-800 border-slate-700 text-slate-200"
                        : "bg-white border-slate-300 text-slate-700"
                    }`}
                  >
                    {templates.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => setTemplatesOpen(true)}
                    title="Crear o editar plantillas"
                    className="text-xs font-medium px-2 py-1.5 rounded-lg border border-sky-500/30 text-sky-600 dark:text-sky-400 hover:bg-sky-500/10 cursor-pointer"
                  >
                    + Plantilla
                  </button>
                </div>
              )}

              {byok.useIntegratedLlm ? (
                <>
                  <select
                    value={byok.llmModel}
                    onChange={(e) =>
                      handleSaveByok({ ...byok, llmModel: e.target.value })
                    }
                    title="Modelo de IA y costo estimado por ficha"
                    className={`text-xs border rounded-lg px-2 py-1.5 max-w-[240px] truncate ${
                      darkMode
                        ? "bg-slate-800 border-slate-700 text-slate-200"
                        : "bg-white border-slate-300 text-slate-700"
                    }`}
                  >
                    {LLM_MODELS_BY_PROVIDER[byok.llmProvider].map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>

                  <button
                    onClick={handleGenerateActiveDoc}
                    disabled={
                      isGenerating ||
                      (!transcript.trim() &&
                        !labResults.trim() &&
                        !priorContext.trim())
                    }
                    title="Generar documento (Atajo: Alt + G)"
                    className="inline-flex items-center gap-1.5 bg-sky-600 hover:bg-sky-700 disabled:bg-slate-400/40 text-white text-xs font-medium px-3 py-1.5 rounded-lg transition cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {isGenerating ? "Generando..." : "Generar"}
                  </button>

                  <button
                    onClick={handleCopyActiveDoc}
                    disabled={!activeNoteText.trim()}
                    title="Copiar al portapapeles (Atajo: Alt + C)"
                    className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-400/30 text-white text-xs font-medium px-3 py-1.5 rounded-lg transition cursor-pointer"
                  >
                    {copied ? (
                      <>
                        <Check className="w-3.5 h-3.5" /> Copiado
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" /> Copiar
                      </>
                    )}
                  </button>
                </>
              ) : (
                <>
                  <button
                    onClick={handleCopyTranscriptOnly}
                    disabled={!transcript.trim()}
                    className={`inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1.5 rounded-lg border transition cursor-pointer disabled:opacity-40 ${
                      darkMode
                        ? "border-slate-700 hover:bg-slate-800 text-slate-200"
                        : "border-slate-300 hover:bg-slate-100 text-slate-700"
                    }`}
                  >
                    {copiedTranscriptOnly ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-500" />{" "}
                        Copiada
                      </>
                    ) : (
                      "Solo copiar transcripción"
                    )}
                  </button>
                  <button
                    onClick={handleCopyActiveDoc}
                    disabled={!transcript.trim()}
                    title="Copiar Prompt + Transcripción (Atajo: Alt + C)"
                    className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-400/30 text-white text-xs font-medium px-3 py-1.5 rounded-lg transition cursor-pointer"
                  >
                    {copied ? (
                      <>
                        <Check className="w-3.5 h-3.5" /> Copiado
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" /> Copiar Prompt +
                        Transcripción
                      </>
                    )}
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="flex-1 p-4 flex flex-col gap-3">
            {byok.useIntegratedLlm ? (
              <>
                <textarea
                  value={activeNoteText}
                  onChange={(e) =>
                    setDocs((prev) => ({
                      ...prev,
                      [activeDocTab]: e.target.value,
                    }))
                  }
                  placeholder="Selecciona una pestaña y pulsa Generar (Alt + G) para obtener el documento en texto plano limpio..."
                  className={`w-full flex-1 min-h-[340px] resize-none rounded-xl border p-3.5 text-sm font-mono leading-relaxed focus:outline-none focus:ring-2 focus:ring-sky-500 ${textareaCls}`}
                />

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={refineInstruction}
                    onChange={(e) => setRefineInstruction(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !isGenerating) {
                        void handleRefineActiveDoc();
                      }
                    }}
                    disabled={isGenerating || !activeNoteText.trim()}
                    placeholder="Pedir ajuste (ej. hacer más breve, agregar signos de alarma)..."
                    className={`flex-1 rounded-lg border px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-sky-500 disabled:opacity-50 ${
                      darkMode
                        ? "bg-slate-800 border-slate-700 text-slate-100"
                        : "bg-white border-slate-300 text-slate-800"
                    }`}
                  />
                  <button
                    onClick={handleRefineActiveDoc}
                    disabled={
                      isGenerating ||
                      !activeNoteText.trim() ||
                      !refineInstruction.trim()
                    }
                    className="bg-slate-800 hover:bg-slate-700 dark:bg-sky-600 dark:hover:bg-sky-700 disabled:opacity-40 text-white text-xs font-medium px-3.5 py-2 rounded-lg transition cursor-pointer"
                  >
                    Actualizar
                  </button>
                </div>
              </>
            ) : (
              <textarea
                readOnly
                value={assembledPrompt}
                className={`w-full flex-1 min-h-[380px] resize-none rounded-xl border p-3.5 text-xs font-mono leading-relaxed focus:outline-none ${textareaCls}`}
              />
            )}
          </div>
        </section>
      </main>

      {/* Pie de página con estimador de consumo y buenas prácticas */}
      <footer
        className={`border-t px-5 py-2 text-[11px] flex flex-wrap items-center justify-between gap-2 ${subBarCls}`}
      >
        <div>
          Audio: <strong>{formatTimer(elapsedSeconds)}</strong> · Costo aprox.:{" "}
          <strong>~${estimatedCostUsd} USD</strong>{" "}
          {!byok.useIntegratedLlm && "(Solo Deepgram)"}
        </div>
        <div className="opacity-75">
          Herramienta de apoyo temporal: evita grabar nombres o RUT, revisa
          siempre el texto antes de trasladarlo a la ficha clínica oficial y
          limpia la sesión al finalizar.
        </div>
      </footer>

      <SettingsModal
        isOpen={settingsOpen}
        config={byok}
        darkMode={darkMode}
        onClose={() => setSettingsOpen(false)}
        onSave={handleSaveByok}
        onClear={handleClearByok}
      />

      <TemplatesModal
        isOpen={templatesOpen}
        templates={templates}
        byok={byok}
        darkMode={darkMode}
        onClose={() => setTemplatesOpen(false)}
        onSaveTemplates={(next) => void handleSaveTemplates(next)}
      />

      <QuickGuideModal
        isOpen={guideOpen}
        darkMode={darkMode}
        onClose={() => setGuideOpen(false)}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <AuthModal
        isOpen={authOpen}
        user={user}
        darkMode={darkMode}
        onClose={() => setAuthOpen(false)}
        onSignOut={() => void handleSignOut()}
      />
    </div>
  );
}
