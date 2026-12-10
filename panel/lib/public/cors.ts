import "server-only";

// CORS para los endpoints publicos que usa la web estatica (novarix.agency).
const ALLOWED_ORIGINS = new Set([
  "https://novarix.agency",
  "https://www.novarix.agency",
  ...(process.env.PUBLIC_SITE_EXTRA_ORIGINS ?? "").split(",").map((o) => o.trim()).filter(Boolean),
]);

/** Headers CORS si el origen esta permitido; objeto vacio si no. */
export function publicCors(origin: string | null, methods = "POST, OPTIONS"): Record<string, string> {
  if (!origin || !ALLOWED_ORIGINS.has(origin)) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": methods,
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}
