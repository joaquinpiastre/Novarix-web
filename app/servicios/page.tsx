import type { Metadata } from "next";
import Link from "next/link";
import { Bullets, CtaBand, PageHeader } from "@/components/Blocks";
import { ArrowRight, Check } from "@/components/Icons";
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
        intro="Elegí por dónde arrancar. Muchos clientes empiezan con una web o un sistema chico y después suman la app, las campañas o la automatización."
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
              <p className="mt-5 text-[17px] leading-relaxed text-white/75">
                Además de hacer sistemas a medida, tenemos nuestro propio sistema de gestión. Ventas, stock, compras, cuentas
                corrientes, caja y facturación electrónica en un solo lugar, con un asistente de IA que conoce tus números.
              </p>
              <ul className="mt-6 space-y-2.5 text-[15px] text-white/85">
                {[
                  "Le preguntás a tu sistema «¿cuánto vendimos esta semana?» y te responde con tus datos",
                  "Te avisa solo: stock bajo, clientes que pasaron su límite, cobros por vencer",
                  "Facturación electrónica ARCA, punto de venta, preventa y reparto",
                  "Lo adaptamos a tu negocio y te acompañamos con soporte",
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
        {SERVICES.map((s, i) => (
          <section key={s.id} id={s.id} className="scroll-mt-24 overflow-hidden rounded-[28px] border border-line bg-card">
            <div className="grid lg:grid-cols-[1.15fr_1fr]">
              <div className="p-7 sm:p-10">
                <p className="font-display text-sm font-semibold text-muted">0{i + 1}</p>
                <h2 className="h-display mt-3 text-[30px] leading-[1.05] sm:text-[40px]">{s.title}</h2>
                <p className="mt-5 text-[17px] leading-relaxed text-ink-2">{s.pitch}</p>

                <div className="mt-8 grid gap-8 sm:grid-cols-2">
                  <div>
                    <p className="text-sm font-semibold text-ink">Es para vos si…</p>
                    <ul className="mt-3 space-y-2 text-[15px] leading-snug text-ink-2">
                      {s.forWho.map((f) => (
                        <li key={f} className="border-l-2 border-brand/40 pl-3">
                          {f}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-ink">Qué incluye</p>
                    <Bullets items={s.includes} className="mt-3" />
                  </div>
                </div>

                {s.examples.length > 0 && (
                  <div className="mt-8 border-t border-line pt-6">
                    <p className="text-sm font-semibold text-ink">Mirá cómo lo hicimos</p>
                    <ul className="mt-3 flex flex-col gap-2">
                      {s.examples
                        .filter((e) => projectById(e.projectId))
                        .map((e) => (
                          <li key={e.label}>
                            <Link href={`/trabajo/${e.projectId}/`} className="link-arrow text-[15px]">
                              {e.label} <ArrowRight size={15} />
                            </Link>
                          </li>
                        ))}
                    </ul>
                  </div>
                )}
              </div>
              <div className="flex items-center justify-center px-6 py-12" style={{ background: ART_BG[i % ART_BG.length] }}>
                <Screen kind={SCREEN_FOR[s.id] ?? "dashboard"} className="w-full max-w-[440px] [&>div]:mx-auto" />
              </div>
            </div>
          </section>
        ))}
      </div>

      <CtaBand title="¿No sabés por dónde arrancar?" text="Contanos cómo trabajás hoy y te recomendamos qué hacer primero para que se note rápido. La primera reunión no tiene costo." />
    </>
  );
}
