import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";
import { GoogleGenAI } from "@google/genai";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const deepgramKey =
    req.headers.get("x-deepgram-key")?.trim() || process.env.DEEPGRAM_API_KEY;
  const llmProvider = (
    req.headers.get("x-llm-provider") ||
    process.env.LLM_PROVIDER ||
    "gemini"
  )
    .trim()
    .toLowerCase();
  const llmKey =
    req.headers.get("x-llm-key")?.trim() || process.env.LLM_API_KEY;
  const llmModel =
    req.headers.get("x-llm-model")?.trim() ||
    process.env.LLM_MODEL ||
    (llmProvider === "gemini" ? "gemini-4-neon" : "gpt-4o-mini");

  const results = {
    deepgram: { ok: false, message: "No configurada" },
    llm: { ok: false, message: "No configurada" },
  };

  if (deepgramKey) {
    try {
      const dgRes = await fetch("https://api.deepgram.com/v1/auth/grant", {
        method: "POST",
        headers: {
          Authorization: `Token ${deepgramKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ ttl_seconds: 10 }),
        cache: "no-store",
      });
      if (dgRes.ok) {
        results.deepgram = { ok: true, message: "Conectada correctamente" };
      } else {
        results.deepgram = {
          ok: false,
          message: `Error HTTP ${dgRes.status}`,
        };
      }
    } catch {
      results.deepgram = { ok: false, message: "Error de red con Deepgram" };
    }
  }

  if (llmKey) {
    try {
      if (llmProvider === "gemini") {
        const ai = new GoogleGenAI({ apiKey: llmKey });
        await ai.models.generateContent({
          model: llmModel,
          contents: "ok",
          config: { maxOutputTokens: 2 },
        });
        results.llm = { ok: true, message: `Gemini (${llmModel}) OK` };
      } else {
        const openai = new OpenAI({ apiKey: llmKey });
        await openai.models.list();
        results.llm = { ok: true, message: `OpenAI (${llmModel}) OK` };
      }
    } catch (err) {
      results.llm = {
        ok: false,
        message:
          err instanceof Error ? err.message.slice(0, 80) : "Llave inválida",
      };
    }
  }

  return NextResponse.json(results);
}
