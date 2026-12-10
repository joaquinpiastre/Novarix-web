import Link from "next/link";
import { ADDRESS, CONTACT_EMAIL, SOCIALS, WHATSAPP_DISPLAY, whatsappUrl } from "@/lib/site";
import { SERVICES } from "@/lib/services";
import { Logo } from "./Logo";
import { Mail, Pin, SOCIAL_ICONS, WhatsApp } from "./Icons";

export function Footer() {
  return (
    <footer className="bg-night text-white/70">
      <div className="container-site grid gap-12 py-16 md:grid-cols-[1.3fr_1fr_1fr_1.2fr]">
        <div>
          <Logo tone="light" />
          <p className="mt-4 max-w-xs text-[15px] leading-relaxed">
            Sistemas, apps, webs y marketing para negocios de Mendoza y de todo el país. Hechos en San Rafael.
          </p>
          {SOCIALS.length > 0 && (
            <ul className="mt-6 flex gap-2">
              {SOCIALS.map((s) => {
                const Icon = SOCIAL_ICONS[s.name];
                return (
                  <li key={s.name}>
                    <a
                      href={s.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Novarix en ${s.name}`}
                      className="inline-flex rounded-full border border-night-line p-2.5 text-white/80 transition-colors hover:border-white/40 hover:text-white"
                    >
                      <Icon size={18} />
                    </a>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div>
          <p className="text-sm font-semibold text-white">Servicios</p>
          <ul className="mt-4 space-y-2.5 text-[15px]">
            <li>
              <Link href="/servicios/#novarix-erp" className="font-semibold text-brand-pink hover:text-white">
                Novarix ERP con IA
              </Link>
            </li>
            {SERVICES.map((s) => (
              <li key={s.id}>
                <Link href={`/servicios/#${s.id}`} className="hover:text-white">
                  {s.title}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <p className="text-sm font-semibold text-white">Novarix</p>
          <ul className="mt-4 space-y-2.5 text-[15px]">
            <li><Link href="/trabajo/" className="hover:text-white">Trabajos</Link></li>
            <li><Link href="/productos/" className="hover:text-white">Productos</Link></li>
            <li><Link href="/nosotros/" className="hover:text-white">Nosotros</Link></li>
            <li><Link href="/agendar/" className="hover:text-white">Agendar reunión</Link></li>
            <li><Link href="/contacto/" className="hover:text-white">Contacto</Link></li>
            <li><a href="https://clientes.novarix.agency" className="hover:text-white">Portal de clientes</a></li>
          </ul>
        </div>

        <div>
          <p className="text-sm font-semibold text-white">Contacto</p>
          <ul className="mt-4 space-y-3 text-[15px]">
            <li>
              <a href={whatsappUrl()} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2.5 hover:text-white">
                <WhatsApp size={18} className="shrink-0 text-whatsapp" /> {WHATSAPP_DISPLAY}
              </a>
            </li>
            <li>
              <a href={`mailto:${CONTACT_EMAIL}`} className="flex items-center gap-2.5 hover:text-white">
                <Mail size={18} className="shrink-0" /> {CONTACT_EMAIL}
              </a>
            </li>
            <li>
              <a href={ADDRESS.mapsUrl} target="_blank" rel="noopener noreferrer" className="flex items-start gap-2.5 hover:text-white">
                <Pin size={18} className="mt-0.5 shrink-0" /> {ADDRESS.street}, {ADDRESS.city}, {ADDRESS.region}
              </a>
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t border-night-line">
        <div className="container-site flex flex-col gap-2 py-6 text-sm text-white/50 sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} Novarix. Todos los derechos reservados.</p>
          <p>San Rafael, Mendoza, Argentina</p>
        </div>
      </div>
    </footer>
  );
}
