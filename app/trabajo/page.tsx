import type { Metadata } from "next";
import { CtaBand, PageHeader } from "@/components/Blocks";
import { WorkGrid } from "@/components/WorkGrid";
import { WEBSITES } from "@/lib/projects";

export const metadata: Metadata = {
  title: "Trabajos: sistemas, apps y webs que hicimos",
  description:
    "Casos reales: app de reparto con GPS, comparador de 200.000 productos, app de socios en Google Play, cobranzas, stock de frigorífico, reservas de cabañas y más.",
  alternates: { canonical: "/trabajo/" },
};

export default function TrabajoPage() {
  return (
    <>
      <PageHeader
        eyebrow="Trabajos"
        title="Lo que hicimos para otros negocios"
        intro="Una selección de los sistemas, apps y webs que están funcionando. Cada caso cuenta el problema, qué construimos y cómo se usa."
      />
      <section className="container-site pb-16">
        <WorkGrid />
      </section>
      <section className="container-site pb-8">
        <div className="rounded-[28px] border border-line bg-card p-7 sm:p-10">
          <h2 className="h-display text-[28px] sm:text-[34px]">También hicimos las webs de</h2>
          <p className="mt-3 max-w-2xl text-[16px] text-ink-2">Sitios institucionales y comerciales para empresas, profesionales e instituciones.</p>
          <ul className="mt-8 grid gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
            {WEBSITES.map((w) => (
              <li key={w.name} className="border-t border-line pt-3">
                <p className="font-semibold text-ink">{w.name}</p>
                <p className="text-sm text-muted">{w.sector}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>
      <CtaBand title="¿Tu negocio necesita algo parecido?" />
    </>
  );
}
