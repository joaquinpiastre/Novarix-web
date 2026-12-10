import type { Metadata } from "next";
import Link from "next/link";
import { CtaBand, PageHeader, SectionTitle } from "@/components/Blocks";
import { ArrowRight, Pin } from "@/components/Icons";
import { PROJECTS } from "@/lib/projects";
import { ADDRESS } from "@/lib/site";

export const metadata: Metadata = {
  title: "Nosotros",
  description:
    "Novarix es una agencia de San Rafael, Mendoza, que hace sistemas a medida, apps, páginas web y marketing para empresas y PyMEs. Quiénes somos y cómo trabajamos.",
  alternates: { canonical: "/nosotros/" },
};

const WAYS = [
  {
    title: "Primero entendemos el negocio",
    text: "Antes de hablar de tecnología, vemos cómo trabajás hoy: qué se hace a mano, dónde se pierde tiempo y qué querés que pase. Recién ahí proponemos.",
  },
  {
    title: "Precio y plazo cerrados",
    text: "Te pasamos una propuesta por escrito con lo que incluye, cuánto cuesta y cuándo está. Si algo cambia en el camino, lo hablamos antes de hacerlo.",
  },
  {
    title: "Entregas cortas",
    text: "Cada dos o tres semanas ves algo funcionando y nos decís qué ajustar. Nada de desaparecer tres meses y volver con algo que no era.",
  },
  {
    title: "Seguimos después de entregar",
    text: "Capacitamos a tu equipo, quedamos en contacto directo por WhatsApp y damos soporte y mejoras mensuales. El sistema sigue creciendo con vos.",
  },
];

const VALUES = [
  { title: "Hablamos claro", text: "Sin palabras raras. Si algo no conviene hacerlo, te lo decimos." },
  { title: "Somos dueños del resultado", text: "No entregamos un sistema y nos vamos: nos importa que lo usen y que sirva." },
  { title: "Cerca", text: "Estamos en San Rafael. Nos podés venir a ver, y también trabajamos con todo el país." },
];

export default function NosotrosPage() {
  const systems = PROJECTS.filter((p) => p.categories.some((c) => c === "software" || c === "app")).length;
  return (
    <>
      <PageHeader
        eyebrow="Nosotros"
        title="Un equipo de San Rafael que hace tecnología para empresas reales"
        intro="Novarix nació para que las empresas y PyMEs de la región tengan sistemas, apps y marketing del nivel de una empresa grande, con alguien cerca que los entienda y les responda."
      />

      <section className="container-site grid gap-10 pb-20 lg:grid-cols-[1.1fr_0.9fr] lg:gap-16">
        <div className="space-y-5 text-lg leading-relaxed text-ink-2">
          <p>
            Empezamos haciendo páginas web y campañas para comercios de San Rafael. Muy rápido nos dimos cuenta de que el
            problema de fondo casi nunca era la página: era que los pedidos llegaban por cinco lados, el stock se llevaba en
            una planilla y nadie sabía bien cuánto se había vendido.
          </p>
          <p>
            Por eso hoy hacemos sobre todo <strong className="text-ink">sistemas a medida</strong>: el sistema de gestión de
            una cadena de pinturerías, la app de socios de un hospital, la plataforma de una distribuidora, el sistema de
            un club. Y los combinamos con la web y el marketing para que, además de ordenarse, el negocio venda más.
          </p>
          <p>
            Trabajamos con comercios, salud, educación, industria, gastronomía, clubes e instituciones. Cada proyecto lo
            llevamos de punta a punta: diseño, desarrollo, puesta en marcha, capacitación y soporte.
          </p>
        </div>
        <dl className="grid grid-cols-2 gap-px self-start overflow-hidden rounded-3xl border border-line bg-line">
          {[
            { v: "+35", l: "proyectos entregados" },
            { v: `${systems}`, l: "sistemas y apps a medida en uso" },
            { v: "+30", l: "empresas e instituciones que confían en nosotros" },
            { v: "6", l: "rubros: salud, comercio, industria, educación, clubes y gastronomía" },
          ].map((s) => (
            <div key={s.l} className="bg-card p-6">
              <dt className="font-display text-4xl font-semibold tracking-tight text-ink">{s.v}</dt>
              <dd className="mt-2 text-sm leading-snug text-muted">{s.l}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="bg-night py-20 text-white">
        <div className="container-site">
          <p className="eyebrow !text-white/60">Cómo trabajamos</p>
          <h2 className="mt-3 max-w-2xl font-display text-[32px] font-semibold leading-[1.05] tracking-[-0.03em] sm:text-[44px]">
            Lo que podés esperar de nosotros
          </h2>
          <div className="mt-12 grid gap-px overflow-hidden rounded-3xl border border-night-line bg-night-line sm:grid-cols-2">
            {WAYS.map((w, i) => (
              <div key={w.title} className="bg-night p-7 sm:p-9">
                <span className="font-display text-sm font-semibold text-white/40">0{i + 1}</span>
                <h3 className="mt-3 font-display text-2xl font-semibold tracking-tight">{w.title}</h3>
                <p className="mt-3 leading-relaxed text-white/70">{w.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="container-site py-20">
        <SectionTitle eyebrow="En qué creemos" title="Tres cosas que no negociamos" />
        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {VALUES.map((v) => (
            <div key={v.title} className="card p-7">
              <h3 className="font-display text-xl font-semibold tracking-tight text-ink">{v.title}</h3>
              <p className="mt-2 leading-relaxed text-ink-2">{v.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="container-site pb-6">
        <div className="grid items-center gap-8 rounded-3xl border border-line bg-card p-6 sm:p-10 lg:grid-cols-2">
          <div>
            <p className="eyebrow">Dónde estamos</p>
            <h2 className="h-display mt-3 text-[30px] leading-tight sm:text-[38px]">Vení a tomar un café a la oficina</h2>
            <p className="mt-4 flex items-start gap-2 text-lg text-ink-2">
              <Pin size={20} className="mt-1 shrink-0 text-brand" /> {ADDRESS.full}
            </p>
            <p className="mt-3 leading-relaxed text-ink-2">
              Trabajamos con empresas de San Rafael y de toda Mendoza, y a distancia con clientes de otras provincias, como
              Neuquén.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href="/agendar/" className="btn-primary">
                Agendar una reunión <ArrowRight size={18} />
              </Link>
              <a href={ADDRESS.mapsUrl} target="_blank" rel="noopener noreferrer" className="btn-ghost">
                Cómo llegar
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
