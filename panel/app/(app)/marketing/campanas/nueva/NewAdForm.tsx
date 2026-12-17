"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { LoaderCircle, Plus, Sparkles, Trash2 } from "lucide-react";
import { Card, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input, Textarea } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { formatAdMoney, PLATFORM_LABELS, type AdPlatform } from "@/lib/adplatforms/types";
import { GOAL_LABELS, GOALS, type Goal } from "@/lib/ads/draft";
import { generateCampaignDrafts } from "../v2actions";

export interface NewAdClient {
  id: string;
  name: string;
  city: string | null;
  website: string | null;
  phone: string | null;
  platforms: { platform: AdPlatform; name: string; currency: string }[];
}

const today = () => new Date().toISOString().slice(0, 10);
const plusDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const parseAmount = (s: string) => {
  const n = Number(s.replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : null;
};

export function NewAdForm({ client }: { client: NewAdClient }) {
  const router = useRouter();
  const has = (p: AdPlatform) => client.platforms.some((x) => x.platform === p);
  const [platforms, setPlatforms] = useState<"meta" | "google" | "both">(has("meta") ? "meta" : "google");
  const [goal, setGoal] = useState<Goal>("whatsapp");
  const [product, setProduct] = useState("");
  const [budgetMode, setBudgetMode] = useState<"daily" | "total">("daily");
  const [amount, setAmount] = useState("");
  const [start, setStart] = useState(today());
  const [end, setEnd] = useState(plusDays(30));
  const [locations, setLocations] = useState([{ name: client.city ?? "San Rafael", radius_km: 15 }]);
  const [destType, setDestType] = useState<"website" | "whatsapp">("whatsapp");
  const [url, setUrl] = useState(client.website ?? "");
  const [whatsapp, setWhatsapp] = useState(client.phone ?? "");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<{ platform: AdPlatform; id?: string; error?: string }[] | null>(null);
  const [pending, start_] = useTransition();

  const currency = client.platforms[0]?.currency ?? "ARS";
  const budget = parseAmount(amount);
  const days = end ? Math.round((Date.parse(end) - Date.parse(start)) / 86_400_000) + 1 : null;
  const total = budget == null ? null : budgetMode === "total" ? budget : days && days > 0 ? budget * days : null;
  const wantsGoogle = platforms !== "meta";

  function submit() {
    start_(async () => {
      setError(null);
      setResults(null);
      if (!budget) return setError("Poné el presupuesto.");
      const res = await generateCampaignDrafts({
        client_id: client.id,
        platforms,
        goal,
        product,
        budget_mode: budgetMode,
        budget_amount: budget,
        start_date: start,
        end_date: end || null,
        locations: locations.filter((l) => l.name.trim()).map((l) => ({ name: l.name.trim(), radius_km: Math.min(80, Math.max(1, Math.round(l.radius_km))) })),
        destination_type: destType,
        destination_url: url,
        whatsapp,
        notes,
      });
      if (res.error !== undefined) return setError(res.error);
      setResults(res.results);
      const ok = res.results.filter((r) => r.id);
      if (ok.length === 1 && res.results.length === 1) router.push(`/marketing/campanas/${ok[0].id}`);
    });
  }

  return (
    <Card className="flex max-w-3xl flex-col gap-4">
      <CardTitle>¿Qué campaña querés para {client.name}?</CardTitle>

      <div className="grid gap-3 sm:grid-cols-2">
        <Select label="Plataforma" value={platforms} onChange={(e) => setPlatforms(e.target.value as typeof platforms)}>
          <option value="meta" disabled={!has("meta")}>
            Meta Ads (Facebook e Instagram){has("meta") ? "" : " — sin cuenta vinculada"}
          </option>
          <option value="google" disabled={!has("google")}>
            Google Ads (Búsqueda){has("google") ? "" : " — sin cuenta vinculada"}
          </option>
          <option value="both" disabled={!has("meta") || !has("google")}>
            Las dos
          </option>
        </Select>
        <Select label="Objetivo" value={goal} onChange={(e) => setGoal(e.target.value as Goal)}>
          {GOALS.map((g) => (
            <option key={g} value={g}>
              {GOAL_LABELS[g]}
            </option>
          ))}
        </Select>
      </div>

      <Textarea
        label="Producto o servicio a promocionar"
        rows={2}
        value={product}
        onChange={(e) => setProduct(e.target.value)}
        placeholder="Ej: Promo de service completo para autos, 20% off en enero"
      />

      <div className="grid gap-3 sm:grid-cols-4">
        <Select label="Presupuesto" value={budgetMode} onChange={(e) => setBudgetMode(e.target.value as "daily" | "total")}>
          <option value="daily">Diario</option>
          <option value="total">Total de la campaña</option>
        </Select>
        <Input label={`Monto (${currency})`} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={budgetMode === "daily" ? "5000" : "150000"} />
        <Input label="Desde" type="date" value={start} min={today()} onChange={(e) => setStart(e.target.value)} />
        <Input label="Hasta" type="date" value={end} min={start} onChange={(e) => setEnd(e.target.value)} />
      </div>
      <p className="-mt-2 text-xs text-text-muted">
        {total != null ? (
          <>
            Gasto máximo aproximado: <span className="font-medium text-text-primary">{formatAdMoney(total, currency)}</span>
            {days ? ` en ${days} días` : ""}.
          </>
        ) : (
          "Sin fecha de fin: gasta el presupuesto diario hasta que se pause."
        )}{" "}
        Nada se gasta hasta que un admin active la campaña.
      </p>

      <div className="flex flex-col gap-2">
        <span className="text-xs font-medium text-text-muted">Zona</span>
        {locations.map((l, i) => (
          <div key={i} className="flex items-end gap-2">
            <div className="flex-1">
              <Input value={l.name} onChange={(e) => setLocations((ls) => ls.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} placeholder="Ciudad" />
            </div>
            <div className="w-32">
              <Input
                type="number"
                min={1}
                max={80}
                value={l.radius_km}
                onChange={(e) => setLocations((ls) => ls.map((x, j) => (j === i ? { ...x, radius_km: Number(e.target.value) || 1 } : x)))}
              />
            </div>
            <span className="pb-2.5 text-sm text-text-muted">km</span>
            {locations.length > 1 && (
              <button type="button" className="pb-2.5 text-text-muted hover:text-danger" onClick={() => setLocations((ls) => ls.filter((_, j) => j !== i))} aria-label="Quitar zona">
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>
        ))}
        {locations.length < 5 && (
          <button type="button" className="inline-flex w-fit items-center gap-1 text-xs text-accent hover:underline" onClick={() => setLocations((ls) => [...ls, { name: "", radius_km: 15 }])}>
            <Plus className="h-3.5 w-3.5" /> Agregar zona
          </button>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Select label="Destino" value={destType} onChange={(e) => setDestType(e.target.value as "website" | "whatsapp")}>
          <option value="whatsapp">WhatsApp</option>
          <option value="website">Página web (landing)</option>
        </Select>
        {destType === "whatsapp" && <Input label="WhatsApp" value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} placeholder="+54 9 260 …" />}
        <Input
          label={destType === "website" ? "Landing" : `Página web${wantsGoogle ? " (Google la necesita)" : " (opcional)"}`}
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://…"
        />
      </div>

      <Textarea label="Notas para la IA (opcional)" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Ej: público de 30 a 55, que no mencione precios, destacar envío gratis" />

      {error && <p className="text-sm text-danger">{error}</p>}
      {results && (
        <div className="flex flex-col gap-1.5 text-sm">
          {results.map((r) => (
            <p key={r.platform} className={r.id ? "text-success" : "text-danger"}>
              {PLATFORM_LABELS[r.platform]}:{" "}
              {r.id ? (
                <Link href={`/marketing/campanas/${r.id}`} className="font-medium underline">
                  Borrador listo, revisalo →
                </Link>
              ) : (
                r.error
              )}
            </p>
          ))}
        </div>
      )}

      <Button onClick={submit} disabled={pending || !product.trim() || !budget}>
        <span className="inline-flex items-center gap-1.5">
          {pending ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
          {pending ? "La IA está armando la campaña… (puede tardar un minuto)" : "Generar borrador con IA"}
        </span>
      </Button>
    </Card>
  );
}
