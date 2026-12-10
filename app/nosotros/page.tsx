import type { Metadata } from "next";
import Link from "next/link";
import { CtaBand, PageHeader } from "@/components/Blocks";
import { ArrowRight, Calendar, FileText, Handshake, Pin, Rocket, Wrench } from "@/components/Icons";
import { ADDRESS } from "@/lib/site";

export const metadata: Metadata = {
  title: "Nosotros",
  description:
    "Novarix es una agencia de San Rafael, Mendoza, que hace sistemas a medida, apps, páginas web y marketing para empresas y PyMEs. Quiénes somos y cómo trabajamos.",
  alternates: { canonical: "/nosotros/" },
};

const STATS = [
  { v: "+35", l: "proyectos entregados" },
  { v: "+30", l: "clientes" },
  { v: "6", l: "rubros" },
  { v: "100%", l: "hecho en San Rafael" },
];

const WAYS = [
  { icon: Handshake, title: "Entendemos tu negocio", text: "Antes de proponer, vemos cómo trabajás hoy." },
  { icon: FileText, title: "Precio y plazo cerrados", text: "Todo por escrito, sin sorpresas." },
  { icon: Wrench, title: "Entregas cortas", text: "Ves algo funcionando cada pocas semanas." },
  { icon: Rocket, title: "Seguimos con vos", text: "Capacitación, soporte y mejoras." },
];

const SECTORS = ["Salud", "Comercio", "Distribución", "Industria", "Educación", "Clubes", "Gastronomía", "Turismo"];

export default function NosotrosPage() {
  return (
    <>
      <PageHeader eyebrow="Nosotros" title="Tecnología para empresas reales, hecha en San Rafael" intro="Sistemas, apps y marketing de nivel, con alguien cerca que te entiende y te responde." />

      <section className="container-site grid items-center gap-10 pb-20 lg:grid-cols-2 lg:gap-16">
        <div>
          <p className="font-display text-[28px] font-medium leading-snug tracking-tight text-ink sm:text-[34px]">
            Empezamos haciendo webs. Hoy hacemos los <span className="text-brand">sistemas que hacen andar</span> a comercios, hospitales,
            distribuidoras y clubes.
          </p>
          <ul className="mt-8 flex flex-wrap gap-2">
            {SECTORS.map((s) => (
              <li key={s} className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-ink-2 ring-1 ring-line">
                {s}
              </li>
            ))}
          </ul>
        </div>
        <dl className="grid grid-cols-2 gap-4">
          {STATS.map((s, i) => (
            <div
              key={s.l}
              className={`reveal rounded-[28px] p-7 ${
                ["bg-brand text-white", "bg-white ring-1 ring-line", "bg-brand-lilac text-brand-ink", "bg-brand-magenta text-white"][i]
              }`}
            >
              <dt className="font-display text-5xl font-semibold tracking-tight">{s.v}</dt>
              <dd className="mt-2 text-sm font-medium opacity-80">{s.l}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="bg-night py-20 text-white sm:py-24">
        <div className="container-site">
          <p className="text-center text-xs font-semibold uppercase tracking-[0.14em] text-brand-pink">Cómo trabajamos</p>
          <h2 className="mt-3 text-center font-display text-[34px] font-semibold leading-[1.05] tracking-[-0.03em] sm:text-[48px]">Lo que podés esperar</h2>
          <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {WAYS.map(({ icon: Icon, title, text }) => (
              <div key={title} className="reveal rounded-[28px] bg-night-2 p-7 ring-1 ring-night-line">
                <span className="flex size-12 items-center justify-center rounded-2xl bg-brand">
                  <Icon size={24} />
                </span>
                <h3 className="mt-6 font-display text-xl font-semibold tracking-tight">{title}</h3>
                <p className="mt-2 text-white/65">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="container-site py-20">
        <div className="grid items-center gap-8 overflow-hidden rounded-[28px] bg-white p-6 ring-1 ring-line sm:p-10 lg:grid-cols-2">
          <div>
            <span className="flex size-12 items-center justify-center rounded-2xl bg-brand-soft text-brand">
              <Pin size={24} />
            </span>
            <h2 className="h-display mt-5 text-[30px] leading-tight sm:text-[38px]">Vení a conocernos</h2>
            <p className="mt-3 text-lg text-ink-2">{ADDRESS.full}</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/agendar/" className="btn-brand">
                <Calendar size={18} /> Agendar una reunión
              </Link>
              <a href={ADDRESS.mapsUrl} target="_blank" rel="noopener noreferrer" className="btn-ghost">
                Cómo llegar <ArrowRight size={16} />
              </a>
            </div>
          </div>
          <iframe
            title="Mapa de la oficina de Novarix"
            src={ADDRESS.embedUrl}
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
            className="h-[300px] w-full rounded-2xl border border-line"
          />
        </div>
      </section>

      <CtaBand />
    </>
  );
}
