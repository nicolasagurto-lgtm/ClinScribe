import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";

export const dynamic = "force-dynamic";

function getCipherKey(): Buffer | null {
  const secret = process.env.ENCRYPTION_SECRET?.trim();
  if (!secret) return null;
  return crypto.createHash("sha256").update(secret).digest();
}

function encryptText(plain: string, key: Buffer): string {
  if (!plain) return "";
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plain, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64")}.${tag.toString("base64")}.${encrypted.toString("base64")}`;
}

function decryptText(payload: string, key: Buffer): string {
  if (!payload) return "";
  const parts = payload.split(".");
  if (parts.length !== 3) return "";
  const [ivB64, tagB64, dataB64] = parts;
  const iv = Buffer.from(ivB64, "base64");
  const tag = Buffer.from(tagB64, "base64");
  const data = Buffer.from(dataB64, "base64");
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString(
    "utf8"
  );
}

/**
 * Cifra o descifra API Keys con AES-256-GCM en el servidor antes de guardarlas
 * en Supabase (user_settings). Nunca persiste llaves en disco.
 */
export async function POST(req: NextRequest) {
  const key = getCipherKey();
  if (!key) {
    return NextResponse.json(
      { error: "ENCRYPTION_SECRET no está configurado en el servidor." },
      { status: 500 }
    );
  }

  try {
    const body = (await req.json()) as {
      action?: "encrypt" | "decrypt";
      deepgramKey?: string;
      llmKey?: string;
    };

    if (body.action === "decrypt") {
      return NextResponse.json({
        deepgramKey: body.deepgramKey
          ? decryptText(body.deepgramKey, key)
          : "",
        llmKey: body.llmKey ? decryptText(body.llmKey, key) : "",
      });
    }

    return NextResponse.json({
      encryptedDeepgramKey: body.deepgramKey
        ? encryptText(body.deepgramKey, key)
        : null,
      encryptedLlmKey: body.llmKey ? encryptText(body.llmKey, key) : null,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: "Error en cifrado/descifrado de llaves.",
        detail: err instanceof Error ? err.message : "Error desconocido",
      },
      { status: 500 }
    );
  }
}
