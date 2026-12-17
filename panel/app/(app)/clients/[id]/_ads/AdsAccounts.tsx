"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Link2, Plus, Trash2, XCircle } from "lucide-react";
import { Card, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import { Input } from "@/components/ui/Input";
import { Badge } from "@/components/ui/Badge";
import { PLATFORM_LABELS } from "@/lib/adplatforms/types";
import type { AdAccountRow, MetaConnectionHealth } from "@/lib/adplatforms/accounts";
import { linkAdAccount, listLinkableAccounts, loadMetaHealth, unlinkAdAccount, updateMetaPage, type LinkableOptions } from "../adsActions";

const TOKEN_WARN_DAYS = 10;

/** Estado de la conexión de Facebook del cliente: lectura, escritura y vencimiento. */
function MetaHealthBanner({ clientId }: { clientId: string }) {
  const [health, setHealth] = useState<MetaConnectionHealth | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadMetaHealth(clientId).then((r) => (r.error !== undefined ? setError(r.error) : setHealth(r.health)));
  }, [clientId]);

  if (error) return <p className="text-xs text-danger">{error}</p>;
  if (!health) return <p className="text-xs text-text-muted">Verificando la conexión con Facebook…</p>;

  const reconnect = (
    <a href={`/clients/${clientId}?tab=metricas`} className="font-medium text-accent hover:underline">
      Reconectar en Métricas →
    </a>
  );
  if (!health.connected) {
    return (
      <div className="rounded-xl border border-warning/30 bg-warning/5 p-3 text-sm text-warning">
        El cliente no tiene Facebook conectado. Conectalo en la pestaña Métricas y aceptá los permisos de anuncios. {reconnect}
      </div>
    );
  }
  if (health.expired) {
    return <div className="rounded-xl border border-danger/30 bg-danger/5 p-3 text-sm text-danger">La conexión con Facebook venció o se revocó. {reconnect}</div>;
  }
  return (
    <div className="flex flex-col gap-1.5 rounded-xl border border-border bg-bg/40 p-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium text-text-primary">Conexión con Facebook</span>
        <Badge tone={health.canRead ? "success" : "danger"}>
          <span className="inline-flex items-center gap-1">
            {health.canRead ? <CheckCircle2 className="h-3 w-3" /> : <XCircle className="h-3 w-3" />} Lectura
          </span>
        </Badge>
        <Badge tone={health.canWrite ? "success" : "danger"}>
          <span className="inline-flex items-center gap-1">
            {health.canWrite ? <CheckCircle2 className="h-3 w-3" /> : <XCircle className="h-3 w-3" />} Escritura (crear y pausar)
          </span>
        </Badge>
        {health.expiresAt == null ? (
          <Badge tone="neutral">No vence</Badge>
        ) : (
          <Badge tone={(health.daysLeft ?? 0) <= TOKEN_WARN_DAYS ? "warning" : "neutral"}>
            Vence en {health.daysLeft} día{health.daysLeft === 1 ? "" : "s"}
          </Badge>
        )}
      </div>
      {health.missing.length > 0 && (
        <p className="text-xs text-warning">
          Faltan permisos: {health.missing.join(", ")}. Hay que reconectar y aceptarlos. {reconnect}
        </p>
      )}
      {health.expiresAt != null && (health.daysLeft ?? 0) <= TOKEN_WARN_DAYS && (
        <p className="text-xs text-warning">La conexión vence pronto: reconectala antes para que las campañas no se queden sin control. {reconnect}</p>
      )}
      {health.error && <p className="text-xs text-warning">{health.error}</p>}
    </div>
  );
}

function LinkForm({ clientId, googleConfigured, onDone }: { clientId: string; googleConfigured: boolean; onDone: () => void }) {
  const [platform, setPlatform] = useState<"meta" | "google">("meta");
  const [options, setOptions] = useState<LinkableOptions | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [account, setAccount] = useState("");
  const [manual, setManual] = useState("");
  const [page, setPage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    setOptions(null);
    setLoadError(null);
    setAccount("");
    setPage("");
    if (platform === "google" && !googleConfigured) {
      setLoadError("Google Ads no está configurado en el servidor (variables GOOGLE_ADS_*).");
      return;
    }
    listLinkableAccounts(clientId, platform).then((r) => {
      if (r.error !== undefined) setLoadError(r.error);
      else {
        setOptions(r);
        if (platform === "meta" && r.pages.length === 1) setPage(r.pages[0].id);
      }
    });
  }, [clientId, platform, googleConfigured]);

  const selectedPage = options?.pages.find((p) => p.id === page);

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border p-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Select label="Plataforma" value={platform} onChange={(e) => setPlatform(e.target.value as "meta" | "google")}>
          <option value="meta">Meta Ads (Facebook e Instagram)</option>
          <option value="google">Google Ads</option>
        </Select>
        {options && options.accounts.length > 0 ? (
          <Select label="Cuenta publicitaria" value={account} onChange={(e) => setAccount(e.target.value)}>
            <option value="">Elegí…</option>
            {options.accounts.map((a) => (
              <option key={a.id} value={a.id} disabled={Boolean(a.usedBy)}>
                {a.name} · {a.id} ({a.currency}){a.usedBy ? ` — ya es de ${a.usedBy}` : ""}
              </option>
            ))}
          </Select>
        ) : (
          <Input
            label={platform === "meta" ? "ID de la cuenta publicitaria (act_…)" : "Customer ID de Google Ads (123-456-7890)"}
            value={manual}
            onChange={(e) => setManual(e.target.value)}
            placeholder={platform === "meta" ? "act_1234567890" : "123-456-7890"}
          />
        )}
        {platform === "meta" && options && (
          <Select label="Página con la que se publican los anuncios" value={page} onChange={(e) => setPage(e.target.value)}>
            <option value="">Elegí…</option>
            {options.pages.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
                {p.instagramName ? ` (+ Instagram @${p.instagramName})` : ""}
              </option>
            ))}
          </Select>
        )}
      </div>
      {loadError && <p className="text-xs text-warning">{loadError}</p>}
      {platform === "google" && googleConfigured && (
        <p className="text-xs text-text-muted">La cuenta tiene que estar vinculada a la cuenta administradora (MCC) de Novarix.</p>
      )}
      {error && <p className="text-xs text-danger">{error}</p>}
      <div className="flex gap-2">
        <Button
          disabled={pending || !(account || manual.trim()) || (platform === "meta" && !page)}
          onClick={() =>
            start(async () => {
              setError(null);
              const res = await linkAdAccount(clientId, {
                platform,
                external_id: account || manual.trim(),
                page_id: platform === "meta" ? page : null,
                page_name: selectedPage?.name ?? null,
                instagram_id: selectedPage?.instagramId ?? null,
              });
              if (res.error !== undefined) setError(res.error);
              else onDone();
            })
          }
        >
          {pending ? "Verificando…" : "Vincular cuenta"}
        </Button>
        <Button variant="ghost" onClick={onDone}>
          Cancelar
        </Button>
      </div>
    </div>
  );
}

