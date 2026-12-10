import type { Metadata } from "next";
import Link from "next/link";
import { Bullets, CtaBand, PageHeader } from "@/components/Blocks";
import { ArrowRight } from "@/components/Icons";
import { Screen } from "@/components/Screens";
import { projectById, type ScreenKind } from "@/lib/projects";
import { SERVICES } from "@/lib/services";

export const metadata: Metadata = {
  title: "Servicios: sistemas, apps, webs, marketing y automatización",
  description:
    "Sistemas de gestión a medida, apps móviles, webs y tiendas online, marketing digital y atención por WhatsApp con IA. Qué incluye cada servicio y ejemplos reales.",
  alternates: { canonical: "/servicios/" },
};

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
          {SERVICES.map((s) => (
            <a key={s.id} href={`#${s.id}`} className="rounded-full border border-line bg-white px-4 py-2 text-sm font-medium text-ink-2 hover:border-ink/40 hover:text-ink">
              {s.title}
            </a>
          ))}
        </nav>
      </PageHeader>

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
              <div className="flex items-center justify-center bg-[#EFECE5] px-6 py-12">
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
