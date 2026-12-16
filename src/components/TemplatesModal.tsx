"use client";

import { useState } from "react";
import { X, Plus, Trash2, FileText } from "lucide-react";
import type { ClinicalTemplate } from "@/types/clinical";

interface TemplatesModalProps {
  isOpen: boolean;
  templates: ClinicalTemplate[];
  darkMode: boolean;
  onClose: () => void;
  onSaveTemplates: (next: ClinicalTemplate[]) => void;
}

export function TemplatesModal({
  isOpen,
  templates,
  darkMode,
  onClose,
  onSaveTemplates,
}: TemplatesModalProps) {
  const [name, setName] = useState("");
  const [prompt, setPrompt] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);

  if (!isOpen) return null;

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
  };

  const handleEdit = (tpl: ClinicalTemplate) => {
    setEditingId(tpl.id);
    setName(tpl.name);
    setPrompt(tpl.prompt);
  };

  const handleDelete = (id: string) => {
    onSaveTemplates(templates.filter((t) => t.id !== id));
    if (editingId === id) {
      setEditingId(null);
      setName("");
      setPrompt("");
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
        className={`w-full max-w-xl rounded-2xl border shadow-2xl overflow-hidden ${cardBg}`}
      >
        <div className="px-5 py-4 border-b border-slate-200/20 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileText className="w-5 h-5 text-sky-500" />
            <h3 className="font-semibold text-base">
              Plantillas Clínicas Personalizadas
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
          <div className="space-y-2.5">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nombre de la plantilla (ej. Control Pediátrico)"
              className={inputCls}
            />
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              rows={3}
              placeholder="Instrucciones clínicas para la IA (ej. Priorizar peso, talla, percentiles, vacunas y dosis por kg)..."
              className={inputCls}
            />
            <button
              onClick={handleSubmit}
              disabled={!name.trim() || !prompt.trim()}
              className="inline-flex items-center gap-1.5 bg-sky-600 hover:bg-sky-700 disabled:bg-slate-400 text-white text-xs font-medium px-3.5 py-2 rounded-lg transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              {editingId ? "Actualizar plantilla" : "Agregar plantilla"}
            </button>
          </div>

          <div className="space-y-2 pt-2 border-t border-slate-200/20">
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
                        Predefinida
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] opacity-75 mt-0.5 line-clamp-2">
                    {tpl.prompt}
                  </p>
                </div>
                {!tpl.isDefault && (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => handleEdit(tpl)}
                      className="text-[11px] text-sky-600 hover:underline px-2 py-1 cursor-pointer"
                    >
                      Editar
                    </button>
                    <button
                      onClick={() => handleDelete(tpl.id)}
                      className="p-1 text-rose-500 hover:bg-rose-500/10 rounded cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
