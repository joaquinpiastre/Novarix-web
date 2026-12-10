import Link from "next/link";
import type { Project } from "@/lib/projects";
import { SOCIALS, whatsappUrl } from "@/lib/site";
import { ArrowRight, Calendar, Check, Instagram, Plus, WhatsApp } from "./Icons";
import { ProjectArt } from "./ProjectArt";

export function PageHeader({ eyebrow, title, intro, children }: { eyebrow: string; title: React.ReactNode; intro?: string; children?: React.ReactNode }) {
  return (
    <section className="relative mb-12 overflow-hidden bg-night text-white sm:mb-16">
      <svg viewBox="0 0 200 200" className="pointer-events-none absolute -right-20 -top-24 size-[460px] text-brand-magenta/[0.13]" aria-hidden>
        <path d="M20 180 100 20l80 160" fill="none" stroke="currentColor" strokeWidth="22" strokeLinejoin="round" />
      </svg>
      <div className="container-site relative pb-14 pt-12 sm:pb-20 sm:pt-20">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-pink">{eyebrow}</p>
        <h1 className="mt-4 max-w-4xl font-display text-[40px] font-semibold leading-[1.02] tracking-[-0.03em] sm:text-6xl">{title}</h1>
        {intro && <p className="mt-6 max-w-2xl text-lg leading-relaxed text-white/75">{intro}</p>}
        {children}
      </div>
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
  title = "¿Arrancamos?",
  text = "Una reunión de 30 minutos, sin costo. Salís sabiendo qué hacer, cuánto cuesta y cuánto tarda.",
}: {
  title?: string;
  text?: string;
}) {
  return (
    <section className="container-site py-20">
      <div className="relative overflow-hidden rounded-[28px] bg-[linear-gradient(135deg,#2A0A4E_0%,#5A12B3_60%,#7A22E3_100%)] px-6 py-14 text-white sm:px-14 sm:py-16">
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
        <svg viewBox="0 0 200 200" className="pointer-events-none absolute -bottom-16 -right-10 hidden size-[340px] text-brand-magenta/30 md:block" aria-hidden>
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
  return (
    <Link
      href={`/trabajo/${project.id}/`}
      className="reveal group flex h-full flex-col overflow-hidden rounded-[28px] bg-card ring-1 ring-line transition-shadow hover:shadow-lift"
    >
      <ProjectArt id={project.id} hover className={large ? "h-[340px]" : "h-[300px]"} />
      <div className="flex flex-1 flex-col p-6">
        <p className="text-xs font-semibold uppercase tracking-wider text-brand">{project.client}</p>
        <h3 className="mt-2 font-display text-[21px] font-semibold leading-tight tracking-tight text-ink">{project.headline}</h3>
        <span className="mt-auto inline-flex items-center gap-1 pt-5 text-sm font-semibold text-ink group-hover:text-brand">
          Ver el caso <ArrowRight size={16} className="transition-transform group-hover:translate-x-1" />
        </span>
      </div>
    </Link>
  );
}

export function WhatsAppFloat() {
  const instagram = SOCIALS.find((s) => s.name === "Instagram");
  return (
    <div className="fixed bottom-5 right-5 z-30 flex flex-col items-center gap-3 print:hidden">
      {instagram && (
        <a
          href={instagram.href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Seguinos en Instagram"
          className="inline-flex size-14 items-center justify-center rounded-full bg-[linear-gradient(45deg,#F58529,#DD2A7B_45%,#8134AF_75%,#515BD4)] text-white shadow-lift transition-transform hover:scale-105"
        >
          <Instagram size={28} />
        </a>
      )}
      <a
        href={whatsappUrl()}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Escribinos por WhatsApp"
        className="inline-flex size-14 items-center justify-center rounded-full bg-whatsapp text-white shadow-lift transition-transform hover:scale-105"
      >
        <WhatsApp size={28} />
      </a>
    </div>
  );
}
