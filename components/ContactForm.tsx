"use client";

import { useState } from "react";
import { CONTACT_ENDPOINT, whatsappUrl } from "@/lib/site";
import { SERVICES } from "@/lib/services";
import { Check, WhatsApp } from "./Icons";

type Values = { name: string; email: string; phone: string; company: string; service: string; budget: string; message: string; website: string };
const EMPTY: Values = { name: "", email: "", phone: "", company: "", service: "", budget: "", message: "", website: "" };

const BUDGETS = ["Todavía no lo sé", "Quiero arrancar con algo chico", "Tengo un presupuesto definido", "Es un proyecto grande"];

function validate(v: Values): Partial<Record<keyof Values, string>> {
  const e: Partial<Record<keyof Values, string>> = {};
  if (v.name.trim().length < 2) e.name = "Decinos tu nombre.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email.trim())) e.email = "Revisá el correo.";
  if (v.message.trim().length < 5) e.message = "Contanos en pocas líneas qué necesitás.";
  return e;
}

const field =
  "mt-1.5 w-full rounded-xl border border-line bg-white px-4 py-3 text-base text-ink outline-none transition placeholder:text-muted/70 focus:border-brand focus:ring-4 focus:ring-brand/10 font-normal";

export function ContactForm() {
  const [v, setV] = useState<Values>(EMPTY);
  const [errors, setErrors] = useState<Partial<Record<keyof Values, string>>>({});
  const [state, setState] = useState<"idle" | "sending" | "sent" | "failed">("idle");
  const [failMsg, setFailMsg] = useState("");

  const set = (k: keyof Values) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    setV((prev) => ({ ...prev, [k]: e.target.value }));
    if (errors[k]) setErrors((prev) => ({ ...prev, [k]: undefined }));
  };

  async function submit(ev: React.FormEvent) {
    ev.preventDefault();
    const e = validate(v);
    setErrors(e);
    if (Object.keys(e).length) return;
    setState("sending");
    try {
      const res = await fetch(CONTACT_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...v, page: typeof window !== "undefined" ? window.location.pathname : "" }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error ?? "No se pudo enviar.");
      setState("sent");
      setV(EMPTY);
    } catch (err) {
      setFailMsg(err instanceof Error ? err.message : "No se pudo enviar.");
      setState("failed");
    }
  }

  if (state === "sent") {
    return (
      <div className="flex flex-col items-start rounded-3xl border border-line bg-card p-8">
        <span className="flex size-12 items-center justify-center rounded-full bg-[#E7F5EC] text-ok">
          <Check size={24} />
        </span>
        <h3 className="mt-5 font-display text-2xl font-semibold tracking-tight">¡Recibimos tu mensaje!</h3>
        <p className="mt-2 text-[16px] leading-relaxed text-ink-2">Te respondemos en menos de 24 horas hábiles. Si es urgente, escribinos por WhatsApp.</p>
        <button type="button" onClick={() => setState("idle")} className="btn-ghost mt-6">
          Enviar otro mensaje
        </button>
      </div>
    );
  }

  const fallbackText = `Hola Novarix, soy ${v.name || "..."}. ${v.message}`.trim();

  return (
    <form onSubmit={submit} noValidate className="rounded-3xl border border-line bg-card p-6 sm:p-8">
      <div className="grid gap-5 sm:grid-cols-2">
        <label className="block text-sm font-semibold text-ink">
          Nombre y apellido *
          <input className={field} value={v.name} onChange={set("name")} autoComplete="name" aria-invalid={!!errors.name} />
          {errors.name && <span className="mt-1 block text-sm font-normal text-[#B42318]">{errors.name}</span>}
        </label>
        <label className="block text-sm font-semibold text-ink">
          Correo *
          <input className={field} type="email" value={v.email} onChange={set("email")} autoComplete="email" aria-invalid={!!errors.email} />
          {errors.email && <span className="mt-1 block text-sm font-normal text-[#B42318]">{errors.email}</span>}
        </label>
        <label className="block text-sm font-semibold text-ink">
          WhatsApp
          <input className={field} type="tel" value={v.phone} onChange={set("phone")} autoComplete="tel" placeholder="Para responderte más rápido" />
        </label>
        <label className="block text-sm font-semibold text-ink">
          Empresa o negocio
          <input className={field} value={v.company} onChange={set("company")} autoComplete="organization" />
        </label>
        <label className="block text-sm font-semibold text-ink">
          ¿Qué te interesa?
          <select className={field} value={v.service} onChange={set("service")}>
            <option value="">Elegí una opción</option>
            {SERVICES.map((s) => (
              <option key={s.id} value={s.title}>
                {s.title}
              </option>
            ))}
            <option value="Otro">Otra cosa</option>
          </select>
        </label>
        <label className="block text-sm font-semibold text-ink">
          ¿Cómo venís con el presupuesto?
          <select className={field} value={v.budget} onChange={set("budget")}>
            <option value="">Elegí una opción</option>
            {BUDGETS.map((b) => (
              <option key={b}>{b}</option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-semibold text-ink sm:col-span-2">
          ¿Qué necesitás? *
          <textarea
            className={`${field} min-h-[140px] resize-y`}
            value={v.message}
            onChange={set("message")}
            placeholder="Ej.: tengo una distribuidora con 4 repartidores y quiero saber qué entregó cada uno y cuánto cobró."
            aria-invalid={!!errors.message}
          />
          {errors.message && <span className="mt-1 block text-sm font-normal text-[#B42318]">{errors.message}</span>}
        </label>
        {/* Trampa para bots: oculto para las personas. */}
        <input type="text" name="website" tabIndex={-1} autoComplete="off" value={v.website} onChange={set("website")} className="hidden" aria-hidden />
      </div>

      {state === "failed" && (
        <div className="mt-5 rounded-xl border border-[#F5C2C0] bg-[#FDF2F2] p-4 text-[15px] text-ink">
          <p>{failMsg} Podés mandarnos lo mismo por WhatsApp:</p>
          <a href={whatsappUrl(fallbackText)} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-2 font-semibold text-ok">
            <WhatsApp size={18} /> Enviar por WhatsApp
          </a>
        </div>
      )}

      <div className="mt-6 flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted">Te respondemos en menos de 24 horas hábiles.</p>
        <button type="submit" disabled={state === "sending"} className="btn-brand disabled:opacity-60">
          {state === "sending" ? "Enviando…" : "Enviar mensaje"}
        </button>
      </div>
    </form>
  );
}
