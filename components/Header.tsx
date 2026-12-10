"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAV, whatsappUrl } from "@/lib/site";
import { Logo } from "./Logo";
import { Calendar, Close, Menu, WhatsApp } from "./Icons";

export function Header() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
  }, [open]);

  const isActive = (href: string) => pathname === href || pathname.startsWith(href);

  return (
    <header
      className={`sticky top-0 z-40 transition-colors ${
        scrolled || open ? "border-b border-line bg-paper/95 backdrop-blur" : "border-b border-transparent bg-paper"
      }`}
    >
      <div className="container-site flex h-16 items-center justify-between gap-6 sm:h-[72px]">
        <Logo />
        <nav aria-label="Principal" className="hidden items-center gap-1 lg:flex">
          {NAV.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              aria-current={isActive(l.href) ? "page" : undefined}
              className={`rounded-full px-3.5 py-2 text-[15px] transition-colors ${
                isActive(l.href) ? "bg-ink/[0.06] font-semibold text-ink" : "text-ink-2 hover:text-ink"
              }`}
            >
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <a href={whatsappUrl()} target="_blank" rel="noopener noreferrer" className="hidden rounded-full p-2.5 text-ink-2 hover:bg-ink/[0.06] hover:text-whatsapp sm:inline-flex" aria-label="Escribinos por WhatsApp">
            <WhatsApp size={20} />
          </a>
          <Link href="/agendar/" className="btn-primary hidden py-2.5 sm:inline-flex">
            <Calendar size={17} /> Agendar reunión
          </Link>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-controls="menu-movil"
            aria-label={open ? "Cerrar menú" : "Abrir menú"}
            className="rounded-full p-2.5 text-ink hover:bg-ink/[0.06] lg:hidden"
          >
            {open ? <Close size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>

      {open && (
        <div id="menu-movil" className="fixed inset-x-0 bottom-0 top-16 z-40 overflow-y-auto bg-paper px-5 pb-10 pt-4 sm:top-[72px] lg:hidden">
          <nav aria-label="Menú" className="flex flex-col">
            {NAV.map((l) => (
              <Link key={l.href} href={l.href} className="border-b border-line py-4 font-display text-2xl font-semibold tracking-tight text-ink">
                {l.label}
              </Link>
            ))}
          </nav>
          <div className="mt-8 flex flex-col gap-3">
            <Link href="/agendar/" className="btn-primary">
              <Calendar size={18} /> Agendar reunión
            </Link>
            <a href={whatsappUrl()} target="_blank" rel="noopener noreferrer" className="btn-ghost">
              <WhatsApp size={18} className="text-whatsapp" /> Escribinos por WhatsApp
            </a>
          </div>
        </div>
      )}
    </header>
  );
}
