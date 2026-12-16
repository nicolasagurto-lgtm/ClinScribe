"use client";

import { useCallback, useEffect, useRef, useState } from "react";

interface DeepgramWord {
  word?: string;
  punctuated_word?: string;
  speaker?: number;
}

interface DeepgramResponse {
  is_final?: boolean;
  channel?: {
    alternatives?: Array<{
      transcript?: string;
      words?: DeepgramWord[];
    }>;
  };
}

const CLINICAL_KEYTERMS = [
  "losartán",
  "metformina",
  "atorvastatina",
  "salbutamol",
  "levotiroxina",
  "omeprazol",
  "paracetamol",
  "HTA",
  "DM2",
  "DLP",
  "EPOC",
  "ITU",
  "hipotiroidismo",
  "dislipidemia",
  "odinofagia",
  "disnea",
];

function formatDiarizedTranscript(
  words: DeepgramWord[] | undefined,
  fallbackText: string,
  lastSpeakerRef: { current: number | null }
): string {
  if (!words || words.length === 0) {
    return fallbackText;
  }

  const parts: string[] = [];
  let currentSpeaker: number | null = lastSpeakerRef.current;
  let buffer: string[] = [];

  for (const w of words) {
    const token = (w.punctuated_word || w.word || "").trim();
    if (!token) continue;

    const spk = typeof w.speaker === "number" ? w.speaker + 1 : null;
    if (spk !== null && spk !== currentSpeaker) {
      if (buffer.length > 0) {
        parts.push(buffer.join(" "));
        buffer = [];
      }
      currentSpeaker = spk;
      parts.push(`\nHablante ${spk}:`);
    }
    buffer.push(token);
  }

  if (buffer.length > 0) {
    parts.push(buffer.join(" "));
  }

  lastSpeakerRef.current = currentSpeaker;
  return parts.join(" ").replace(/\n\s+/g, "\n").trim();
}

export function useDeepgramStream() {
  const [isConnected, setIsConnected] = useState(false);
  const [interimText, setInterimText] = useState("");
  const [error, setError] = useState<string | null>(null);

  const socketRef = useRef<WebSocket | null>(null);
  const intentionalCloseRef = useRef(false);
  const reconnectAttemptsRef = useRef(0);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onFinalCallbackRef = useRef<((segment: string) => void) | null>(null);
  const lastSpeakerRef = useRef<number | null>(null);
  const deepgramKeyRef = useRef<string | undefined>(undefined);
  const diarizeRef = useRef<boolean>(false);

  const clearReconnectTimer = () => {
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
  };

  const closeSocketOnly = useCallback(() => {
    if (socketRef.current) {
      if (socketRef.current.readyState === WebSocket.OPEN) {
        socketRef.current.send(JSON.stringify({ type: "CloseStream" }));
      }
      socketRef.current.onopen = null;
      socketRef.current.onmessage = null;
      socketRef.current.onerror = null;
      socketRef.current.onclose = null;
      socketRef.current.close();
      socketRef.current = null;
    }
  }, []);

  const disconnect = useCallback(() => {
    intentionalCloseRef.current = true;
    clearReconnectTimer();
    reconnectAttemptsRef.current = 0;
    lastSpeakerRef.current = null;
    onFinalCallbackRef.current = null;
    closeSocketOnly();
    setIsConnected(false);
    setInterimText("");
  }, [closeSocketOnly]);

  const openConnection = useCallback(async () => {
    closeSocketOnly();

    const headers: HeadersInit = {};
    if (deepgramKeyRef.current?.trim()) {
      headers["x-deepgram-key"] = deepgramKeyRef.current.trim();
    }

    const res = await fetch("/api/deepgram-token", {
      method: "POST",
      headers,
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(body.error || "No se pudo obtener token de Deepgram.");
    }

    const { token } = (await res.json()) as { token: string };
    const params = new URLSearchParams({
      model: "nova-3-medical",
      language: "multi",
      smart_format: "true",
      interim_results: "true",
      punctuate: "true",
      diarize: diarizeRef.current ? "true" : "false",
      mip_opt_out: "true",
    });

    for (const term of CLINICAL_KEYTERMS) {
      params.append("keyterm", term);
    }

    const wsUrl = `wss://api.deepgram.com/v1/listen?${params.toString()}`;
    const ws = new WebSocket(wsUrl, ["bearer", token]);
    socketRef.current = ws;

    await new Promise<void>((resolve, reject) => {
      ws.onopen = () => {
        setIsConnected(true);
        setError(null);
        reconnectAttemptsRef.current = 0;
        resolve();
      };
      ws.onerror = () => {
        reject(new Error("Error de conexión WebSocket con Deepgram."));
      };
    });

    ws.onmessage = (event: MessageEvent<string>) => {
      try {
        const data = JSON.parse(event.data) as DeepgramResponse;
        const alt = data.channel?.alternatives?.[0];
        const text = alt?.transcript?.trim();
        if (!text) return;

        if (data.is_final) {
          const formatted = formatDiarizedTranscript(
            alt?.words,
            text,
            lastSpeakerRef
          );
          if (formatted && onFinalCallbackRef.current) {
            onFinalCallbackRef.current(formatted);
          }
          setInterimText("");
        } else {
          setInterimText(text);
        }
      } catch {
        // Ignorar mensajes no JSON
      }
    };

    ws.onclose = () => {
      setIsConnected(false);
      setInterimText("");

      if (!intentionalCloseRef.current && reconnectAttemptsRef.current < 5) {
        reconnectAttemptsRef.current += 1;
        setError("Conexión interrumpida. Reconectando automáticamente...");
        clearReconnectTimer();
        reconnectTimerRef.current = setTimeout(() => {
          void openConnection().catch(() => {
            setError("No se pudo reconectar con Deepgram.");
          });
        }, 1000);
      }
    };
  }, [closeSocketOnly]);

  const connect = useCallback(
    async (
      onFinalTranscript: (segment: string) => void,
      deepgramKey?: string,
      diarize = false
    ) => {
      intentionalCloseRef.current = false;
      reconnectAttemptsRef.current = 0;
      lastSpeakerRef.current = null;
      deepgramKeyRef.current = deepgramKey;
      diarizeRef.current = diarize;
      onFinalCallbackRef.current = onFinalTranscript;
      setError(null);
      await openConnection();
    },
    [openConnection]
  );

  const sendAudioChunk = useCallback((chunk: Blob) => {
    const ws = socketRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(chunk);
    }
  }, []);

  useEffect(() => {
    return () => {
      disconnect();
    };
  }, [disconnect]);

  return {
    isConnected,
    interimText,
    error,
    connect,
    disconnect,
    sendAudioChunk,
  };
}
