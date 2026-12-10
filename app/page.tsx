import Link from "next/link";
import { CtaBand, ProjectCard } from "@/components/Blocks";
import {
  ArrowRight,
  Bot,
  Calendar,
  FileText,
  Globe,
  Layers,
  Megaphone,
  Phone,
  Quote,
  Rocket,
  Wrench,
  WhatsApp,
} from "@/components/Icons";
import { Screen } from "@/components/Screens";
import { CLIENT_NAMES, PROJECTS } from "@/lib/projects";
import { whatsappUrl } from "@/lib/site";
import { TESTIMONIALS } from "@/lib/content";

const SERVICE_TILES = [
  { id: "sistemas", title: "Sistemas de gestión", tags: ["Stock", "Ventas", "Cobranzas"], icon: Layers, bg: "bg-brand text-white", sub: "text-white/75" },
  { id: "apps", title: "Apps móviles", tags: ["Android", "iPhone", "Reparto"], icon: Phone, bg: "bg-brand-magenta text-white", sub: "text-white/80" },
  { id: "webs", title: "Webs y tiendas", tags: ["Reservas", "Catálogo", "Venta online"], icon: Globe, bg: "bg-white text-ink ring-1 ring-line", sub: "text-muted" },
  { id: "marketing", title: "Marketing y redes", tags: ["Contenido", "Meta Ads", "Google"], icon: Megaphone, bg: "bg-brand-lilac text-brand-ink", sub: "text-brand-ink/70" },
  { id: "automatizacion", title: "WhatsApp e IA", tags: ["Atención 24 h", "Envíos", "Asistentes"], icon: Bot, bg: "bg-[#FBE8FF] text-brand-ink", sub: "text-brand-ink/70" },
];

const STEPS = [
  { icon: Calendar, title: "Reunión", text: "30 minutos, sin costo" },
  { icon: FileText, title: "Propuesta", text: "Precio y plazo por escrito" },
  { icon: Wrench, title: "Desarrollo", text: "Ves avances cada semana" },
  { icon: Rocket, title: "Puesta en marcha", text: "Capacitación y soporte" },
];

function Heading({ eyebrow, title, light = false }: { eyebrow: string; title: string; light?: boolean }) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      <p className={`text-xs font-semibold uppercase tracking-[0.14em] ${light ? "text-brand-pink" : "text-brand"}`}>{eyebrow}</p>
      <h2 className={`mt-3 font-display text-[34px] font-semibold leading-[1.05] tracking-[-0.03em] sm:text-[48px] ${light ? "text-white" : "text-ink"}`}>{title}</h2>
    </div>
  );
}

