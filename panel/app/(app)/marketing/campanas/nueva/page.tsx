import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requirePermission } from "@/lib/auth/requirePermission";
import { can } from "@/lib/auth/permissions";
import { query, queryOne } from "@/lib/db";
import { Card } from "@/components/ui/Card";
import { isAiConfigured } from "@/lib/ai/client";
import { ClientPicker } from "../promocionar/ClientPicker";
import { NewAdForm, type NewAdClient } from "./NewAdForm";

export const dynamic = "force-dynamic";

// Generador de campañas con IA (Meta y/o Google). Arma borradores editables;
// nada se crea en la plataforma hasta tocar "Crear en plataforma" (y queda en pausa).
export default async function NewAdCampaignPage({ searchParams }: { searchParams: { cliente?: string } }) {
  const { userId, profile } = await requirePermission("ads.manage");
  const all = can(profile, "clients.manage");
  const clients = await query<{ id: string; name: string; has_ads: boolean }>(
    `select c.id, c.name, exists (select 1 from ad_accounts a where a.client_id = c.id) as has_ads
     from clients c where c.status not in ('inactivo', 'eliminado')
       and ($1::boolean or exists (select 1 from client_team t where t.client_id = c.id and t.profile_id = $2))
     order by c.name`,
    [all, userId]
  );
  const clientId = searchParams.cliente && clients.some((c) => c.id === searchParams.cliente) ? searchParams.cliente : null;

  let client: NewAdClient | null = null;
  if (clientId) {
    const [row, accounts] = await Promise.all([
      queryOne<{ id: string; name: string; city: string | null; website: string | null; phone: string | null }>(
        "select id, name, city, website, primary_contact_phone as phone from clients where id = $1",
        [clientId]
      ),
      query<{ platform: "meta" | "google"; name: string | null; currency: string | null }>("select platform, name, currency from ad_accounts where client_id = $1 order by platform", [clientId]),
    ]);
    if (row) {
      client = {
        id: row.id,
        name: row.name,
        city: row.city,
        website: row.website,
        phone: row.phone,
        platforms: accounts.map((a) => ({ platform: a.platform, name: a.name ?? "", currency: a.currency ?? "ARS" })),
      };
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href="/marketing/campanas" className="flex items-center gap-1 text-sm text-text-muted hover:text-text-primary">
          <ArrowLeft className="h-4 w-4" /> Campañas
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-text-primary">Nueva campaña con IA</h1>
        <p className="text-sm text-text-muted">
          Contale el objetivo y el presupuesto. La IA arma la campaña completa (estrategia, públicos o palabras clave, textos) usando la ficha de marca del cliente. Después la
          revisás y la creás en Meta o Google, siempre en pausa.{" "}
          <Link href="/marketing/campanas/promocionar" className="text-accent hover:underline">
            ¿Querés promocionar una publicación existente?
          </Link>
        </p>
      </div>

      <ClientPicker clients={clients} selected={clientId} basePath="/marketing/campanas/nueva" missingLabel=" (sin cuentas vinculadas)" />

      {!isAiConfigured() && <Card className="text-sm text-warning">La IA todavía no está configurada (falta ANTHROPIC_API_KEY).</Card>}

      {client && client.platforms.length === 0 && (
        <Card className="flex flex-col gap-2 text-sm">
          <p className="text-warning">Este cliente no tiene cuentas publicitarias vinculadas.</p>
          <Link href={`/clients/${client.id}?tab=pauta`} className="font-medium text-accent hover:underline">
            Vincular en la pestaña Pauta del cliente →
          </Link>
        </Card>
      )}

      {client && client.platforms.length > 0 && <NewAdForm key={client.id} client={client} />}
    </div>
  );
}
