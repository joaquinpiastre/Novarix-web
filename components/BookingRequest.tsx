"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { MEETINGS_ENDPOINT, whatsappUrl } from "@/lib/site";
import { Calendar, Check, Clock, Pin, Video, WhatsApp } from "./Icons";

// Calendario para agendar una reunion. La reunion queda guardada en el Panel
// Novarix (seccion "Reuniones") y despues se abre WhatsApp con todos los datos
// para confirmarla. Los horarios ya tomados no se ofrecen.
// Horarios y feriados: misma lista que panel/lib/meetings/slots.ts.

const TIMES = ["09:30", "10:30", "11:30", "12:30", "16:00", "17:00", "18:00"];
const CLOSED = new Set(["01-01", "05-01", "05-25", "06-20", "07-09", "12-08", "12-24", "12-25", "12-31"]);
const DAY_NAMES = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const DAY_LONG = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

const field =
  "mt-1.5 w-full rounded-xl border border-line bg-white px-4 py-3 text-base font-normal text-ink outline-none transition placeholder:text-muted/70 focus:border-brand focus:ring-4 focus:ring-brand/10";

const pad = (n: number) => String(n).padStart(2, "0");

/** Fecha y hora actuales en Argentina (UTC-3), sin depender de la zona del navegador. */
function nowInArgentina(): Date {
  return new Date(Date.now() - 3 * 60 * 60 * 1000);
}

type Day = { key: string; weekday: number; day: number; month: number };