function MetaPagePicker({ account }: { account: AdAccountRow }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pages, setPages] = useState<LinkableOptions["pages"] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (!open) {
    return (
      <button type="button" className="text-xs text-accent hover:underline" onClick={() => {
        setOpen(true);
        listLinkableAccounts(account.client_id, "meta").then((r) => (r.error !== undefined ? setError(r.error) : setPages(r.pages)));
      }}>
        Cambiar página
      </button>
    );
  }
  return (
    <div className="flex flex-wrap items-end gap-2">
      {error && <span className="text-xs text-danger">{error}</span>}
      {pages && (
        <div className="w-64">
          <Select
            label="Página"
            defaultValue={account.meta_page_id ?? ""}
            disabled={pending}
            onChange={(e) => {
              const p = pages.find((x) => x.id === e.target.value);
              if (!p) return;
              start(async () => {
                const res = await updateMetaPage(account.id, { page_id: p.id, page_name: p.name, instagram_id: p.instagramId });
                if (res.error !== undefined) setError(res.error);
                else {
                  setOpen(false);
                  router.refresh();
                }
              });
            }}
          >
            <option value="">Elegí…</option>
            {pages.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </div>
      )}
    </div>
  );
}

export function AdsAccounts({
  clientId,
  accounts,
  googleConfigured,
  canManage,
}: {
  clientId: string;
  accounts: AdAccountRow[];
  googleConfigured: boolean;
  canManage: boolean;
}) {
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <CardTitle>Cuentas publicitarias</CardTitle>
        {canManage && !adding && (
          <Button variant="secondary" onClick={() => setAdding(true)}>
            <span className="inline-flex items-center gap-1.5">
              <Plus className="h-4 w-4" /> Vincular cuenta
            </span>
          </Button>
        )}
      </div>

      <MetaHealthBanner clientId={clientId} />

      {accounts.length === 0 && !adding && (
        <p className="text-sm text-text-muted">Todavía no hay cuentas vinculadas. Vinculá la de Meta Ads y/o la de Google Ads para ver las métricas en vivo y crear campañas.</p>
      )}
      <ul className="flex flex-col divide-y divide-border">
        {accounts.map((a) => (
          <li key={a.id} className="flex flex-wrap items-center gap-2 py-2.5">
            <Badge tone="accent">{PLATFORM_LABELS[a.platform]}</Badge>
            <span className="text-sm font-medium text-text-primary">{a.name ?? a.external_id}</span>
            <span className="num text-xs text-text-muted">
              {a.platform === "meta" ? `act_${a.external_id}` : a.external_id.replace(/(\d{3})(\d{3})(\d{4})/, "$1-$2-$3")} · {a.currency}
            </span>
            {a.platform === "meta" && (
              <span className="inline-flex items-center gap-1 text-xs text-text-muted">
                <Link2 className="h-3 w-3" /> {a.meta_page_name ?? "sin página elegida"}
              </span>
            )}
            {a.status === "error" && <Badge tone="danger" title={a.last_error ?? ""}>Error: {a.last_error?.slice(0, 80)}</Badge>}
            <div className="flex-1" />
            {canManage && a.platform === "meta" && <MetaPagePicker account={a} />}
            {canManage && (
              <button
                type="button"
                className="inline-flex items-center gap-1 text-xs text-text-muted hover:text-danger"
                disabled={pending}
                onClick={() => {
                  if (!confirm(`¿Desvincular ${a.name ?? a.external_id}? Las campañas siguen existiendo en la plataforma.`)) return;
                  start(async () => {
                    const res = await unlinkAdAccount(a.id);
                    if (res.error !== undefined) setError(res.error);
                    else router.refresh();
                  });
                }}
              >
                <Trash2 className="h-3.5 w-3.5" /> Desvincular
              </button>
            )}
          </li>
        ))}
      </ul>
      {error && <p className="text-xs text-danger">{error}</p>}
      {adding && (
        <LinkForm
          clientId={clientId}
          googleConfigured={googleConfigured}
          onDone={() => {
            setAdding(false);
            router.refresh();
          }}
        />
      )}
    </Card>
  );
}
