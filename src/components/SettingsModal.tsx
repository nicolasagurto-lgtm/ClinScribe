"use client";

import { useState } from "react";
import { X, KeyRound, Trash2, CheckCircle2, Activity } from "lucide-react";
import {
  LLM_MODELS_BY_PROVIDER,
  type AudioMode,
  type ByokConfig,
  type LlmProvider,
} from "@/types/clinical";

interface SettingsModalProps {
  isOpen: boolean;
  config: ByokConfig;
  darkMode: boolean;
  onClose: () => void;
  onSave: (next: ByokConfig) => void;
  onClear: () => void;
}

export function SettingsModal({
  isOpen,
  config,
  darkMode,
  onClose,
  onSave,
  onClear,
}: SettingsModalProps) {
  const [deepgramKey, setDeepgramKey] = useState(config.deepgramKey);
  const [audioMode, setAudioMode] = useState<AudioMode>(config.audioMode);
  const [diarize, setDiarize] = useState(config.diarize);
  const [useIntegratedLlm, setUseIntegratedLlm] = useState(
    config.useIntegratedLlm
  );
  const [syncKeysToCloud, setSyncKeysToCloud] = useState(
    Boolean(config.syncKeysToCloud)
  );
  const [llmProvider, setLlmProvider] = useState<LlmProvider>(
    config.llmProvider
  );
  const [llmKey, setLlmKey] = useState(config.llmKey);
  const [llmModel, setLlmModel] = useState(config.llmModel);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    deepgram: { ok: boolean; message: string };
    llm: { ok: boolean; message: string };
  } | null>(null);

  if (!isOpen) return null;

  const handleTestKeys = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetch("/api/test-keys", {
        method: "POST",
        headers: {
          "x-deepgram-key": deepgramKey.trim(),
          "x-llm-provider": llmProvider,
          "x-llm-key": useIntegratedLlm ? llmKey.trim() : "",
          "x-llm-model": llmModel.trim(),
        },
      });
      const data = await res.json();
      setTestResult(data);
    } catch {
      setTestResult({
        deepgram: { ok: false, message: "Error al probar" },
        llm: { ok: false, message: "Error al probar" },
      });
    } finally {
      setTesting(false);
    }
  };

  const handleProviderChange = (provider: LlmProvider) => {
    setLlmProvider(provider);
    setLlmModel(LLM_MODELS_BY_PROVIDER[provider][0].id);
  };

  const handleSave = () => {
    onSave({
      deepgramKey: deepgramKey.trim(),
      audioMode,
      diarize,
      useIntegratedLlm,
      llmProvider,
      llmKey: llmKey.trim(),
      llmModel: llmModel.trim() || LLM_MODELS_BY_PROVIDER[llmProvider][0].id,
      syncKeysToCloud,
    });
    onClose();
  };

  const cardBg = darkMode
    ? "bg-slate-900 border-slate-700 text-slate-100"
    : "bg-white border-slate-200 text-slate-900";
  const inputCls = darkMode
    ? "w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
    : "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
      <div
        className={`w-full max-w-lg rounded-2xl border shadow-2xl overflow-hidden ${cardBg}`}
      >
        <div className="px-5 py-4 border-b border-slate-200/20 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-sky-500" />
            <h3 className="font-semibold text-base">
              Configuración BYOK (Tus Propias Llaves)
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-slate-500/10 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          <p className="text-xs opacity-75">
            Tus llaves se guardan únicamente en el <code>localStorage</code> de
            tu navegador y nunca se almacenan en ningún servidor.
          </p>

          <div>
            <label className="block text-xs font-semibold mb-1 text-sky-600 dark:text-sky-400">
              Deepgram API Key (Requisito principal — Transcripción en vivo)
            </label>
            <input
              type="password"
              value={deepgramKey}
              onChange={(e) => setDeepgramKey(e.target.value)}
              placeholder="dg_..."
              className={inputCls}
            />
          </div>

          <div
            className={`rounded-xl p-3.5 text-xs space-y-1.5 border ${
              darkMode
                ? "bg-slate-800/70 border-slate-700"
                : "bg-sky-50 border-sky-100 text-slate-700"
            }`}
          >
            <div className="font-semibold text-sky-600 dark:text-sky-400">
              Cómo obtener $200 USD gratis en Deepgram (sin tarjeta):
            </div>
            <p>
              1. Crea tu cuenta en <code>console.deepgram.com</code>.
            </p>
            <p>
              2. Ve a <em>API Keys</em> y genera una llave con rol{" "}
              <em>Member/Admin</em>.
            </p>
            <p>
              3. Pégala arriba. Con esto ya puedes transcribir y copiar prompts
              gratis a tu Gemini o Claude web.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <div>
              <label className="block text-xs font-medium mb-1">
                Modo de audio Deepgram
              </label>
              <select
                value={audioMode}
                onChange={(e) => setAudioMode(e.target.value as AudioMode)}
                className={inputCls}
              >
                <option value="prerecorded">Pregrabado (Ahorro)</option>
                <option value="streaming">Streaming en vivo</option>
              </select>
            </div>
            <label className="flex items-center justify-between gap-2 pt-5 cursor-pointer select-none">
              <span className="text-xs font-medium">
                Separar hablantes (Diarize)
              </span>
              <input
                type="checkbox"
                checked={diarize}
                onChange={(e) => setDiarize(e.target.checked)}
                className="rounded border-slate-300 text-sky-600"
              />
            </label>
          </div>

          <label className="flex items-center justify-between gap-2 pt-2 border-t border-slate-500/20 cursor-pointer select-none">
            <span className="text-xs font-medium">
              Sincronizar mis API Keys cifradas entre boxes (AES-256-GCM)
            </span>
            <input
              type="checkbox"
              checked={syncKeysToCloud}
              onChange={(e) => setSyncKeysToCloud(e.target.checked)}
              className="rounded border-slate-300 text-sky-600"
            />
          </label>

          <label className="flex items-center justify-between gap-2 pt-2 border-t border-slate-500/20 cursor-pointer select-none">
            <span className="text-xs font-medium">
              Usar API de IA integrada (Opcional)
            </span>
            <input
              type="checkbox"
              checked={useIntegratedLlm}
              onChange={(e) => setUseIntegratedLlm(e.target.checked)}
              className="rounded border-slate-300 text-sky-600"
            />
          </label>

          {useIntegratedLlm && (
            <div className="space-y-3 pt-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">
                    Proveedor de IA
                  </label>
                  <select
                    value={llmProvider}
                    onChange={(e) =>
                      handleProviderChange(e.target.value as LlmProvider)
                    }
                    className={inputCls}
                  >
                    <option value="gemini">Google Gemini</option>
                    <option value="anthropic">Anthropic (Claude)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">
                    Modelo
                  </label>
                  <select
                    value={llmModel}
                    onChange={(e) => setLlmModel(e.target.value)}
                    className={inputCls}
                  >
                    {LLM_MODELS_BY_PROVIDER[llmProvider].map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">
                  LLM API Key (
                  {llmProvider === "gemini"
                    ? "Google AI Studio"
                    : "Anthropic Console"}
                  )
                </label>
                <input
                  type="password"
                  value={llmKey}
                  onChange={(e) => setLlmKey(e.target.value)}
                  placeholder={llmProvider === "gemini" ? "AIza..." : "sk-ant-..."}
                  className={inputCls}
                />
              </div>
            </div>
          )}

          {testResult && (
            <div
              className={`rounded-xl p-3 text-xs space-y-1 border ${
                darkMode
                  ? "bg-slate-800 border-slate-700"
                  : "bg-slate-50 border-slate-200"
              }`}
            >
              <div className="flex items-center justify-between">
                <span>Deepgram:</span>
                <span
                  className={
                    testResult.deepgram.ok
                      ? "text-emerald-500 font-medium"
                      : "text-rose-500 font-medium"
                  }
                >
                  {testResult.deepgram.message}
                </span>
              </div>
              {useIntegratedLlm && (
                <div className="flex items-center justify-between">
                  <span>Proveedor IA:</span>
                  <span
                    className={
                      testResult.llm.ok
                        ? "text-emerald-500 font-medium"
                        : "text-rose-500 font-medium"
                    }
                  >
                    {testResult.llm.message}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200/20 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setDeepgramKey("");
                setLlmKey("");
                setTestResult(null);
                onClear();
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-600 hover:bg-rose-500/10 px-3 py-2 rounded-lg transition cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Borrar
            </button>
            <button
              onClick={() => void handleTestKeys()}
              disabled={testing}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-600 hover:bg-sky-500/10 px-3 py-2 rounded-lg transition cursor-pointer disabled:opacity-50"
            >
              <Activity className="w-3.5 h-3.5" />
              {testing ? "Probando..." : "Probar llaves"}
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="text-xs font-medium px-3.5 py-2 rounded-lg hover:bg-slate-500/10 transition cursor-pointer"
            >
              Cancelar
            </button>
            <button
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium px-4 py-2 rounded-lg transition cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Guardar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
