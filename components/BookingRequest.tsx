"use client";

import { useEffect, useMemo, useState } from "react";
import { CONTACT_EMAIL, CONTACT_ENDPOINT } from "@/lib/site";
import { Calendar, Check, Clock, Pin, Video } from "./Icons";

// Calendario para pedir una reunion. Se usa mientras no este cargada la agenda
// de citas de Google (BOOKING_EMBED_URL). El pedido llega al panel (Consultas
// web) y desde ahi se manda la invitacion de Google Calendar con el Meet.

const TIMES = ["09:30", "10:30", "11:30", "12:30", "16:00", "17:00", "18:00"];
const DAY_NAMES = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const DAY_LONG = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

const field =
  "mt-1.5 w-full rounded-xl border border-line bg-white px-4 py-3 text-base font-normal text-ink outline-none transition placeholder:text-muted/70 focus:border-brand focus:ring-4 focus:ring-brand/10";

// Feriados fijos (mes-dia) en los que no hay reuniones.
const CLOSED = new Set(["1-1", "5-1", "5-25", "6-20", "7-9", "12-8", "12-24", "12-25", "12-31"]);

function nextWorkdays(count: number): Date[] {
  const out: Date[] = [];
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  while (out.length < count) {
    d.setDate(d.getDate() + 1);
    const wd = d.getDay();
    if (wd !== 0 && wd !== 6 && !CLOSED.has(`${d.getMonth() + 1}-${d.getDate()}`)) out.push(new Date(d));
  }
  return out;
}

function longDate(d: Date): string {
  return `${DAY_LONG[d.getDay()]} ${d.getDate()} de ${MONTHS[d.getMonth()]}`;
}

export function BookingRequest() {
  const [days, setDays] = useState<Date[]>([]);
  const [day, setDay] = useState<number | null>(null);
  const [time, setTime] = useState<string | null>(null);
  const [mode, setMode] = useState<"meet" | "oficina">("meet");
  const [v, setV] = useState({ name: "", email: "", phone: "", topic: "", website: "" });
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">("idle");
  const [error, setError] = useState("");

  // Las fechas se calculan en el navegador (la pagina es estatica).
  useEffect(() => setDays(nextWorkdays(15)), []);

  const chosen = day !== null ? days[day] : null;
  const summary = useMemo(
    () => (chosen && time ? `${longDate(chosen)} a las ${time} · ${mode === "meet" ? "Google Meet" : "en la oficina"}` : ""),
    [chosen, time, mode]
  );

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!chosen || !time) return setError("Elegí un día y un horario.");
    if (v.name.trim().length < 2) return setError("Escribí tu nombre.");
    if (!/^\S+@\S+\.\S+$/.test(v.email.trim())) return setError("Revisá tu correo: ahí te llega la invitación.");
    setError("");
    setState("sending");
    try {
      const res = await fetch(CONTACT_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: v.name,
          email: v.email,
          phone: v.phone,
          company: "",
          service: "Reunión agendada",
          budget: "",
          message: `Pidió una reunión para el ${summary} (hora Argentina).${v.topic.trim() ? `\n\nTema: ${v.topic.trim()}` : ""}`,
          page: "/agendar/",
          website: v.website,
        }),
      });
      if (!res.ok) throw new Error(String(res.status));
      setState("done");
    } catch {
      setState("error");
    }
  }

  if (state === "done") {
    return (
      <div className="flex min-h-[420px] flex-col items-center justify-center px-6 py-14 text-center">
        <span className="flex size-14 items-center justify-center rounded-full bg-[#E7F5EC] text-ok">
          <Check size={28} />
        </span>
        <h2 className="h-display mt-5 text-3xl">¡Reunión pedida!</h2>
        <p className="mt-3 max-w-md text-lg leading-relaxed text-ink-2">
          Te reservamos el <b className="text-ink">{summary}</b>.
        </p>
        <p className="mt-2 max-w-md leading-relaxed text-muted">
          Te llega la invitación de Google Calendar a <b className="text-ink-2">{v.email}</b>
          {mode === "meet" ? " con el link de Google Meet." : " con la dirección de la oficina."}
        </p>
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
          ? Array.from({ length: 15 }).map((_, i) => <span key={i} className="h-[62px] animate-pulse rounded-xl bg-[#F2ECFB]" />)
          : days.map((d, i) => (
              <button
                key={d.toISOString()}
                type="button"
                onClick={() => setDay(i)}
                aria-pressed={day === i}
                className={`flex flex-col items-center rounded-xl py-2.5 text-sm transition-colors ${
                  day === i ? "bg-brand text-white" : "bg-white text-ink ring-1 ring-line hover:ring-brand/50"
                }`}
              >
                <span className={`text-xs ${day === i ? "text-white/75" : "text-muted"}`}>{DAY_NAMES[d.getDay()]}</span>
                <span className="font-display text-lg font-semibold leading-tight">{d.getDate()}</span>
                <span className={`text-[11px] ${day === i ? "text-white/75" : "text-muted"}`}>{MONTHS[d.getMonth()].slice(0, 3)}</span>
              </button>
            ))}
      </div>

      <div className="mt-8 flex items-center gap-2">
        <Clock size={20} className="text-brand" />
        <h2 className="font-display text-xl font-semibold tracking-tight text-ink">2. Elegí el horario</h2>
        <span className="text-sm text-muted">(hora Argentina)</span>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {TIMES.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTime(t)}
            aria-pressed={time === t}
            disabled={day === null}
            className={`rounded-full px-4 py-2 text-sm font-semibold transition-colors disabled:opacity-40 ${
              time === t ? "bg-brand text-white" : "bg-white text-ink ring-1 ring-line hover:ring-brand/50"
            }`}
          >
            {t}
          </button>
        ))}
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
          Correo * <span className="font-normal text-muted">(ahí te llega la invitación)</span>
          <input className={field} type="email" value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} autoComplete="email" />
        </label>
        <label className="block text-sm font-semibold text-ink">
          Teléfono
          <input className={field} type="tel" value={v.phone} onChange={(e) => setV({ ...v, phone: e.target.value })} autoComplete="tel" />
        </label>
        <label className="block text-sm font-semibold text-ink">
          ¿De qué querés hablar?
          <input className={field} value={v.topic} onChange={(e) => setV({ ...v, topic: e.target.value })} placeholder="Ej.: un sistema para el reparto" />
        </label>
        <input type="text" tabIndex={-1} autoComplete="off" value={v.website} onChange={(e) => setV({ ...v, website: e.target.value })} className="hidden" aria-hidden />
      </div>

      {error && <p className="mt-4 text-sm font-medium text-[#B42318]">{error}</p>}
      {state === "error" && (
        <p className="mt-4 rounded-xl border border-[#F5C2C0] bg-[#FDF2F2] p-4 text-[15px] text-ink">
          No pudimos registrar el pedido. Probá de nuevo en un momento o escribinos a{" "}
          <a className="font-semibold text-brand underline" href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("Quiero agendar una reunión")}&body=${encodeURIComponent(summary)}`}>
            {CONTACT_EMAIL}
          </a>
          .
        </p>
      )}

      <div className="mt-6 flex flex-col items-start gap-3 border-t border-line pt-6 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-ink-2">{summary ? <b>{summary}</b> : "Elegí día y horario para continuar."}</p>
        <button type="submit" disabled={state === "sending" || !summary} className="btn-brand disabled:opacity-50">
          {state === "sending" ? "Agendando…" : "Agendar reunión"}
        </button>
      </div>
    </form>
  );
}
