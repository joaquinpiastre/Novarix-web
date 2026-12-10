import Link from "next/link";
import { CATEGORY_LABELS, type Project } from "@/lib/projects";
import { whatsappUrl } from "@/lib/site";
import { ArrowRight, Calendar, Check, Plus, WhatsApp } from "./Icons";
import { PHONE_SCREENS, Screen } from "./Screens";

export function PageHeader({ eyebrow, title, intro, children }: { eyebrow: string; title: React.ReactNode; intro?: string; children?: React.ReactNode }) {
  return (
    <section className="container-site pb-12 pt-12 sm:pb-16 sm:pt-20">
      <p className="eyebrow">{eyebrow}</p>
      <h1 className="h-display mt-4 max-w-4xl text-[40px] leading-[1.02] sm:text-6xl">{title}</h1>
      {intro && <p className="mt-6 max-w-2xl text-lg leading-relaxed text-ink-2">{intro}</p>}
      {children}
    </section>
  );
}

export function SectionTitle({ eyebrow, title, intro, center = false }: { eyebrow?: string; title: React.ReactNode; intro?: string; center?: boolean }) {
  return (
    <div className={center ? "mx-auto max-w-2xl text-center" : "max-w-2xl"}>
      {eyebrow && <p className="eyebrow">{eyebrow}</p>}
      <h2 className="h-display mt-3 text-[32px] leading-[1.05] sm:text-[44px]">{title}</h2>
      {intro && <p className="mt-4 text-lg leading-relaxed text-ink-2">{intro}</p>}
    </div>
  );
}

/** Cierre de cada pagina: agendar o escribir. */
export function CtaBand({
  title = "Contanos qué necesitás y te decimos cómo lo resolveríamos",
  text = "Una reunión de 30 minutos, por videollamada o en nuestra oficina de San Rafael. Sin costo y sin compromiso: salís con una idea clara de qué hacer, cuánto cuesta y cuánto tarda.",
}: {
  title?: string;
  text?: string;
}) {
  return (
    <section className="container-site py-20">
      <div className="relative overflow-hidden rounded-[28px] bg-night px-6 py-14 text-white sm:px-14 sm:py-16">
        <div className="relative max-w-2xl">
          <h2 className="font-display text-[32px] font-semibold leading-[1.05] tracking-[-0.03em] sm:text-[44px]">{title}</h2>
          <p className="mt-5 text-lg leading-relaxed text-white/70">{text}</p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link href="/agendar/" className="btn-light">
              <Calendar size={18} /> Agendar una reunión
            </Link>
            <a href={whatsappUrl()} target="_blank" rel="noopener noreferrer" className="btn border border-white/20 text-white hover:border-white/50">
              <WhatsApp size={18} className="text-whatsapp" /> Escribinos por WhatsApp
            </a>
          </div>
        </div>
        <svg viewBox="0 0 200 200" className="pointer-events-none absolute -bottom-16 -right-10 hidden size-[340px] text-white/[0.06] md:block" aria-hidden>
          <path d="M20 180 100 20l80 160" fill="none" stroke="currentColor" strokeWidth="26" strokeLinejoin="round" />
        </svg>
      </div>
    </section>
  );
}

export function Faq({ items }: { items: { q: string; a: string }[] }) {
  return (
    <div className="divide-y divide-line border-y border-line">
      {items.map((it) => (
        <details key={it.q} className="group py-5">
          <summary className="flex cursor-pointer list-none items-start justify-between gap-6 text-left font-display text-lg font-semibold tracking-tight text-ink sm:text-xl">
            {it.q}
            <Plus size={22} className="mt-1 shrink-0 text-brand transition-transform group-open:rotate-45" />
          </summary>
          <p className="mt-3 max-w-3xl text-[16px] leading-relaxed text-ink-2">{it.a}</p>
        </details>
      ))}
    </div>
  );
}

export function Bullets({ items, className = "" }: { items: string[]; className?: string }) {
  return (
    <ul className={`space-y-2.5 ${className}`}>
      {items.map((t) => (
        <li key={t} className="flex gap-2.5 text-[15px] leading-snug text-ink-2">
          <Check size={18} className="mt-0.5 shrink-0 text-brand" />
          <span>{t}</span>
        </li>
      ))}
    </ul>
  );
}

/** Tarjeta de un trabajo con su pantalla de muestra. */
export function ProjectCard({ project, large = false }: { project: Project; large?: boolean }) {
  const phone = PHONE_SCREENS.has(project.screen);
  return (
    <Link
      href={`/trabajo/${project.id}/`}
      className="group flex h-full flex-col overflow-hidden rounded-3xl border border-line bg-card transition-shadow hover:shadow-lift"
    >
      <div className={`relative flex items-end justify-center overflow-hidden bg-[#EFECE5] px-6 pt-8 ${large ? "h-[340px]" : "h-[280px]"}`}>
        <Screen
          kind={project.screen}
          className={`transition-transform duration-500 group-hover:-translate-y-1.5 ${phone ? "translate-y-10" : "w-full max-w-[460px] translate-y-6"}`}
        />
      </div>
      <div className="flex flex-1 flex-col p-6">
        <p className="text-sm text-muted">
          {project.client} · {project.location}
        </p>
        <h3 className="mt-2 font-display text-[22px] font-semibold leading-tight tracking-tight text-ink">{project.headline}</h3>
        <p className="mt-3 text-[15px] leading-relaxed text-ink-2">{project.summary}</p>
        <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-5">
          <div className="flex flex-wrap gap-1.5">
            {project.categories.slice(0, 3).map((c) => (
              <span key={c} className="rounded-full bg-[#F1EFEA] px-2.5 py-1 text-xs font-medium text-ink-2">
                {CATEGORY_LABELS[c]}
              </span>
            ))}
          </div>
          <span className="inline-flex items-center gap-1 text-sm font-semibold text-ink group-hover:text-brand">
            Ver el caso <ArrowRight size={16} />
          </span>
        </div>
      </div>
    </Link>
  );
}

export function WhatsAppFloat() {
  return (
    <a
      href={whatsappUrl()}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Escribinos por WhatsApp"
      className="fixed bottom-5 right-5 z-30 inline-flex size-14 items-center justify-center rounded-full bg-whatsapp text-white shadow-lift transition-transform hover:scale-105 print:hidden"
    >
      <WhatsApp size={28} />
    </a>
  );
}
