import { NextRequest, NextResponse } from "next/server";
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
    (llmProvider === "anthropic" ? "claude-sonnet-5-5" : "gemini-4-neon");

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
      if (llmProvider === "anthropic" || llmModel.startsWith("claude-")) {
        const antRes = await fetch("https://api.anthropic.com/v1/messages", {
          method: "POST",
          headers: {
            "x-api-key": llmKey,
            "anthropic-version": "2023-06-01",
            "content-type": "application/json",
          },
          body: JSON.stringify({
            model: llmModel,
            max_tokens: 1,
            messages: [{ role: "user", content: "ok" }],
          }),
        });
        if (antRes.ok) {
          results.llm = { ok: true, message: `Anthropic (${llmModel}) OK` };
        } else {
          results.llm = {
            ok: false,
            message: `Error Anthropic HTTP ${antRes.status}`,
          };
        }
      } else {
        const ai = new GoogleGenAI({ apiKey: llmKey });
        await ai.models.generateContent({
          model: llmModel,
          contents: "ok",
          config: { maxOutputTokens: 2 },
        });
        results.llm = { ok: true, message: `Gemini (${llmModel}) OK` };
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
