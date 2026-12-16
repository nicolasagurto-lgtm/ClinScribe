"use client";

import { useRef, useState } from "react";
import {
  X,
  Plus,
  Trash2,
  FileText,
  Sparkles,
  Copy,
  Download,
  Upload,
  FlaskConical,
} from "lucide-react";
import { sanitizeClinicalTranscript } from "@/utils/anonymize";
import type { ByokConfig, ClinicalTemplate } from "@/types/clinical";

interface TemplatesModalProps {
  isOpen: boolean;
  templates: ClinicalTemplate[];
  byok: ByokConfig;
  darkMode: boolean;
  onClose: () => void;
  onSaveTemplates: (next: ClinicalTemplate[]) => void;
}

type CreatorMode = "example" | "description";

export function TemplatesModal({
  isOpen,
  templates,
  byok,
  darkMode,
  onClose,
  onSaveTemplates,
}: TemplatesModalProps) {
  const [name, setName] = useState("");
  const [prompt, setPrompt] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);

  const [creatorMode, setCreatorMode] = useState<CreatorMode>("example");
  const [aiInput, setAiInput] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [previewText, setPreviewText] = useState("");
  const [aiError, setAiError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

  const hasLlmKey = Boolean(byok.llmKey?.trim());

  const handleGenerateWithAi = async () => {
    if (!aiInput.trim() || !hasLlmKey) return;
    setAiLoading(true);
    setAiError(null);
    try {
      const cleanInput =
        creatorMode === "example"
          ? sanitizeClinicalTranscript(aiInput).sanitized
          : aiInput.trim();

      const res = await fetch("/api/templates/generate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-llm-provider": byok.llmProvider,
          "x-llm-key": byok.llmKey,
          "x-llm-model": byok.llmModel,
        },
        body: JSON.stringify({ mode: creatorMode, input: cleanInput }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        text?: string;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || "No se pudo generar.");
      if (data.text) setPrompt(data.text);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "Error al generar.");
    } finally {
      setAiLoading(false);
    }
  };

  const handlePreviewTemplate = async () => {
    if (!prompt.trim() || !hasLlmKey) return;
    setAiLoading(true);
    setAiError(null);
    setPreviewText("");
    try {
      const res = await fetch("/api/templates/generate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-llm-provider": byok.llmProvider,
          "x-llm-key": byok.llmKey,
          "x-llm-model": byok.llmModel,
        },
        body: JSON.stringify({ mode: "preview", input: prompt.trim() }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        text?: string;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || "Error al previsualizar.");
      setPreviewText(data.text || "");
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "Error al probar.");
    } finally {
      setAiLoading(false);
    }
  };

  const handleSubmit = () => {
    if (!name.trim() || !prompt.trim()) return;
    if (editingId) {
      onSaveTemplates(
        templates.map((t) =>
          t.id === editingId
            ? { ...t, name: name.trim(), prompt: prompt.trim() }
            : t
        )
      );
      setEditingId(null);
    } else {
      onSaveTemplates([
        ...templates,
        {
          id: `custom-${Date.now()}`,
          name: name.trim(),
          prompt: prompt.trim(),
          isDefault: false,
        },
      ]);
    }
    setName("");
    setPrompt("");
    setAiInput("");
    setPreviewText("");
  };

  const handleDuplicate = (tpl: ClinicalTemplate) => {
    setEditingId(null);
    setName(`${tpl.name} (Copia)`);
    setPrompt(tpl.prompt);
    setPreviewText("");
  };

  const handleEdit = (tpl: ClinicalTemplate) => {
    setEditingId(tpl.id);
    setName(tpl.name);
    setPrompt(tpl.prompt);
    setPreviewText("");
  };

  const handleDelete = (id: string) => {
    onSaveTemplates(templates.filter((t) => t.id !== id));
    if (editingId === id) {
      setEditingId(null);
      setName("");
      setPrompt("");
    }
  };

  const handleExportJson = (single?: ClinicalTemplate) => {
    const payload = single ? [single] : templates.filter((t) => !t.isDefault);
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = single
      ? `plantilla-${single.name.toLowerCase().replace(/\s+/g, "-")}.json`
      : "plantillas-clinscribe.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as ClinicalTemplate[];
      if (!Array.isArray(parsed)) return;
      const imported = parsed
        .filter((t) => t.name && t.prompt)
        .map((t, idx) => ({
          id: `imported-${Date.now()}-${idx}`,
          name: t.name,
          prompt: t.prompt,
          isDefault: false,
        }));
      if (imported.length > 0) {
        onSaveTemplates([...templates, ...imported]);
      }
    } catch {
      setAiError("Archivo JSON inválido.");
    } finally {
      e.target.value = "";
    }
  };

  const cardBg = darkMode
    ? "bg-slate-900 border-slate-700 text-slate-100"
    : "bg-white border-slate-200 text-slate-900";
  const inputCls = darkMode
    ? "w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
    : "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
      <div
        className={`w-full max-w-2xl rounded-2xl border shadow-2xl overflow-hidden ${cardBg}`}
      >
        <div className="px-5 py-4 border-b border-slate-500/20 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileText className="w-5 h-5 text-sky-500" />
            <h3 className="font-semibold text-base">
              Creador Inteligente de Plantillas
            </h3>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => handleExportJson()}
              title="Exportar plantillas propias (.json)"
              className="inline-flex items-center gap-1 text-[11px] px-2.5 py-1.5 rounded-lg border border-slate-500/30 hover:bg-slate-500/10 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> Exportar
            </button>
            <button
              onClick={() => fileInputRef.current?.click()}
              title="Importar plantillas (.json)"
              className="inline-flex items-center gap-1 text-[11px] px-2.5 py-1.5 rounded-lg border border-slate-500/30 hover:bg-slate-500/10 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" /> Importar
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json"
              onChange={(e) => void handleImportJson(e)}
              className="hidden"
            />
            <button
              onClick={onClose}
              className="p-1 rounded-lg hover:bg-slate-500/10 transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-5 space-y-4 max-h-[78vh] overflow-y-auto">
          {/* Asistente IA para crear plantilla */}
          <div
            className={`p-3.5 rounded-xl border space-y-2.5 ${
              darkMode
                ? "bg-slate-800/50 border-slate-700"
                : "bg-sky-50/60 border-sky-200"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-sky-600 dark:text-sky-400">
                <Sparkles className="w-4 h-4" />
                Asistente IA (estilo Heidi)
              </div>
              <div className="inline-flex rounded-lg p-0.5 border border-slate-500/20 text-[11px]">
                <button
                  type="button"
                  onClick={() => setCreatorMode("example")}
                  className={`px-2.5 py-1 rounded-md cursor-pointer ${
                    creatorMode === "example"
                      ? "bg-sky-600 text-white"
                      : "opacity-70"
                  }`}
                >
                  Desde ficha de ejemplo
                </button>
                <button
                  type="button"
                  onClick={() => setCreatorMode("description")}
                  className={`px-2.5 py-1 rounded-md cursor-pointer ${
                    creatorMode === "description"
                      ? "bg-sky-600 text-white"
                      : "opacity-70"
                  }`}
                >
                  Desde descripción
                </button>
              </div>
            </div>

            {creatorMode === "example" && (
              <p className="text-[11px] text-amber-700 dark:text-amber-300">
                No incluyas nombres ni RUT. Se aplicará filtro local automático
                antes de enviar.
              </p>
            )}

            <textarea
              value={aiInput}
              onChange={(e) => setAiInput(e.target.value)}
              rows={2}
              placeholder={
                creatorMode === "example"
                  ? "Pega aquí una evolución clínica real tuya para extraer su estructura..."
                  : "Describe qué plantilla necesitas (ej. Control Sala ERA adulto APS)..."
              }
              className={inputCls}
            />

            <div className="flex items-center justify-between gap-2">
              {!hasLlmKey ? (
                <span className="text-[11px] opacity-70">
                  Configura tu LLM_API_KEY en ⚙️ para usar el generador IA (o
                  crea manualmente abajo).
                </span>
              ) : (
                <span />
              )}
              <button
                type="button"
                onClick={() => void handleGenerateWithAi()}
                disabled={!hasLlmKey || !aiInput.trim() || aiLoading}
                className="inline-flex items-center gap-1.5 bg-sky-600 hover:bg-sky-700 disabled:opacity-40 text-white text-xs font-medium px-3 py-1.5 rounded-lg cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {aiLoading ? "Generando..." : "Extraer plantilla"}
              </button>
            </div>
          </div>

          {aiError && (
            <div className="text-xs text-rose-500 font-medium">{aiError}</div>
          )}

          {/* Editor manual / resultado */}
          <div className="space-y-2.5">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nombre de la plantilla (ej. Control Sala ERA)"
              className={inputCls}
            />
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              rows={4}
              placeholder="Estructura e instrucciones en texto plano (sin ** ni ###)..."
              className={inputCls}
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={handleSubmit}
                disabled={!name.trim() || !prompt.trim()}
                className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-medium px-3.5 py-2 rounded-lg transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {editingId ? "Actualizar plantilla" : "+ Guardar plantilla"}
              </button>

              <button
                type="button"
                onClick={() => void handlePreviewTemplate()}
                disabled={!hasLlmKey || !prompt.trim() || aiLoading}
                className="inline-flex items-center gap-1.5 border border-slate-500/30 hover:bg-slate-500/10 disabled:opacity-40 text-xs font-medium px-3 py-2 rounded-lg transition cursor-pointer"
              >
                <FlaskConical className="w-3.5 h-3.5 text-indigo-500" />
                Probar con consulta ficticia
              </button>
            </div>

            {previewText && (
              <textarea
                readOnly
                value={previewText}
                rows={4}
                className={`${inputCls} font-mono opacity-90`}
              />
            )}
          </div>

          {/* Lista de plantillas */}
          <div className="space-y-2 pt-2 border-t border-slate-500/20">
            <div className="text-xs font-semibold opacity-70">
              Plantillas disponibles ({templates.length})
            </div>
            {templates.map((tpl) => (
              <div
                key={tpl.id}
                className={`p-3 rounded-xl border flex items-start justify-between gap-3 ${
                  darkMode
                    ? "bg-slate-800/60 border-slate-700"
                    : "bg-slate-50 border-slate-200"
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold flex items-center gap-2">
                    {tpl.name}
                    {tpl.isDefault && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-600 dark:text-sky-400">
                        Base CESFAM
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] opacity-75 mt-0.5 line-clamp-2">
                    {tpl.prompt}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={() => handleDuplicate(tpl)}
                    title="Duplicar"
                    className="p-1 text-slate-500 hover:text-sky-500 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => handleExportJson(tpl)}
                    title="Exportar JSON"
                    className="p-1 text-slate-500 hover:text-emerald-500 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                  {!tpl.isDefault && (
                    <>
                      <button
                        onClick={() => handleEdit(tpl)}
                        className="text-[11px] text-sky-600 hover:underline px-1.5 py-1 cursor-pointer"
                      >
                        Editar
                      </button>
                      <button
                        onClick={() => handleDelete(tpl.id)}
                        className="p-1 text-rose-500 hover:bg-rose-500/10 rounded cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
