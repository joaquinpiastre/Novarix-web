import type { Metadata } from "next";
import { Bullets, PageHeader } from "@/components/Blocks";
import { BookingRequest } from "@/components/BookingRequest";
import { Calendar, Clock, Mail, Pin, Video } from "@/components/Icons";
import { ADDRESS, BOOKING_EMBED_URL } from "@/lib/site";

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

const STEPS_REQUEST = [
  { icon: Calendar, title: "Elegís día y horario", text: "De lunes a viernes, por la mañana o por la tarde." },
  { icon: Mail, title: "Te llega la invitación", text: "De Google Calendar a tu mail, con el link de Google Meet." },
  { icon: Video, title: "Charlamos 30 minutos", text: "Por Google Meet, o en la oficina si preferís venir." },
];

export default function AgendarPage() {
  const steps = BOOKING_EMBED_URL ? STEPS_CALENDAR : STEPS_REQUEST;
  return (
    <>
      <PageHeader
        eyebrow="Agendar una reunión"
        title="Elegí un horario y lo charlamos"
        intro="Una reunión de 30 minutos, sin costo. Nos contás qué necesitás y salís con una idea clara de cómo lo resolveríamos, cuánto cuesta y cuánto tarda."
      />

      <section className="container-site grid gap-8 pb-20 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="self-start overflow-hidden rounded-3xl border border-line bg-card shadow-card">
          {BOOKING_EMBED_URL ? (
            <iframe
              src={BOOKING_EMBED_URL}
              title="Calendario para agendar una reunión con Novarix"
              className="block h-[780px] w-full border-0"
              loading="lazy"
            />
          ) : (
            <BookingRequest />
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
