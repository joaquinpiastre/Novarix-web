import type { Metadata } from "next";
import Link from "next/link";
import { CtaBand, PageHeader } from "@/components/Blocks";
import { ArrowRight, Bot, Check, Globe, Layers, Megaphone, Phone } from "@/components/Icons";
import { Screen } from "@/components/Screens";
import { projectById, type ScreenKind } from "@/lib/projects";
import { SERVICES } from "@/lib/services";

export const metadata: Metadata = {
  title: "Servicios: sistemas, apps, webs, marketing y automatización",
  description:
    "Sistemas de gestión a medida, apps móviles, webs y tiendas online, marketing digital y atención por WhatsApp con IA. Qué incluye cada servicio y ejemplos reales.",
  alternates: { canonical: "/servicios/" },
};

const ART_BG = [
  "linear-gradient(135deg, #2A0A4E, #7A22E3)",
  "#EFE4FE",
  "linear-gradient(160deg, #7A22E3, #C226F4)",
  "#1C0638",
  "linear-gradient(135deg, #F7EDFF, #E3CCFD)",
];

const SERVICE_ICON: Record<string, (p: { size?: number; className?: string }) => JSX.Element> = {
  sistemas: Layers,
  apps: Phone,
  webs: Globe,
  marketing: Megaphone,
  automatizacion: Bot,
};

/** Primera parte de cada item, para mostrarlo como etiqueta corta. */
function short(t: string): string {
  return t.split(/[:(]/)[0].trim();
}

const SCREEN_FOR: Record<string, ScreenKind> = {
  sistemas: "records",
  apps: "delivery",
  webs: "booking",
  marketing: "dashboard",
  automatizacion: "chat",
};

export default function ServiciosPage() {
  return (
    <>
      <PageHeader
        eyebrow="Servicios"
        title="Un solo equipo para el software y el marketing de tu negocio"
        intro="Elegí por dónde arrancar. Después sumás lo que necesites."
      >
        <nav aria-label="Servicios" className="mt-10 flex flex-wrap gap-2">
          <a href="#novarix-erp" className="rounded-full bg-brand-magenta px-4 py-2 text-sm font-semibold text-white hover:bg-[#A915D9]">
            Novarix ERP
          </a>
          {SERVICES.map((s) => (
            <a key={s.id} href={`#${s.id}`} className="rounded-full border border-white/20 px-4 py-2 text-sm font-medium text-white/85 hover:border-white/60 hover:text-white">
              {s.title}
            </a>
          ))}
        </nav>
      </PageHeader>

      <section id="novarix-erp" className="container-site scroll-mt-24 pb-6">
        <div className="relative overflow-hidden rounded-[28px] bg-night text-white">
          <svg viewBox="0 0 200 200" className="pointer-events-none absolute -right-16 -top-16 size-[420px] text-brand-magenta/[0.14]" aria-hidden>
            <path d="M20 180 100 20l80 160" fill="none" stroke="currentColor" strokeWidth="22" strokeLinejoin="round" />
          </svg>
          <div className="relative grid gap-10 p-7 sm:p-10 lg:grid-cols-[1fr_1.05fr] lg:items-center">
            <div>
              <span className="inline-flex rounded-full bg-brand-magenta px-3 py-1 text-xs font-semibold">Sistema propio de Novarix</span>
              <h2 className="mt-4 font-display text-[32px] font-semibold leading-[1.03] tracking-[-0.03em] sm:text-[44px]">
                Novarix ERP: tu gestión completa, con inteligencia artificial
              </h2>
              <p className="mt-4 text-lg leading-relaxed text-white/75">Nuestro propio sistema de gestión, con un asistente de IA que conoce tus números.</p>
              <ul className="mt-6 space-y-2.5 text-[15px] text-white/85">
                {[
                  "Le preguntás y te responde con tus datos",
                  "Te avisa stock bajo y cobros por vencer",
                  "Factura electrónica ARCA, caja y reparto",
                ].map((t) => (
                  <li key={t} className="flex gap-2.5">
                    <Check size={18} className="mt-0.5 shrink-0 text-brand-pink" />
                    <span>{t}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Link href="/agendar/" className="btn bg-brand-magenta text-white hover:bg-[#A915D9]">
                  Pedí una demo
                </Link>
                <Link href="/productos/#erp" className="btn border border-white/25 text-white hover:border-white/60">
                  Ver qué incluye <ArrowRight size={16} />
                </Link>
              </div>
            </div>
            <div className="relative mx-auto w-full max-w-[560px] pb-8 sm:pl-24">
              <Screen kind="erp" className="w-full" />
              <Screen kind="assistant" className="absolute -bottom-16 left-0 hidden origin-bottom-left scale-[0.66] sm:block" />
            </div>
          </div>
        </div>
      </section>

      <div className="container-site space-y-6 pb-8">
        {SERVICES.map((s, i) => {
          const Icon = SERVICE_ICON[s.id] ?? Layers;
          return (
            <section key={s.id} id={s.id} className="reveal scroll-mt-24 overflow-hidden rounded-[28px] bg-card ring-1 ring-line">
              <div className={`grid lg:grid-cols-2 ${i % 2 ? "lg:[&>*:first-child]:order-2" : ""}`}>
                <div className="flex flex-col justify-center p-7 sm:p-12">
                  <span className="flex size-14 items-center justify-center rounded-2xl bg-brand-soft text-brand">
                    <Icon size={28} />
                  </span>
                  <h2 className="h-display mt-6 text-[32px] leading-[1.05] sm:text-[42px]">{s.title}</h2>
                  <p className="mt-3 text-lg leading-relaxed text-ink-2">{s.short}</p>
                  <ul className="mt-7 flex flex-wrap gap-2">
                    {s.includes.slice(0, 5).map((t) => (
                      <li key={t} className="flex items-center gap-1.5 rounded-full bg-[#F7F2FE] px-3 py-1.5 text-sm font-medium text-ink-2">
                        <Check size={15} className="text-brand" /> {short(t)}
                      </li>
                    ))}
                  </ul>
                  {s.examples.length > 0 && (
                    <div className="mt-8 flex flex-wrap items-center gap-2">
                      <span className="text-sm text-muted">Mirá:</span>
                      {s.examples
                        .filter((e) => projectById(e.projectId))
                        .slice(0, 3)
                        .map((e) => (
                          <Link
                            key={e.label}
                            href={`/trabajo/${e.projectId}/`}
                            className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-sm font-semibold text-brand ring-1 ring-brand/30 hover:bg-brand hover:text-white"
                          >
                            {projectById(e.projectId)!.client.split(/ del | y |,/)[0]} <ArrowRight size={14} />
                          </Link>
                        ))}
                    </div>
                  )}
                </div>
                <div className="flex min-h-[340px] items-center justify-center px-6 py-12" style={{ background: ART_BG[i % ART_BG.length] }}>
                  <Screen kind={SCREEN_FOR[s.id] ?? "dashboard"} className="w-full max-w-[440px] [&>div]:mx-auto" />
                </div>
              </div>
            </section>
          );
        })}
      </div>

      <CtaBand title="¿No sabés por dónde arrancar?" text="Contanos cómo trabajás hoy y te decimos qué conviene hacer primero." />
    </>
  );
}