export default function HomePage() {
  const featured = PROJECTS.filter((p) => p.featured).slice(0, 6);
  return (
    <>
      {/* ===== Portada ===== */}
      <section className="relative overflow-hidden bg-night text-white">
        <svg viewBox="0 0 200 200" className="pointer-events-none absolute -right-24 -top-10 size-[560px] text-brand-magenta/[0.13]" aria-hidden>
          <path d="M20 180 100 20l80 160" fill="none" stroke="currentColor" strokeWidth="22" strokeLinejoin="round" />
        </svg>
        <svg viewBox="0 0 200 200" className="pointer-events-none absolute -bottom-40 -left-32 size-[420px] text-brand/[0.22]" aria-hidden>
          <path d="M20 180 100 20l80 160" fill="none" stroke="currentColor" strokeWidth="22" strokeLinejoin="round" />
        </svg>
        <div className="container-site relative grid items-center gap-12 pb-20 pt-14 sm:pt-20 lg:grid-cols-[1fr_1.05fr] lg:pb-28">
          <div>
            <h1 className="font-display text-[46px] font-semibold leading-[0.98] tracking-[-0.035em] sm:text-[66px] lg:text-[74px]">
              Tu negocio, <span className="text-brand-pink">ordenado</span> y vendiendo más.
            </h1>
            <p className="mt-6 max-w-md text-lg leading-relaxed text-white/75 sm:text-xl">Sistemas, apps, webs y marketing a medida. Con soporte de verdad.</p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link href="/agendar/" className="btn bg-brand-magenta text-white hover:bg-[#A915D9]">
                <Calendar size={18} /> Agendá una reunión
              </Link>
              <Link href="/trabajo/" className="btn border border-white/25 text-white hover:border-white/60">
                Ver trabajos <ArrowRight size={18} />
              </Link>
            </div>
            <dl className="mt-12 flex gap-10">
              {[
                ["+35", "proyectos"],
                ["+30", "clientes"],
                ["24 h", "de respuesta"],
              ].map(([n, l]) => (
                <div key={l}>
                  <dt className="font-display text-4xl font-semibold tracking-tight">{n}</dt>
                  <dd className="mt-1 text-sm text-white/60">{l}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="relative mx-auto w-full max-w-[600px] pb-10 sm:pl-24 lg:pb-0">
            <Screen kind="erp" className="w-full" />
            <Screen kind="assistant" className="absolute -bottom-20 left-0 hidden origin-bottom-left scale-[0.7] sm:block" />
          </div>
        </div>
      </section>

      {/* ===== Clientes ===== */}
      <section className="overflow-hidden border-b border-line bg-white py-7" aria-label="Algunos de nuestros clientes">
        <ul className="marquee gap-12">
          {[...CLIENT_NAMES, ...CLIENT_NAMES].map((n, i) => (
            <li key={i} aria-hidden={i >= CLIENT_NAMES.length} className="flex shrink-0 items-center gap-12 whitespace-nowrap font-display text-xl font-semibold tracking-tight text-ink/60">
              {n}
              <span className="size-1.5 rounded-full bg-brand-magenta/60" />
            </li>
          ))}
        </ul>
      </section>

      {/* ===== Que hacemos ===== */}
      <section className="container-site py-20 sm:py-28">
        <Heading eyebrow="Qué hacemos" title="Todo lo digital, con un solo equipo" />
        <div className="mt-14 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          <Link
            href="/servicios/#novarix-erp"
            className="reveal group relative flex flex-col overflow-hidden rounded-[28px] bg-night p-7 text-white sm:p-9 md:col-span-2 lg:row-span-2"
          >
            <span className="self-start rounded-full bg-brand-magenta px-3 py-1 text-xs font-semibold">Sistema propio</span>
            <p className="mt-4 font-display text-[32px] font-semibold leading-[1.05] tracking-[-0.03em] sm:text-[40px]">Novarix ERP con IA</p>
            <p className="mt-2 text-white/70">Ventas, stock, caja y facturación. Le preguntás y te responde.</p>
            <div className="relative mt-8 flex-1">
              <Screen kind="erp" className="w-full max-w-[520px] transition-transform duration-500 group-hover:-translate-y-1" />
            </div>
            <span className="mt-6 inline-flex items-center gap-1.5 font-semibold">
              Conocelo <ArrowRight size={18} className="transition-transform group-hover:translate-x-1" />
            </span>
          </Link>
          {SERVICE_TILES.map(({ id, title, tags, icon: Icon, bg, sub }) => (
            <Link key={id} href={`/servicios/#${id}`} className={`reveal group flex min-h-[210px] flex-col rounded-[28px] p-7 transition-transform hover:-translate-y-1 ${bg}`}>
              <Icon size={34} />
              <p className="mt-auto pt-8 font-display text-2xl font-semibold tracking-tight">{title}</p>
              <p className={`mt-1.5 text-sm ${sub}`}>{tags.join(" · ")}</p>
            </Link>
          ))}
        </div>
      </section>

      {/* ===== Trabajos ===== */}
      <section className="bg-white py-20 sm:py-28">
        <div className="container-site">
          <Heading eyebrow="Trabajos" title="Sistemas que se usan todos los días" />
          <div className="mt-14 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {featured.map((p) => (
              <ProjectCard key={p.id} project={p} />
            ))}
          </div>
          <div className="mt-12 text-center">
            <Link href="/trabajo/" className="btn-primary">
              Ver los {PROJECTS.length} trabajos <ArrowRight size={18} />
            </Link>
          </div>
        </div>
      </section>

      {/* ===== Como trabajamos ===== */}
      <section className="relative overflow-hidden bg-night py-20 text-white sm:py-28">
        <div className="container-site">
          <Heading eyebrow="Cómo trabajamos" title="Simple, de principio a fin" light />
          <ol className="relative mt-16 grid gap-10 sm:grid-cols-2 lg:grid-cols-4 lg:gap-6">
            <span className="absolute left-[12.5%] right-[12.5%] top-8 hidden h-px bg-gradient-to-r from-brand-magenta via-brand to-brand-magenta lg:block" aria-hidden />
            {STEPS.map(({ icon: Icon, title, text }, i) => (
              <li key={title} className="reveal relative flex flex-col items-center text-center">
                <span className="relative flex size-16 items-center justify-center rounded-2xl bg-brand text-white ring-8 ring-night">
                  <Icon size={28} />
                  <span className="absolute -right-2 -top-2 flex size-6 items-center justify-center rounded-full bg-brand-magenta text-xs font-bold">{i + 1}</span>
                </span>
                <p className="mt-5 font-display text-2xl font-semibold tracking-tight">{title}</p>
                <p className="mt-1.5 text-white/65">{text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ===== Testimonios ===== */}
      <section className="container-site py-20 sm:py-28">
        <Heading eyebrow="Clientes" title="Lo que dicen de nosotros" />
        <div className="mt-14 grid gap-5 lg:grid-cols-3">
          {TESTIMONIALS.map((t, i) => (
            <figure
              key={t.name}
              className={`reveal flex flex-col rounded-[28px] p-8 ${i === 1 ? "bg-brand text-white" : "bg-white text-ink ring-1 ring-line"}`}
            >
              <Quote size={34} className={i === 1 ? "text-brand-pink" : "text-brand-magenta"} />
              <blockquote className="mt-5 font-display text-xl font-medium leading-snug tracking-tight">{t.short}</blockquote>
              <figcaption className="mt-auto pt-8">
                <p className="font-semibold">{t.name}</p>
                <p className={`text-sm ${i === 1 ? "text-white/70" : "text-muted"}`}>{t.role}</p>
              </figcaption>
            </figure>
          ))}
        </div>
        <p className="mt-10 text-center">
          <a href={whatsappUrl()} target="_blank" rel="noopener noreferrer" className="link-arrow">
            <WhatsApp size={18} className="text-whatsapp" /> ¿Dudas? Escribinos por WhatsApp
          </a>
        </p>
      </section>

      <CtaBand />
    </>
  );
}
