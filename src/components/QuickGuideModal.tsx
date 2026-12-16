"use client";

import { X, BookOpen, ShieldAlert } from "lucide-react";

interface QuickGuideModalProps {
  isOpen: boolean;
  darkMode: boolean;
  onClose: () => void;
  onOpenSettings: () => void;
}

export function QuickGuideModal({
  isOpen,
  darkMode,
  onClose,
  onOpenSettings,
}: QuickGuideModalProps) {
  if (!isOpen) return null;

  const cardBg = darkMode
    ? "bg-slate-900 border-slate-700 text-slate-100"
    : "bg-white border-slate-200 text-slate-900";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
      <div
        className={`w-full max-w-lg rounded-2xl border shadow-2xl overflow-hidden ${cardBg}`}
      >
        <div className="px-5 py-4 border-b border-slate-500/20 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-sky-500" />
            <h3 className="font-semibold text-base">
              Guía de Inicio Rápido (2 minutos)
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-slate-500/10 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-3.5 text-xs leading-relaxed">
          <div
            className={`p-3 rounded-xl border ${
              darkMode
                ? "bg-slate-800/60 border-slate-700"
                : "bg-slate-50 border-slate-200"
            }`}
          >
            <div className="font-semibold text-sky-600 dark:text-sky-400 mb-1">
              1. Transcripción en vivo (Deepgram — $200 USD gratis)
            </div>
            <p className="opacity-85">
              Crea tu cuenta en <code>console.deepgram.com</code> (sin tarjeta),
              ve a <em>API Keys</em>, genera una llave y pégala en{" "}
              <strong>⚙️ Configuración</strong>. Usa{" "}
              <code>nova-3-medical</code> con <code>mip_opt_out=true</code>.
            </p>
          </div>

          <div
            className={`p-3 rounded-xl border ${
              darkMode
                ? "bg-slate-800/60 border-slate-700"
                : "bg-slate-50 border-slate-200"
            }`}
          >
            <div className="font-semibold text-indigo-600 dark:text-indigo-400 mb-1">
              2. Redacción clínica (Opcional: API o Suscripción Web)
            </div>
            <p className="opacity-85">
              Puedes usar tu suscripción web de Gemini/Claude con el botón{" "}
              <strong>Copiar Prompt Clínico + Transcripción</strong>, o sacar
              una llave en <code>aistudio.google.com</code> activando{" "}
              <em>Pay-as-you-go</em> (garantiza privacidad comercial sin
              entrenamiento) con el modelo <code>gemini-4-neon</code>.
            </p>
          </div>

          <div className="p-3 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300 flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <p>
              <strong>Resguardo legal APS:</strong> Borrador de apoyo temporal:
              evita dictar nombres o RUT, revisa siempre el texto antes de
              trasladarlo a la ficha oficial (<strong>AVIS / Rayen</strong>) y
              limpia la sesión al terminar.
            </p>
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-slate-500/20 flex items-center justify-end gap-2">
          <button
            onClick={() => {
              onClose();
              onOpenSettings();
            }}
            className="bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium px-4 py-2 rounded-lg transition cursor-pointer"
          >
            Configurar llaves ahora
          </button>
        </div>
      </div>
    </div>
  );
}
