export interface SanitizeResult {
  sanitized: string;
  redactedCount: number;
}

/**
 * Filtro local de anonimización chilena en el navegador.
 * Censura RUTs, teléfonos, correos y menciones explícitas de identidad/domicilio
 * antes de mostrar, copiar o enviar texto a cualquier LLM.
 */
export function sanitizeClinicalTranscript(text: string): SanitizeResult {
  if (!text) return { sanitized: "", redactedCount: 0 };

  let redactedCount = 0;

  const replaceAndCount = (
    input: string,
    regex: RegExp,
    replacement: string
  ): string =>
    input.replace(regex, () => {
      redactedCount += 1;
      return replacement;
    });

  let out = text;

  // 1. RUT chileno (con puntos/guión, sin puntos, 8-9 dígitos seguidos o dictado verbal)
  out = replaceAndCount(
    out,
    /\b\d{1,2}\.?\d{3}\.?\d{3}-[\dkK]\b/g,
    "[RUT OMITIDO]"
  );
  out = replaceAndCount(
    out,
    /\b(?:rut|r\.u\.t\.?)\s*(?:es\s*)?(?:\d{7,9}|(?:un|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|trece|catorce|quince|dieciséis|diecisiete|dieciocho|diecinueve|veinte|veinti\w+|treinta)\s+millones?[^.,;\n]{0,45})/gi,
    "[RUT OMITIDO]"
  );

  // 2. Correos electrónicos y teléfonos chilenos
  out = replaceAndCount(
    out,
    /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g,
    "[CONTACTO OMITIDO]"
  );
  out = replaceAndCount(
    out,
    /(?:\+?56\s?9\s?\d{4}\s?\d{4}|\b9\s?\d{4}\s?\d{4}\b|\+?569\d{8}\b)/g,
    "[CONTACTO OMITIDO]"
  );

  // 3. Menciones explícitas de identidad o domicilio
  out = replaceAndCount(
    out,
    /\b(?:mi nombre es|me llamo|soy don|soy doña|vivo en|mi dirección es)\s+[A-ZÁÉÍÓÚÑa-záéíóúñ0-9°#.\-\s]{2,45}(?=[.,;\n]|$)/gi,
    "[DATO PERSONAL OMITIDO]"
  );

  return { sanitized: out, redactedCount };
}

export function anonymizeClinicalText(text: string): string {
  return sanitizeClinicalTranscript(text).sanitized;
}
