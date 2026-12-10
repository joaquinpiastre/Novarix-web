import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Bullets, CtaBand, ProjectCard } from "@/components/Blocks";
import { ArrowRight, ArrowUpRight } from "@/components/Icons";
import { PHONE_SCREENS, Screen } from "@/components/Screens";
import { CATEGORY_LABELS, PROJECTS, projectById } from "@/lib/projects";

export function generateStaticParams() {
  return PROJECTS.map((p) => ({ id: p.id }));
}

export function generateMetadata({ params }: { params: { id: string } }): Metadata {
  const p = projectById(params.id);
  if (!p) return {};
  return {
    title: `${p.client}: ${p.headline}`,
    description: p.summary,
    alternates: { canonical: `/trabajo/${p.id}/` },
    openGraph: { title: `${p.client} · Novarix`, description: p.summary },
  };
}

export default function ProjectPage({ params }: { params: { id: string } }) {
  const p = projectById(params.id);
  if (!p) notFound();
  const phone = PHONE_SCREENS.has(p.screen);
  const others = PROJECTS.filter((x) => x.id !== p.id && x.categories.some((c) => p.categories.includes(c))).slice(0, 3);

  return (
    <>
      <section className="container-site pb-12 pt-10 sm:pt-16">
        <Link href="/trabajo/" className="text-sm font-medium text-muted hover:text-ink">
          ← Todos los trabajos
        </Link>
        <div className="mt-8 grid items-center gap-12 lg:grid-cols-[1.1fr_1fr]">
          <div>
            <p className="eyebrow">
              {p.client} · {p.sector}
            </p>
            <h1 className="h-display mt-4 text-[38px] leading-[1.03] sm:text-[56px]">{p.headline}</h1>
            <p className="mt-6 text-lg leading-relaxed text-ink-2">{p.summary}</p>
            <div className="mt-6 flex flex-wrap gap-1.5">
              {p.categories.map((c) => (
                <span key={c} className="rounded-full bg-white px-3 py-1 text-sm font-medium text-ink-2 ring-1 ring-line">
                  {CATEGORY_LABELS[c]}
                </span>
              ))}
              <span className="rounded-full px-3 py-1 text-sm text-muted">{p.location}</span>
            </div>
            {p.link && (
              <a href={p.link.href} target="_blank" rel="noopener noreferrer" className="link-arrow mt-6">
                {p.link.label} <ArrowUpRight size={16} />
              </a>
            )}
          </div>
          <div className="flex min-h-[360px] items-center justify-center rounded-[28px] bg-[#EFECE5] p-8">
            <Screen kind={p.screen} className={phone ? "" : "w-full max-w-[480px]"} />
          </div>
        </div>
      </section>

      <section className="container-site grid gap-10 py-12 lg:grid-cols-[0.8fr_1.2fr]">
        <div>
          <p className="eyebrow">El problema</p>
          <p className="mt-4 font-display text-2xl font-medium leading-snug tracking-tight text-ink">{p.problem}</p>
        </div>
        <div>
          <p className="eyebrow">Qué hicimos</p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {p.deliverables.map((d) => (
              <div key={d.name} className="rounded-2xl border border-line bg-card p-5">
                <p className="font-display text-lg font-semibold tracking-tight">{d.name}</p>
                <p className="mt-2 text-[15px] leading-relaxed text-ink-2">{d.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {(p.features.length > 0 || p.highlights.length > 0 || p.integrations.length > 0) && (
        <section className="container-site grid gap-10 border-t border-line py-12 lg:grid-cols-3">
          {p.features.length > 0 && (
            <div className="lg:col-span-2">
              <p className="eyebrow">Lo que se puede hacer</p>
              <Bullets items={p.features} className="mt-5 sm:columns-2 sm:gap-8 [&>li]:break-inside-avoid [&>li]:pb-1" />
            </div>
          )}
          <div className="space-y-8">
            {p.highlights.length > 0 && (
              <div>
                <p className="eyebrow">En números</p>
                <ul className="mt-4 space-y-3">
                  {p.highlights.map((h) => (
                    <li key={h} className="font-display text-lg font-semibold leading-snug tracking-tight">
                      {h}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {p.integrations.length > 0 && (
              <div>
                <p className="eyebrow">Se conecta con</p>
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {p.integrations.map((i) => (
                    <span key={i} className="rounded-full bg-white px-3 py-1 text-sm text-ink-2 ring-1 ring-line">
                      {i}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      <CtaBand title={`¿Querés algo así para tu negocio?`} />

      {others.length > 0 && (
        <section className="container-site pb-20">
          <div className="flex items-end justify-between gap-4">
            <h2 className="h-display text-[28px] sm:text-[34px]">Otros trabajos</h2>
            <Link href="/trabajo/" className="link-arrow text-sm">
              Ver todos <ArrowRight size={15} />
            </Link>
          </div>
          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {others.map((o) => (
              <ProjectCard key={o.id} project={o} />
            ))}
          </div>
        </section>
      )}
    </>
  );
}
