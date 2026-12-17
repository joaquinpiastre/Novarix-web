// Estados de las campañas del panel (sin servidor: lo usan las pantallas).

export const V2_STATUS_LABELS: Record<string, string> = {
  draft: "Borrador",
  creating: "Creándose",
  review: "Creada en pausa",
  active: "Activa",
  paused: "Pausada",
  ended: "Terminada",
  failed: "Con error",
};

export const V2_STATUS_TONE: Record<string, "neutral" | "success" | "warning" | "danger" | "accent"> = {
  draft: "neutral",
  creating: "accent",
  review: "warning",
  active: "success",
  paused: "neutral",
  ended: "neutral",
  failed: "danger",
};
