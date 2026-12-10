"use client";

import { useTransition } from "react";
import { setLeadStatus } from "./actions";

const OPTIONS = [
  { value: "nuevo", label: "Nueva" },
  { value: "contactado", label: "Contactada" },
  { value: "cliente", label: "Ya es cliente" },
  { value: "descartado", label: "Descartada" },
];

export function LeadStatus({ id, status }: { id: string; status: string }) {
  const [pending, start] = useTransition();
  return (
    <select
      aria-label="Estado de la consulta"
      defaultValue={status}
      disabled={pending}
      onChange={(e) => start(() => setLeadStatus(id, e.target.value))}
      className="rounded-lg border border-border bg-surface px-2 py-1.5 text-base text-text-primary sm:text-sm"
    >
      {OPTIONS.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}