function nextWorkdays(count: number): Day[] {
  const out: Day[] = [];
  const d = nowInArgentina();
  d.setUTCHours(12, 0, 0, 0);
  while (out.length < count) {
    d.setUTCDate(d.getUTCDate() + 1);
    const wd = d.getUTCDay();
    const mmdd = `${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
    if (wd !== 0 && wd !== 6 && !CLOSED.has(mmdd)) {
      out.push({ key: `${d.getUTCFullYear()}-${mmdd}`, weekday: wd, day: d.getUTCDate(), month: d.getUTCMonth() });
    }
  }
  return out;
}

export function BookingRequest() {
  const [days, setDays] = useState<Day[]>([]);
  const [taken, setTaken] = useState<Set<string>>(new Set());
  const [day, setDay] = useState<Day | null>(null);
  const [time, setTime] = useState<string | null>(null);
  const [mode, setMode] = useState<"meet" | "oficina">("meet");
  const [v, setV] = useState({ name: "", phone: "", email: "", company: "", topic: "", website: "" });
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const [error, setError] = useState("");

  const loadTaken = useCallback(async () => {
    try {
      const res = await fetch(MEETINGS_ENDPOINT, { cache: "no-store" });
      if (res.ok) setTaken(new Set(((await res.json()) as { taken: string[] }).taken));
    } catch {
      // Sin conexion con el panel: se muestran todos los horarios.
    }
  }, []);

  // Las fechas se calculan en el navegador (la pagina es estatica).
  useEffect(() => {
    setDays(nextWorkdays(15));
    loadTaken();
  }, [loadTaken]);

  const summary = useMemo(
    () =>
      day && time
        ? `${DAY_LONG[day.weekday]} ${day.day} de ${MONTHS[day.month]} a las ${time} · ${mode === "meet" ? "Google Meet" : "en la oficina"}`
        : "",
    [day, time, mode]
  );

  const whatsappText = useMemo(
    () =>
      [
        "¡Hola Novarix! Agendé una reunión desde la web:",
        "",
        `📅 ${summary} (hora Argentina)`,
        `👤 ${v.name.trim()}${v.company.trim() ? ` · ${v.company.trim()}` : ""}`,
        `📞 ${v.phone.trim()}`,
        v.email.trim() ? `✉️ ${v.email.trim()}` : "",
        v.topic.trim() ? `📝 ${v.topic.trim()}` : "",
      ]
        .filter((l, i) => l || i === 1)
        .join("\n"),
    [summary, v]
  );

  function isPast(d: Day, t: string): boolean {
    // Al menos 2 horas de anticipacion.
    const slot = Date.parse(`${d.key}T${t}:00-03:00`);
    return slot < Date.now() + 2 * 60 * 60 * 1000;
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!day || !time) return setError("Elegí un día y un horario.");
    if (v.name.trim().length < 2) return setError("Escribí tu nombre.");
    if (v.phone.replace(/\D/g, "").length < 8) return setError("Escribí tu WhatsApp con código de área.");
    if (v.email.trim() && !/^\S+@\S+\.\S+$/.test(v.email.trim())) return setError("Revisá tu correo.");
    setError("");
    setState("sending");
    try {
      const res = await fetch(MEETINGS_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date: day.key, time, mode, ...v }),
      });
      if (res.status === 409 || res.status === 400) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(data.error ?? "Ese horario no está disponible. Elegí otro.");
        setTime(null);
        setState("idle");
        loadTaken();
        return;
      }
    } catch {
      // Si el panel no responde, igual se manda todo por WhatsApp.
    }
    setState("done");
    window.location.assign(whatsappUrl(whatsappText));
  }

  if (state === "done") {
    return (
      <div className="flex min-h-[420px] flex-col items-center justify-center px-6 py-14 text-center">
        <span className="flex size-14 items-center justify-center rounded-full bg-[#E7F5EC] text-ok">
          <Check size={28} />
        </span>
        <h2 className="h-display mt-5 text-3xl">¡Reunión agendada!</h2>
        <p className="mt-3 max-w-md text-lg leading-relaxed text-ink-2">
          <b className="text-ink">{summary}</b>
        </p>
        <p className="mt-2 max-w-md text-muted">Mandanos el mensaje por WhatsApp para confirmarla.</p>
        <a href={whatsappUrl(whatsappText)} className="btn mt-7 bg-whatsapp text-white hover:brightness-95">
          <WhatsApp size={18} /> Abrir WhatsApp
        </a>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="p-6 sm:p-8">
      <div className="flex items-center gap-2">
        <Calendar size={20} className="text-brand" />
        <h2 className="font-display text-xl font-semibold tracking-tight text-ink">1. Elegí el día</h2>
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-5">
        {days.length === 0
          ? Array.from({ length: 15 }).map((_, i) => <span key={i} className="h-[74px] animate-pulse rounded-xl bg-[#F2ECFB]" />)
          : days.map((d) => {
              const full = TIMES.every((t) => taken.has(`${d.key}T${t}`) || isPast(d, t));
              const sel = day?.key === d.key;
              return (
                <button
                  key={d.key}
                  type="button"
                  disabled={full}
                  onClick={() => {
                    setDay(d);
                    if (time && (taken.has(`${d.key}T${time}`) || isPast(d, time))) setTime(null);
                  }}
                  aria-pressed={sel}
                  className={`flex flex-col items-center rounded-xl py-2.5 text-sm transition-colors disabled:opacity-35 ${
                    sel ? "bg-brand text-white" : "bg-white text-ink ring-1 ring-line hover:ring-brand/50"
                  }`}
                >
                  <span className={`text-xs ${sel ? "text-white/75" : "text-muted"}`}>{DAY_NAMES[d.weekday]}</span>
                  <span className="font-display text-lg font-semibold leading-tight">{d.day}</span>
                  <span className={`text-[11px] ${sel ? "text-white/75" : "text-muted"}`}>{full ? "completo" : MONTHS[d.month].slice(0, 3)}</span>
                </button>
              );
            })}
      </div>

      <div className="mt-8 flex flex-wrap items-center gap-2">
        <Clock size={20} className="text-brand" />
        <h2 className="font-display text-xl font-semibold tracking-tight text-ink">2. Elegí el horario</h2>
        <span className="text-sm text-muted">(hora Argentina)</span>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {TIMES.map((t) => {
          const unavailable = !day || taken.has(`${day.key}T${t}`) || isPast(day, t);
          return (
            <button
              key={t}
              type="button"
              onClick={() => setTime(t)}
              aria-pressed={time === t}
              disabled={unavailable}
              className={`rounded-full px-4 py-2 text-sm font-semibold transition-colors disabled:opacity-35 ${
                time === t ? "bg-brand text-white" : "bg-white text-ink ring-1 ring-line hover:ring-brand/50"
              } ${day && taken.has(`${day.key}T${t}`) ? "line-through" : ""}`}
            >
              {t}
            </button>
          );
        })}
      </div>

      <div className="mt-6 grid grid-cols-2 gap-2 sm:max-w-md">
        {(
          [
            ["meet", "Google Meet", Video],
            ["oficina", "En la oficina", Pin],
          ] as const
        ).map(([k, label, Icon]) => (
          <button
            key={k}
            type="button"
            onClick={() => setMode(k)}
            aria-pressed={mode === k}
            className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold transition-colors ${
              mode === k ? "bg-brand-ink text-white" : "bg-white text-ink ring-1 ring-line hover:ring-brand/50"
            }`}
          >
            <Icon size={18} /> {label}
          </button>
        ))}
      </div>

      <h2 className="mt-8 font-display text-xl font-semibold tracking-tight text-ink">3. Tus datos</h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-semibold text-ink">
          Nombre y apellido *
          <input className={field} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} autoComplete="name" />
        </label>
        <label className="block text-sm font-semibold text-ink">
          WhatsApp *
          <input className={field} type="tel" value={v.phone} onChange={(e) => setV({ ...v, phone: e.target.value })} autoComplete="tel" placeholder="260 4123456" />
        </label>
        <label className="block text-sm font-semibold text-ink">
          Empresa o negocio
          <input className={field} value={v.company} onChange={(e) => setV({ ...v, company: e.target.value })} autoComplete="organization" />
        </label>
        <label className="block text-sm font-semibold text-ink">
          Correo
          <input className={field} type="email" value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} autoComplete="email" />
        </label>
        <label className="block text-sm font-semibold text-ink sm:col-span-2">
          ¿De qué querés hablar?
          <input className={field} value={v.topic} onChange={(e) => setV({ ...v, topic: e.target.value })} placeholder="Ej.: un sistema para el reparto" />
        </label>
        <input type="text" tabIndex={-1} autoComplete="off" value={v.website} onChange={(e) => setV({ ...v, website: e.target.value })} className="hidden" aria-hidden />
      </div>

      {error && <p className="mt-4 text-sm font-medium text-[#B42318]">{error}</p>}

      <div className="mt-6 flex flex-col items-start gap-3 border-t border-line pt-6 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-ink-2">{summary ? <b>{summary}</b> : "Elegí día y horario para continuar."}</p>
        <button type="submit" disabled={state === "sending" || !summary} className="btn bg-whatsapp text-white hover:brightness-95 disabled:opacity-50">
          <WhatsApp size={18} /> {state === "sending" ? "Agendando…" : "Confirmar por WhatsApp"}
        </button>
      </div>
    </form>
  );
}
