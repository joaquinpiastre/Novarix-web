import type { Metadata } from "next";
import { PageHeader } from "@/components/Blocks";
import { BookingRequest } from "@/components/BookingRequest";
import { Calendar, Pin, Video, WhatsApp } from "@/components/Icons";
import { ADDRESS } from "@/lib/site";

export const metadata: Metadata = {
  title: "Agendar una reunión",
  description:
    "Elegí día y horario para una reunión de 30 minutos con Novarix, por videollamada o en nuestra oficina de San Rafael. Sin costo.",
  alternates: { canonical: "/agendar/" },
};

const STEPS = [
  { icon: Calendar, title: "Elegís día y horario", text: "Solo ves los horarios libres." },
  { icon: WhatsApp, title: "Confirmás por WhatsApp", text: "Se abre con todos los datos listos." },
  { icon: Video, title: "Charlamos 30 minutos", text: "Por Google Meet o en la oficina." },
];

export default function AgendarPage() {
  return (
    <>
      <PageHeader eyebrow="Agendar una reunión" title="Elegí un horario y lo charlamos" intro="30 minutos, sin costo." />

      <section className="container-site grid gap-8 pb-20 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="self-start overflow-hidden rounded-[28px] bg-card shadow-card ring-1 ring-line">
          <BookingRequest />
        </div>

        <aside className="space-y-4">
          <div className="rounded-[28px] bg-night p-6 text-white">
            <h2 className="font-display text-lg font-semibold tracking-tight">Cómo funciona</h2>
            <ol className="mt-5 space-y-5">
              {STEPS.map(({ icon: Icon, title, text }, i) => (
                <li key={title} className="flex gap-3">
                  <span className="relative inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand">
                    <Icon size={18} />
                    <span className="absolute -right-1.5 -top-1.5 flex size-5 items-center justify-center rounded-full bg-brand-magenta text-[10px] font-bold">{i + 1}</span>
                  </span>
                  <div>
                    <p className="font-semibold">{title}</p>
                    <p className="mt-0.5 text-sm text-white/65">{text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
          <div className="card flex gap-3 p-6 text-sm text-ink-2">
            <Pin size={18} className="shrink-0 text-brand" /> {ADDRESS.full}
          </div>
        </aside>
      </section>
    </>
  );
}
