/**
 * Anonimiza localmente datos identificables (RUT chileno, teléfonos y correos)
 * antes de enviar texto a cualquier API externa.
 */
export function anonymizeClinicalText(text: string): string {
  if (!text) return "";

  return text
    // RUT chileno (ej. 12.345.678-9, 12345678-K, 9.876.543-2)
    .replace(/\b\d{1,2}\.?\d{3}\.?\d{3}-[\dkK]\b/g, "[DATO REDACTADO]")
    // Correos electrónicos
    .replace(
      /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g,
      "[DATO REDACTADO]"
    )
    // Teléfonos chilenos (+56 9 XXXX XXXX, 9 XXXX XXXX, +569XXXXXXXX)
    .replace(
      /(?:\+?56\s?9\s?\d{4}\s?\d{4}|\b9\s?\d{4}\s?\d{4}\b|\+?569\d{8}\b)/g,
      "[DATO REDACTADO]"
    );
}
