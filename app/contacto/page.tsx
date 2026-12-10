import type { Metadata } from "next";
import Link from "next/link";
import { Faq, PageHeader } from "@/components/Blocks";
import { HOME_FAQ } from "@/lib/content";
import { ContactForm } from "@/components/ContactForm";
import { ArrowRight, Calendar, Mail, Pin, SOCIAL_ICONS, WhatsApp } from "@/components/Icons";
import { ADDRESS, CONTACT_EMAIL, SOCIALS, WHATSAPP_DISPLAY, whatsappUrl } from "@/lib/site";

export const metadata: Metadata = {
  title: "Contacto",
  description:
    "Escribinos por WhatsApp, por mail o dejanos tu consulta. Novarix, Alsina 2095, San Rafael, Mendoza. Respondemos en menos de 24 horas hábiles.",
  alternates: { canonical: "/contacto/" },
};

export default function ContactoPage() {
  const channels = [
    { icon: WhatsApp, label: "WhatsApp", value: WHATSAPP_DISPLAY, href: whatsappUrl(), external: true },
    { icon: Mail, label: "Mail", value: CONTACT_EMAIL, href: `mailto:${CONTACT_EMAIL}`, external: false },
    { icon: Pin, label: "Oficina", value: ADDRESS.full, href: ADDRESS.mapsUrl, external: true },
  ];
  return (
    <>
      <PageHeader
        eyebrow="Contacto"
        title="Contanos qué necesitás"
        intro="Te respondemos en menos de 24 horas hábiles."
      />

      <section className="container-site grid gap-8 pb-16 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div>
          <ContactForm />
        </div>

        <aside className="space-y-5">
          <Link
            href="/agendar/"
            className="group block rounded-3xl bg-night p-6 text-white transition-colors hover:bg-night-2"
          >
            <Calendar size={26} className="text-white/80" />
            <p className="mt-4 font-display text-xl font-semibold tracking-tight">¿Preferís hablarlo?</p>
            <p className="mt-1.5 text-sm leading-relaxed text-white/70">
              Elegí un horario para una reunión de 30 minutos por videollamada o en la oficina.
            </p>
            <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold">
              Agendar una reunión <ArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" />
            </span>
          </Link>

          <ul className="card divide-y divide-line">
            {channels.map(({ icon: Icon, label, value, href, external }) => (
              <li key={label}>
                <a
                  href={href}
                  {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                  className="flex gap-3 p-5 transition-colors hover:bg-paper"
                >
                  <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand">
                    <Icon size={20} />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-xs font-semibold uppercase tracking-wider text-muted">{label}</span>
                    <span className="mt-0.5 block break-words font-medium text-ink">{value}</span>
                  </span>
                </a>
              </li>
            ))}
          </ul>

          {SOCIALS.length > 0 && (
            <div className="card p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted">Seguinos</p>
              <div className="mt-3 flex gap-2">
                {SOCIALS.map((s) => {
                  const Icon = SOCIAL_ICONS[s.name];
                  return (
                    <a
                      key={s.name}
                      href={s.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={s.name}
                      className="inline-flex size-11 items-center justify-center rounded-xl border border-line text-ink transition-colors hover:border-brand hover:text-brand"
                    >
                      <Icon size={20} />
                    </a>
                  );
                })}
              </div>
            </div>
          )}
        </aside>
      </section>

      <section className="container-site pb-16">
        <h2 className="h-display text-center text-[30px] sm:text-[40px]">Preguntas frecuentes</h2>
        <div className="mx-auto mt-8 max-w-3xl">
          <Faq items={HOME_FAQ} />
        </div>
      </section>

      <section className="container-site pb-20">
        <iframe
          title="Mapa de la oficina de Novarix en San Rafael"
          src={ADDRESS.embedUrl}
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
          className="h-[360px] w-full rounded-3xl border border-line"
        />
      </section>
    </>
  );
}
