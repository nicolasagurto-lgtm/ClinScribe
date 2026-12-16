"use client";

import { useState } from "react";
import { X, Mail, LogOut, ShieldCheck, Cloud } from "lucide-react";
import type { User } from "@supabase/supabase-js";
import { getSupabaseBrowserClient } from "@/utils/supabaseClient";

interface AuthModalProps {
  isOpen: boolean;
  user: User | null;
  darkMode: boolean;
  onClose: () => void;
  onSignOut: () => void;
}

export function AuthModal({
  isOpen,
  user,
  darkMode,
  onClose,
  onSignOut,
}: AuthModalProps) {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const supabase = getSupabaseBrowserClient();

  const handleGoogleLogin = async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);
    const { error: err } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: window.location.origin,
      },
    });
    if (err) {
      setError(err.message);
      setLoading(false);
    }
  };

  const handleMagicLink = async () => {
    if (!supabase || !email.trim()) return;
    setLoading(true);
    setError(null);
    setMessage(null);
    const { error: err } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: {
        emailRedirectTo: window.location.origin,
      },
    });
    setLoading(false);
    if (err) {
      setError(err.message);
    } else {
      setMessage("¡Enlace mágico enviado! Revisa tu correo para iniciar sesión.");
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
        className={`w-full max-w-md rounded-2xl border shadow-2xl overflow-hidden ${cardBg}`}
      >
        <div className="px-5 py-4 border-b border-slate-500/20 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Cloud className="w-5 h-5 text-sky-500" />
            <h3 className="font-semibold text-base">
              Sincronización entre Boxes
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-slate-500/10 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          <div className="p-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
            <p>
              Tu cuenta sincroniza únicamente tus plantillas y preferencias.
              ClinScribe <strong>nunca almacena</strong> audios, transcripciones
              ni fichas de pacientes en la nube.
            </p>
          </div>

          {!supabase ? (
            <div className="p-3 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300">
              Supabase no está configurado en este entorno (
              <code>NEXT_PUBLIC_SUPABASE_URL</code>). Puedes seguir usando la
              app en modo local sin cuenta.
            </div>
          ) : user ? (
            <div className="space-y-3">
              <div
                className={`p-3 rounded-xl border ${
                  darkMode
                    ? "bg-slate-800 border-slate-700"
                    : "bg-slate-50 border-slate-200"
                }`}
              >
                <div className="opacity-70">Sesión iniciada como:</div>
                <div className="font-semibold text-sm mt-0.5">
                  {user.email}
                </div>
              </div>
              <button
                onClick={() => {
                  onSignOut();
                  onClose();
                }}
                className="w-full inline-flex items-center justify-center gap-2 bg-rose-600 hover:bg-rose-700 text-white font-medium px-4 py-2 rounded-lg transition cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                Cerrar sesión
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <button
                onClick={() => void handleGoogleLogin()}
                disabled={loading}
                className="w-full bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white font-medium px-4 py-2.5 rounded-lg transition cursor-pointer"
              >
                Continuar con Google
              </button>

              <div className="flex items-center gap-2 opacity-50">
                <div className="flex-1 h-px bg-slate-500/30" />
                <span>o con enlace mágico</span>
                <div className="flex-1 h-px bg-slate-500/30" />
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="tu.correo@cesfam.cl"
                  className={inputCls}
                />
                <button
                  onClick={() => void handleMagicLink()}
                  disabled={loading || !email.trim()}
                  className="inline-flex items-center gap-1.5 bg-slate-800 hover:bg-slate-700 dark:bg-slate-700 dark:hover:bg-slate-600 disabled:opacity-40 text-white font-medium px-3.5 py-2 rounded-lg transition cursor-pointer shrink-0"
                >
                  <Mail className="w-3.5 h-3.5" />
                  Enviar
                </button>
              </div>

              {message && (
                <div className="text-emerald-600 dark:text-emerald-400 font-medium">
                  {message}
                </div>
              )}
              {error && (
                <div className="text-rose-600 dark:text-rose-400">{error}</div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
