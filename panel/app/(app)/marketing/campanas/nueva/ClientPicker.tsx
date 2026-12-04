"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { LoaderCircle } from "lucide-react";
import { Select } from "@/components/ui/Select";

export function ClientPicker({ clients, selected }: { clients: { id: string; name: string; has_ads: boolean }[]; selected: string | null }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div className="flex max-w-md items-end gap-3">
      <div className="flex-1">
        <Select
          label="Cliente"
          value={selected ?? ""}
          onChange={(e) => start(() => router.push(e.target.value ? `/marketing/campanas/nueva?cliente=${e.target.value}` : "/marketing/campanas/nueva"))}
        >
          <option value="">Elegí un cliente…</option>
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
              {c.has_ads ? "" : " (sin cuenta publicitaria)"}
            </option>
          ))}
        </Select>
      </div>
      {pending && <LoaderCircle className="mb-2.5 h-5 w-5 animate-spin text-text-muted" />}
    </div>
  );
}
