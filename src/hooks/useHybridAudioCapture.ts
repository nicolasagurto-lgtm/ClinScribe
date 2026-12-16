"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export interface AudioLevels {
  mic: number;
  tab: number;
}

interface UseHybridAudioCaptureOptions {
  onAudioChunk?: (chunk: Blob) => void;
  includeTabAudio: boolean;
  deviceId?: string;
  mode?: "prerecorded" | "streaming";
}

export function useHybridAudioCapture({
  onAudioChunk,
  includeTabAudio,
  deviceId,
  mode = "prerecorded",
}: UseHybridAudioCaptureOptions) {
  const [levels, setLevels] = useState<AudioLevels>({ mic: 0, tab: 0 });
  const [isPaused, setIsPaused] = useState(false);
  const [isSilentWarning, setIsSilentWarning] = useState(false);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const tabStreamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastSoundAtRef = useRef<number>(Date.now());
  const chunksRef = useRef<Blob[]>([]);

  const stopCapture = useCallback(async (): Promise<Blob | null> => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    let finalBlob: Blob | null = null;
    const recorder = recorderRef.current;

    if (recorder) {
      if (recorder.state !== "inactive") {
        await new Promise<void>((resolve) => {
          recorder.onstop = () => resolve();
          recorder.stop();
        });
      }
      recorder.ondataavailable = null;
      recorder.onstop = null;
      recorderRef.current = null;
    }

    if (mode === "prerecorded" && chunksRef.current.length > 0) {
      finalBlob = new Blob(chunksRef.current, { type: "audio/webm" });
    }
    chunksRef.current = [];

    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }

    if (tabStreamRef.current) {
      tabStreamRef.current.getTracks().forEach((t) => t.stop());
      tabStreamRef.current = null;
    }

    if (audioCtxRef.current) {
      void audioCtxRef.current.close();
      audioCtxRef.current = null;
    }

    setIsPaused(false);
    setIsSilentWarning(false);
    setLevels({ mic: 0, tab: 0 });
    return finalBlob;
  }, [mode]);

  const startCapture = useCallback(async () => {
    await stopCapture();
    chunksRef.current = [];
    lastSoundAtRef.current = Date.now();

    const micStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        ...(deviceId ? { deviceId: { exact: deviceId } } : {}),
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });
    micStreamRef.current = micStream;

    let tabStream: MediaStream | null = null;
    if (includeTabAudio) {
      try {
        const displayStream = await navigator.mediaDevices.getDisplayMedia({
          video: true,
          audio: true,
        });
        // Descartar pistas de video de inmediato para no consumir RAM/CPU
        displayStream.getVideoTracks().forEach((vt) => vt.stop());
        if (displayStream.getAudioTracks().length > 0) {
          tabStream = displayStream;
          tabStreamRef.current = tabStream;
        }
      } catch {
        // Si el usuario cancela compartir pestaña, continuamos solo con micrófono
        tabStream = null;
      }
    }

    const audioCtx = new AudioContext();
    audioCtxRef.current = audioCtx;
    const destination = audioCtx.createMediaStreamDestination();

    const micSource = audioCtx.createMediaStreamSource(micStream);
    const micAnalyser = audioCtx.createAnalyser();
    micAnalyser.fftSize = 256;
    micSource.connect(micAnalyser);
    micSource.connect(destination);

    let tabAnalyser: AnalyserNode | null = null;
    if (tabStream) {
      const tabSource = audioCtx.createMediaStreamSource(tabStream);
      tabAnalyser = audioCtx.createAnalyser();
      tabAnalyser.fftSize = 256;
      tabSource.connect(tabAnalyser);
      tabSource.connect(destination);
    }

    const micData = new Uint8Array(micAnalyser.frequencyBinCount);
    const tabData = tabAnalyser
      ? new Uint8Array(tabAnalyser.frequencyBinCount)
      : null;

    const updateLevels = () => {
      micAnalyser.getByteFrequencyData(micData);
      const micAvg =
        micData.reduce((acc, v) => acc + v, 0) / (micData.length || 1);

      let tabAvg = 0;
      if (tabAnalyser && tabData) {
        tabAnalyser.getByteFrequencyData(tabData);
        tabAvg = tabData.reduce((acc, v) => acc + v, 0) / (tabData.length || 1);
      }

      const micLevel = Math.min(100, Math.round((micAvg / 128) * 100));
      const tabLevel = Math.min(100, Math.round((tabAvg / 128) * 100));

      if (micLevel >= 2 || tabLevel >= 2) {
        lastSoundAtRef.current = Date.now();
        setIsSilentWarning(false);
      } else if (
        recorderRef.current?.state === "recording" &&
        Date.now() - lastSoundAtRef.current > 15000
      ) {
        setIsSilentWarning(true);
      }

      setLevels({
        mic: micLevel,
        tab: tabLevel,
      });
      rafRef.current = requestAnimationFrame(updateLevels);
    };
    rafRef.current = requestAnimationFrame(updateLevels);

    const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
      ? "audio/webm;codecs=opus"
      : "audio/webm";

    const recorder = new MediaRecorder(destination.stream, { mimeType });
    recorderRef.current = recorder;

    recorder.ondataavailable = (event: BlobEvent) => {
      if (event.data && event.data.size > 0) {
        if (mode === "prerecorded") {
          chunksRef.current.push(event.data);
        } else if (onAudioChunk) {
          onAudioChunk(event.data);
        }
      }
    };

    recorder.start(mode === "prerecorded" ? 1000 : 250);
    setIsPaused(false);
  }, [deviceId, includeTabAudio, mode, onAudioChunk, stopCapture]);

  const togglePause = useCallback(() => {
    const recorder = recorderRef.current;
    if (!recorder) return;
    if (recorder.state === "recording") {
      recorder.pause();
      setIsPaused(true);
    } else if (recorder.state === "paused") {
      recorder.resume();
      setIsPaused(false);
    }
  }, []);

  useEffect(() => {
    return () => {
      void stopCapture();
    };
  }, [stopCapture]);

  return {
    levels,
    isPaused,
    isSilentWarning,
    startCapture,
    togglePause,
    stopCapture,
  };
}
