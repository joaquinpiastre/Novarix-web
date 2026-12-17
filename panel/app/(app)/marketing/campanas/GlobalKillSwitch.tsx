"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { OctagonX } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { setGlobalAutopilotKill } from "../../clients/[id]/adsActions";

/** Apagado de emergencia de TODOS los pilotos automáticos. */
export function GlobalKillSwitch({ on, canTurnOff }: { on: boolean; canTurnOff: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const toggle = (next: boolean) =>
    start(async () => {
      setError(null);
      const res = await setGlobalAutopilotKill(next);
      if (res.error !== undefined) setError(res.error);
      else router.refresh();
    });

  return (
    <div
      className={
        on
          ? "flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-danger/40 bg-danger/5 px-4 py-3 text-sm"
          : "flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-surface px-4 py-3 text-sm"
      }
    >
      <span className={on ? "font-medium text-danger" : "text-text-muted"}>
        {on
          ? "Apagado de emergencia activo: ningún piloto automático hace cambios."
          : "Pilotos automáticos habilitados (cada cliente lo prende o apaga en su pestaña Pauta)."}
      </span>
      {on ? (
        canTurnOff && (
          <Button variant="secondary" disabled={pending} onClick={() => toggle(false)}>
            Volver a habilitar
          </Button>
        )
      ) : (
        <Button
          variant="danger"
          disabled={pending}
          onClick={() => {
            if (confirm("¿Apagar TODOS los pilotos automáticos ahora?")) toggle(true);
          }}
        >
          <span className="inline-flex items-center gap-1.5">
            <OctagonX className="h-4 w-4" /> Apagado de emergencia global
          </span>
        </Button>
      )}
      {error && <p className="w-full text-xs text-danger">{error}</p>}
    </div>
  );
}
