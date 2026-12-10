import type { Metadata } from "next";
import Link from "next/link";
import { Bullets, PageHeader } from "@/components/Blocks";
import { Calendar, Clock, Mail, Pin, Video, WhatsApp } from "@/components/Icons";
import { ADDRESS, BOOKING_EMBED_URL, whatsappUrl } from "@/lib/site";

export const metadata: Metadata = {
  title: "Agendar una reunión",
  description:
    "Elegí día y horario para una reunión de 30 minutos con Novarix, por videollamada o en nuestra oficina de San Rafael. Sin costo.",
  alternates: { canonical: "/agendar/" },
};

const STEPS_CALENDAR = [
  { icon: Calendar, title: "Elegís día y horario", text: "Solo aparecen los horarios en que estamos libres." },
  { icon: Mail, title: "Te llega la confirmación", text: "Por mail, con el link de la videollamada y un recordatorio antes." },
  { icon: Video, title: "Charlamos 30 minutos", text: "Por Google Meet, o en la oficina si preferís venir." },
];

const STEPS_WHATSAPP = [
  { icon: WhatsApp, title: "Nos escribís", text: "Contanos qué día y en qué franja te queda cómodo." },
  { icon: Mail, title: "Te confirmamos", text: "Te pasamos el horario y el link de la videollamada." },
  { icon: Video, title: "Charlamos 30 minutos", text: "Por Google Meet, o en la oficina si preferís venir." },
];

export default function AgendarPage() {
  const steps = BOOKING_EMBED_URL ? STEPS_CALENDAR : STEPS_WHATSAPP;
  return (
    <>
      <PageHeader
        eyebrow="Agendar una reunión"
        title="Elegí un horario y lo charlamos"
        intro="Una reunión de 30 minutos, sin costo. Nos contás qué necesitás y salís con una idea clara de cómo lo resolveríamos, cuánto cuesta y cuánto tarda."
      />

      <section className="container-site grid gap-8 pb-20 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="self-start overflow-hidden rounded-3xl border border-line bg-card">
          {BOOKING_EMBED_URL ? (
            <iframe
              src={BOOKING_EMBED_URL}
              title="Calendario para agendar una reunión con Novarix"
              className="block h-[780px] w-full border-0"
              loading="lazy"
            />
          ) : (
            <div className="flex min-h-[420px] flex-col items-center justify-center px-6 py-14 text-center">
              <span className="inline-flex size-14 items-center justify-center rounded-2xl bg-brand-soft text-brand">
                <Calendar size={28} />
              </span>
              <h2 className="h-display mt-5 text-3xl">Pedinos un horario por WhatsApp</h2>
              <p className="mt-3 max-w-md leading-relaxed text-ink-2">
                Decinos qué día y en qué franja te queda cómodo y te confirmamos la reunión con el link de la videollamada.
              </p>
              <div className="mt-7 flex flex-col gap-3 sm:flex-row">
                <a
                  href={whatsappUrl("Hola Novarix, quiero agendar una reunión. Me queda bien el día:")}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn bg-whatsapp text-white hover:brightness-95"
                >
                  <WhatsApp size={18} /> Pedir horario por WhatsApp
                </a>
                <Link href="/contacto/" className="btn-ghost">
                  Prefiero dejar un mensaje
                </Link>
              </div>
            </div>
          )}
        </div>

        <aside className="space-y-5">
          <div className="card p-6">
            <h2 className="font-display text-lg font-semibold tracking-tight text-ink">Cómo funciona</h2>
            <ol className="mt-5 space-y-5">
              {steps.map(({ icon: Icon, title, text }) => (
                <li key={title} className="flex gap-3">
                  <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand">
                    <Icon size={18} />
                  </span>
                  <div>
                    <p className="font-semibold text-ink">{title}</p>
                    <p className="mt-0.5 text-sm leading-snug text-muted">{text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
          <div className="card p-6">
            <h2 className="font-display text-lg font-semibold tracking-tight text-ink">Para aprovecharla</h2>
            <Bullets
              className="mt-4"
              items={[
                "Pensá qué tarea te gustaría dejar de hacer a mano.",
                "Si tenés planillas o sistemas que usás hoy, tenelos a mano.",
                "Si ya tenés un presupuesto en mente, decinoslo: armamos la propuesta en base a eso.",
              ]}
            />
          </div>
          <div className="card space-y-3 p-6 text-sm text-ink-2">
            <p className="flex gap-2">
              <Clock size={18} className="shrink-0 text-brand" /> Lunes a viernes, horario de oficina (Argentina).
            </p>
            <p className="flex gap-2">
              <Pin size={18} className="shrink-0 text-brand" /> {ADDRESS.full}
            </p>
          </div>
        </aside>
      </section>
    </>
  );
}
