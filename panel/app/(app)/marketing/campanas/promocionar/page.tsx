import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requirePermission } from "@/lib/auth/requirePermission";
import { can } from "@/lib/auth/permissions";
import { query } from "@/lib/db";
import { Card } from "@/components/ui/Card";
import { allowedObjectives, listCreatives, loadAdSetup } from "@/lib/ads/setup";
import { isAiConfigured } from "@/lib/ai/client";
import { NewCampaign, type NewCampaignSetup } from "./NewCampaign";
import { ClientPicker } from "./ClientPicker";

export const dynamic = "force-dynamic";

export default async function PromoteCampaignPage({ searchParams }: { searchParams: { cliente?: string; pieza?: string } }) {
  const { userId, profile } = await requirePermission("ads.manage");
  // marketing solo ve los clientes que tiene asignados.
  const all = can(profile, "clients.manage");
  const clients = await query<{ id: string; name: string; has_ads: boolean }>(
    `select c.id, c.name,
            exists (select 1 from meta_assets a where a.client_id = c.id and a.asset_type = 'ad_account' and a.active) as has_ads
     from clients c where c.status not in ('inactivo', 'eliminado')
       and ($1::boolean or exists (select 1 from client_team t where t.client_id = c.id and t.profile_id = $2))
     order by c.name`,
    [all, userId]
  );
  const clientId = searchParams.cliente && clients.some((c) => c.id === searchParams.cliente) ? searchParams.cliente : null;

  let setup: NewCampaignSetup | null = null;
  let setupError: { message: string; reconnect?: boolean } | null = null;
  if (clientId) {
    const loaded = await loadAdSetup(clientId);
    if ("error" in loaded) {
      setupError = { message: loaded.error, reconnect: loaded.reconnect };
    } else {
      const s = loaded.setup;
      const creatives = await listCreatives(s);
      setup = {
        clientId,
        adAccountName: s.adAccount.name,
        currency: s.adAccount.currency,
        minDailyBudget: s.minDailyBudget,
        pageName: s.page?.name ?? null,
        instagram: s.instagram?.username ?? null,
        canManageAds: s.canManageAds,
        websiteUrl: s.websiteUrl,
        objectives: allowedObjectives(s),
        creatives,
      };
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href="/marketing/campanas" className="flex items-center gap-1 text-sm text-text-muted hover:text-text-primary">
          <ArrowLeft className="h-4 w-4" /> Campañas
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-text-primary">Promocionar una publicación</h1>
        <p className="text-sm text-text-muted">Elegí un post, reel o video del cliente. La IA te propone opciones y arma la que elijas en Meta, en pausa.</p>
      </div>

      <ClientPicker clients={clients} selected={clientId} />

      {!isAiConfigured() && (
        <Card className="text-sm text-warning">La IA todavía no está configurada (falta ANTHROPIC_API_KEY).</Card>
      )}

      {setupError && (
        <Card className="flex flex-col gap-2 text-sm">
          <p className="text-danger">{setupError.message}</p>
          {clientId && (
            <Link href={`/clients/${clientId}?tab=metricas`} className="font-medium text-accent hover:underline">
              Ir a Métricas del cliente
            </Link>
          )}
        </Card>
      )}

      {setup && <NewCampaign key={setup.clientId} setup={setup} initialCreative={searchParams.pieza ?? null} />}
    </div>
  );
}
