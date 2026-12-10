"use client";

import { useState, useTransition } from "react";
import { setMeetingStatus } from "./actions";

const OPTIONS = [
  { value: "pendiente", label: "Pendiente" },
  { value: "confirmada", label: "Confirmada" },
  { value: "realizada", label: "Realizada" },
  { value: "cancelada", label: "Cancelada" },
];

export function MeetingStatus({ id, status }: { id: string; status: string }) {
  const [pending, start] = useTransition();
  const [value, setValue] = useState(status);
  const [error, setError] = useState("");
  return (
    <div className="flex flex-col items-end gap-1">
      <select
        aria-label="Estado de la reunión"
        value={value}
        disabled={pending}
        onChange={(e) => {
          const next = e.target.value;
          const prev = value;
          setValue(next);
          setError("");
          start(async () => {
            const res = await setMeetingStatus(id, next);
            if (!res.ok) {
              setValue(prev);
              setError(res.error ?? "No se pudo guardar.");
            }
          });
        }}
        className="rounded-lg border border-border bg-surface px-2 py-1.5 text-base text-text-primary sm:text-sm"
      >
        {OPTIONS.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  );
}
