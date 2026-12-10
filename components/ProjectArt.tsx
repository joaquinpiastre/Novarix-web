import { BrowserFrame, Chip, PhoneFrame, Screen } from "./Screens";

// Imagen de cada trabajo: una pantalla propia de ese sistema (con datos
// inventados) sobre un fondo con los colores de Novarix. Ninguna se repite.

type Scene = { bg: string; dark: boolean; phone: boolean; render: () => JSX.Element };

/* ---------- Pantallas propias de cada proyecto ---------- */

function ProofOfDelivery() {
  return (
    <PhoneFrame>
      <div className="space-y-2.5 px-4 pb-4 pt-1">
        <div className="flex items-center justify-between">
          <p className="font-display text-[15px] font-semibold">Entrega #4821</p>
          <Chip tone="ok">Entregado</Chip>
        </div>
        <p className="text-[10px] text-muted">Corralón Sur · Av. Mitre 1840 · 11:42</p>
        <div className="grid grid-cols-2 gap-2">
          <div className="flex aspect-square flex-col justify-end rounded-xl bg-gradient-to-br from-[#D9CBEF] to-[#B9A3E0] p-2">
            <span className="rounded bg-white/85 px-1.5 py-0.5 text-[9px] font-semibold">Foto ✓</span>
          </div>
          <div className="flex aspect-square flex-col justify-between rounded-xl border border-line p-2">
            <svg viewBox="0 0 80 40" className="w-full" aria-hidden>
              <path d="M4 30c8-18 14-20 16-8s6 10 12-6 10-6 12 4 8 4 14-8 10-2 18 0" fill="none" stroke="#1A0B2E" strokeWidth="2" strokeLinecap="round" />
            </svg>
            <span className="text-[9px] font-semibold">Firma ✓</span>
          </div>
        </div>
        <div className="rounded-xl border border-line p-2.5">
          <p className="text-[9px] text-muted">Remito</p>
          <p className="font-semibold">8 latas de látex 20 L · 2 rodillos</p>
        </div>
        <div className="flex items-center gap-2 rounded-xl bg-[#FAF7FE] p-2.5">
          <span className="size-2 rounded-full bg-ok" />
          <p className="text-[10px]">Ubicación registrada por GPS</p>
        </div>
        <div className="rounded-xl bg-brand py-2 text-center font-semibold text-white">Siguiente parada (7 de 14)</div>
      </div>
    </PhoneFrame>
  );
}

function LiveMap() {
  const pins = [
    [70, 60, "#7A22E3"],
    [150, 40, "#C226F4"],
    [210, 95, "#7A22E3"],
    [110, 120, "#15803D"],
    [250, 50, "#C226F4"],
  ] as const;
  return (
    <BrowserFrame url="preventa.tuempresa.com.ar/mapa">
      <div className="grid grid-cols-[1fr_118px]">
        <svg viewBox="0 0 300 170" className="block w-full bg-[#EEE9F5]" aria-hidden>
          <path d="M0 45h300M0 105h300M0 150h300M60 0v170M140 0v170M230 0v170" stroke="#fff" strokeWidth="9" />
          <path d="M20 160C60 120 90 140 120 100s60-50 100-40 60-30 80-40" fill="none" stroke="#B9A3F5" strokeWidth="3" strokeDasharray="5 5" />
          {pins.map(([x, y, c], i) => (
            <g key={i}>
              <circle cx={x} cy={y} r="11" fill={c} opacity=".18" />
              <circle cx={x} cy={y} r="5.5" fill={c} stroke="#fff" strokeWidth="2" />
            </g>
          ))}
        </svg>
        <div className="space-y-1.5 border-l border-line p-2">
          <p className="font-display text-[12px] font-semibold">En la calle</p>
          {[
            ["Preventista 1", "23 pedidos"],
            ["Preventista 2", "19 pedidos"],
            ["Reparto 3", "11 de 16"],
            ["Reparto 4", "9 de 12"],
          ].map(([a, b]) => (
            <div key={a} className="rounded-md bg-[#FAF7FE] p-1.5">
              <p className="font-semibold">{a}</p>
              <p className="text-[9px] text-muted">{b}</p>
            </div>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-3 border-t border-line text-center">
        {[
          ["Pedidos hoy", "142"],
          ["Vendido", "$ 9,7 M"],
          ["Entregado", "81%"],
        ].map(([a, b]) => (
          <div key={a} className="border-r border-line p-2 last:border-0">
            <p className="text-[9px] text-muted">{a}</p>
            <p className="font-display text-[13px] font-semibold">{b}</p>
          </div>
        ))}
      </div>
    </BrowserFrame>
  );
}

function CollectionGoals() {
  const people = [
    ["Repartidor 1", 92, "$ 1,84 M"],
    ["Repartidor 2", 76, "$ 1,52 M"],
    ["Repartidor 3", 58, "$ 1,16 M"],
    ["Repartidor 4", 34, "$ 0,68 M"],
  ] as const;
  return (
    <BrowserFrame url="gestion.tuempresa.com.ar/objetivos">
      <div className="space-y-3 p-3">
        <div className="flex items-end justify-between">
          <div>
            <p className="font-display text-[14px] font-semibold">Objetivos de cobranza</p>
            <p className="text-[9px] text-muted">Semana del 9 al 13 · meta $ 2.000.000 por persona</p>
          </div>
          <Chip tone="brand">ECHEQ al día</Chip>
        </div>
        {people.map(([n, pct, amt]) => (
          <div key={n}>
            <div className="mb-1 flex justify-between">
              <span className="font-semibold">{n}</span>
              <span className="text-muted">
                {amt} · <b className="text-ink">{pct}%</b>
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-[#F2ECFB]">
              <div className={`h-full rounded-full ${pct > 70 ? "bg-brand" : pct > 50 ? "bg-brand-magenta" : "bg-[#E879F9]"}`} style={{ width: `${pct}%` }} />
            </div>
          </div>
        ))}
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-lg border border-line p-2">
            <p className="text-[9px] text-muted">Cuentas corrientes</p>
            <p className="font-display text-[13px] font-semibold">$ 18,2 M a cobrar</p>
          </div>
          <div className="rounded-lg border border-line p-2">
            <p className="text-[9px] text-muted">Recibos emitidos</p>
            <p className="font-display text-[13px] font-semibold">214 en PDF</p>
          </div>
        </div>
      </div>
    </BrowserFrame>
  );
}

function PolicyPortal() {
  const policies = [
    ["Auto", "Pick-up 4x4 · Todo riesgo", <Chip key="a" tone="ok">Vigente</Chip>],
    ["Hogar", "Combinado familiar", <Chip key="b" tone="warn">Renueva en 12 días</Chip>],
    ["Comercio", "Integral de comercio", <Chip key="c" tone="ok">Vigente</Chip>],
  ] as const;
  return (
    <BrowserFrame url="asegurados.tuproductor.com.ar">
      <div className="space-y-3 p-3">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[9px] text-muted">Hola, Martín</p>
            <p className="font-display text-[14px] font-semibold">Mis pólizas</p>
          </div>
          <span className="rounded-md bg-brand px-2 py-1 text-[9px] font-semibold text-white">Denunciar siniestro</span>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {policies.map(([t, d, chip]) => (
            <div key={t} className="rounded-lg border border-line p-2">
              <span className="mb-1.5 block size-6 rounded-md bg-brand-soft" />
              <p className="font-semibold">{t}</p>
              <p className="mb-1.5 text-[9px] text-muted">{d}</p>
              {chip}
            </div>
          ))}
        </div>
        <div className="overflow-hidden rounded-lg border border-line">
          {[
            ["Cuota 5/6 · Auto", "$ 64.300", "Pagada"],
            ["Cuota 6/6 · Auto", "$ 64.300", "Vence 15/7"],
          ].map(([a, b, c]) => (
            <div key={a} className="flex items-center justify-between border-b border-line px-2 py-1.5 last:border-0">
              <span>{a}</span>
              <span className="font-semibold">{b}</span>
              <span className="text-[9px] text-muted">{c}</span>
            </div>
          ))}
        </div>
        <p className="text-[9px] font-semibold text-brand">Descargar comprobantes y tarjeta de circulación ↓</p>
      </div>
    </BrowserFrame>
  );
}

function MemberCard() {
  return (
    <PhoneFrame>
      <div className="space-y-3 px-4 pb-4 pt-1">
        <p className="font-display text-[15px] font-semibold">Mi carnet</p>
        <div className="relative overflow-hidden rounded-2xl bg-brand-ink p-3.5 text-white">
          <span className="absolute inset-x-0 top-[46%] h-5 bg-brand-magenta" />
          <div className="relative flex items-start justify-between">
            <div>
              <p className="text-[9px] uppercase tracking-wider text-white/70">Peña oficial</p>
              <p className="mt-1 font-display text-[13px] font-semibold">Socio activo</p>
            </div>
            <svg viewBox="0 0 21 21" className="size-12 rounded bg-white p-1" aria-hidden>
              {Array.from({ length: 49 }).map((_, i) => ((i * 5 + (i % 4)) % 3 === 0 ? <rect key={i} x={(i % 7) * 3} y={Math.floor(i / 7) * 3} width="3" height="3" fill="#2A0A4E" /> : null))}
            </svg>
          </div>
          <p className="relative mt-5 text-[10px] text-white/80">N° 000318 · desde 2023</p>
        </div>
        <div className="rounded-xl border border-line p-2.5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[9px] text-muted">Cuota de junio</p>
              <p className="font-display text-[14px] font-semibold">$ 5.000</p>
            </div>
            <Chip tone="warn">Pendiente</Chip>
          </div>
          <div className="mt-2 rounded-lg bg-[#009EE3] py-1.5 text-center text-[10px] font-semibold text-white">Pagar con Mercado Pago</div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {[
            ["Próximo partido", "Domingo 17:00"],
            ["Tienda", "Camisetas y más"],
          ].map(([a, b]) => (
            <div key={a} className="rounded-xl bg-[#FAF7FE] p-2.5">
              <p className="text-[9px] text-muted">{a}</p>
              <p className="font-semibold">{b}</p>
            </div>
          ))}
        </div>
      </div>
    </PhoneFrame>
  );
}

function NewsEditor() {
  return (
    <BrowserFrame url="panel.tuinstitucion.org.ar/noticias/nueva">
      <div className="grid grid-cols-[1.3fr_1fr] gap-3 p-3">
        <div className="space-y-2">
          <p className="font-display text-[14px] font-semibold">Nueva noticia</p>
          <div className="rounded-md border border-line px-2 py-1.5 font-semibold">Gran paella anual de la colectividad</div>
          <div className="flex h-16 items-center justify-center rounded-md border border-dashed border-brand/40 bg-brand-soft/50 text-[9px] font-semibold text-brand">
            + Subir foto de portada
          </div>
          <div className="space-y-1 rounded-md border border-line p-2">
            <span className="block h-1.5 w-full rounded bg-[#EDE6F7]" />
            <span className="block h-1.5 w-11/12 rounded bg-[#EDE6F7]" />
            <span className="block h-1.5 w-3/4 rounded bg-[#EDE6F7]" />
          </div>
          <div className="flex gap-1.5">
            <span className="rounded-md bg-brand px-2.5 py-1 text-[9px] font-semibold text-white">Publicar</span>
            <span className="rounded-md bg-[#F2ECFB] px-2.5 py-1 text-[9px] font-semibold">Vista previa</span>
          </div>
        </div>
        <div className="space-y-1.5">
          <p className="text-[9px] font-semibold uppercase tracking-wider text-muted">Próximas actividades</p>
          {[
            ["12", "JUL", "Clases de sevillanas"],
            ["20", "JUL", "Paella anual"],
            ["03", "AGO", "Asamblea de socios"],
          ].map(([d, m, t]) => (
            <div key={t} className="flex items-center gap-2 rounded-md border border-line p-1.5">
              <span className="flex w-8 flex-col items-center rounded bg-brand-soft py-0.5 text-brand">
                <b className="text-[11px] leading-none">{d}</b>
                <span className="text-[7px] font-semibold">{m}</span>
              </span>
              <span className="font-semibold">{t}</span>
            </div>
          ))}
          <div className="rounded-md bg-[#F3FAF5] p-1.5 text-[9px]">
            <b className="text-ok">3</b> pedidos de asociación nuevos
          </div>
        </div>
      </div>
    </BrowserFrame>
  );
}

function TableBooking() {
  const slots = ["12:30", "13:00", "13:30", "20:30", "21:00", "21:30"];
  return (
    <PhoneFrame>
      <div className="space-y-3 px-4 pb-4 pt-1">
        <p className="font-display text-[15px] font-semibold">Reservá tu mesa</p>
        <div className="flex gap-1.5">
          {[
            ["Vie", "11"],
            ["Sáb", "12"],
            ["Dom", "13"],
            ["Lun", "14"],
          ].map(([d, n], i) => (
            <span key={n} className={`flex flex-1 flex-col items-center rounded-xl py-1.5 ${i === 1 ? "bg-brand text-white" : "bg-[#F2ECFB]"}`}>
              <span className="text-[9px] opacity-70">{d}</span>
              <b className="text-[13px]">{n}</b>
            </span>
          ))}
        </div>
        <div>
          <p className="mb-1.5 text-[9px] text-muted">Horarios disponibles</p>
          <div className="grid grid-cols-3 gap-1.5">
            {slots.map((s, i) => (
              <span
                key={s}
                className={`rounded-lg py-1.5 text-center font-semibold ${i === 4 ? "bg-brand-ink text-white" : i === 1 ? "bg-[#F2ECFB] text-muted line-through" : "ring-1 ring-line"}`}
              >
                {s}
              </span>
            ))}
          </div>
        </div>
        <div className="flex items-center justify-between rounded-xl border border-line p-2.5">
          <span>Personas</span>
          <span className="flex items-center gap-2 font-semibold">
            <span className="flex size-5 items-center justify-center rounded-full bg-[#F2ECFB]">−</span>4
            <span className="flex size-5 items-center justify-center rounded-full bg-[#F2ECFB]">+</span>
          </span>
        </div>
        <div className="rounded-xl bg-brand py-2 text-center font-semibold text-white">Confirmar reserva</div>
        <p className="text-center text-[9px] text-muted">¿Un evento? Pedí presupuesto acá</p>
      </div>
    </PhoneFrame>
  );
}

function ProductPage() {
  return (
    <BrowserFrame url="tumarca.com.ar/producto/buzo-oversize">
      <div className="grid grid-cols-[1fr_1.1fr] gap-3 p-3">
        <div className="flex aspect-[4/5] items-center justify-center rounded-lg bg-gradient-to-b from-[#EFE4FE] to-[#DCC9FB]">
          <svg viewBox="0 0 100 100" className="w-3/4" aria-hidden>
            <path
              d="M35 14c4 6 26 6 30 0l22 10 8 26-14 4-4-12v50H23V42l-4 12-14-4 8-26z"
              fill="#2A0A4E"
            />
            <path d="M40 14c3 8 17 8 20 0" fill="none" stroke="#C226F4" strokeWidth="3" />
          </svg>
        </div>
        <div className="space-y-2">
          <p className="text-[9px] uppercase tracking-wider text-muted">Nueva colección</p>
          <p className="font-display text-[15px] font-semibold leading-tight">Buzo oversize frisa</p>
          <p className="font-display text-[14px] font-semibold text-brand">$ 48.900</p>
          <div>
            <p className="mb-1 text-[9px] text-muted">Color</p>
            <div className="flex gap-1.5">
              {["#2A0A4E", "#C226F4", "#E2D8F2", "#1A0B2E"].map((c, i) => (
                <span key={c} className={`size-4 rounded-full ${i === 0 ? "ring-2 ring-brand ring-offset-1" : "ring-1 ring-line"}`} style={{ background: c }} />
              ))}
            </div>
          </div>
          <div>
            <p className="mb-1 text-[9px] text-muted">Talle</p>
            <div className="flex gap-1">
              {["S", "M", "L", "XL"].map((t) => (
                <span key={t} className={`flex h-6 w-7 items-center justify-center rounded-md font-semibold ${t === "L" ? "bg-ink text-white" : t === "XL" ? "text-muted line-through ring-1 ring-line" : "ring-1 ring-line"}`}>
                  {t}
                </span>
              ))}
            </div>
          </div>
          <div className="rounded-lg bg-brand py-1.5 text-center font-semibold text-white">Agregar al carrito</div>
          <p className="text-[9px] text-muted">Envío a todo el país · 3 cuotas sin interés</p>
        </div>
      </div>
    </BrowserFrame>
  );
}

function FairMap() {
  const taken = new Set([1, 2, 5, 6, 9, 11, 12, 15, 17, 20, 21]);
  return (
    <BrowserFrame url="tuferia.com.ar/puestos">
      <div className="space-y-2.5 p-3">
        <div className="flex items-center justify-between">
          <p className="font-display text-[14px] font-semibold">Elegí tu puesto · Feria de julio</p>
          <Chip tone="brand">13 libres</Chip>
        </div>
        <div className="grid grid-cols-8 gap-1">
          {Array.from({ length: 24 }).map((_, i) => {
            const n = i + 1;
            const mine = n === 14;
            return (
              <span
                key={n}
                className={`flex aspect-square items-center justify-center rounded-md text-[9px] font-semibold ${
                  mine ? "bg-brand-magenta text-white" : taken.has(n) ? "bg-[#E2D8F2] text-muted" : "bg-white ring-1 ring-brand/30"
                }`}
              >
                {n}
              </span>
            );
          })}
        </div>
        <div className="flex flex-wrap gap-3 text-[9px] text-muted">
          <span className="flex items-center gap-1">
            <i className="size-2.5 rounded-sm bg-white ring-1 ring-brand/30" /> Libre
          </span>
          <span className="flex items-center gap-1">
            <i className="size-2.5 rounded-sm bg-[#E2D8F2]" /> Reservado
          </span>
          <span className="flex items-center gap-1">
            <i className="size-2.5 rounded-sm bg-brand-magenta" /> Tu elección
          </span>
        </div>
        <div className="flex items-center justify-between rounded-lg border border-line p-2">
          <div>
            <p className="font-semibold">Puesto 14 · Gastronomía</p>
            <p className="text-[9px] text-muted">Sábado y domingo · 3 x 3 m</p>
          </div>
          <span className="rounded-md bg-brand px-2 py-1 text-[9px] font-semibold text-white">Reservar</span>
        </div>
      </div>
    </BrowserFrame>
  );
}

/* ---------- Escenas ---------- */

const g = (a: string, b: string, deg = 135) => `linear-gradient(${deg}deg, ${a}, ${b})`;
function kind(k: Parameters<typeof Screen>[0]["kind"]) {
  function ProjectScreen() {
    return <Screen kind={k} />;
  }
  return ProjectScreen;
}

const SCENES: Record<string, Scene> = {
  "del-centro-pinturerias": { bg: g("#2A0A4E", "#7A22E3"), dark: true, phone: true, render: ProofOfDelivery },
  "punto-gardenia": { bg: "#EFE4FE", dark: false, phone: false, render: kind("search") },
  "hospital-espanol": { bg: g("#C226F4", "#7A22E3", 160), dark: true, phone: true, render: kind("member") },
  "full-advance": { bg: "#1C0638", dark: true, phone: false, render: LiveMap },
  "el-mana": { bg: g("#F7EDFF", "#E3CCFD"), dark: false, phone: false, render: CollectionGoals },
  "don-ramon": { bg: g("#5A12B3", "#2A0A4E"), dark: true, phone: true, render: kind("stock") },
  "bertona-seguros": { bg: "#FBE8FF", dark: false, phone: false, render: PolicyPortal },
  ceramicasa: { bg: g("#7A22E3", "#C226F4"), dark: true, phone: false, render: kind("catalog") },
  tirua: { bg: "#E9DDFB", dark: false, phone: false, render: kind("schedule") },
  "viento-andino": { bg: g("#1C0638", "#5A12B3", 150), dark: true, phone: false, render: kind("booking") },
  "pena-boca-chos-malal": { bg: "#DCC9FB", dark: false, phone: true, render: MemberCard },
  "colectividad-espanola": { bg: g("#3E1A6B", "#9333EA"), dark: true, phone: false, render: NewsEditor },
  "olivia-cafe": { bg: g("#FCE7FF", "#EBD5FF"), dark: false, phone: true, render: TableBooking },
  afloo: { bg: "#2A0A4E", dark: true, phone: false, render: ProductPage },
  "mercado-creativo": { bg: g("#C226F4", "#E879F9"), dark: true, phone: false, render: FairMap },
};

/** Fondo de color + pantalla del proyecto. Llena el contenedor (que define el alto). */
export function ProjectArt({ id, className = "", hover = false }: { id: string; className?: string; hover?: boolean }) {
  const scene = SCENES[id] ?? SCENES["punto-gardenia"];
  const Render = scene.render;
  return (
    <div className={`relative flex items-start justify-center overflow-hidden px-6 pt-8 ${className}`} style={{ background: scene.bg }} aria-hidden>
      <svg viewBox="0 0 200 200" className={`pointer-events-none absolute -right-12 -top-10 size-[260px] ${scene.dark ? "text-white/[0.08]" : "text-brand/[0.10]"}`}>
        <path d="M20 180 100 20l80 160" fill="none" stroke="currentColor" strokeWidth="24" strokeLinejoin="round" />
      </svg>
      <div
        className={`relative ${hover ? "transition-transform duration-500 group-hover:-translate-y-1.5" : ""} ${
          scene.phone ? "" : "w-full max-w-[460px]"
        }`}
      >
        <Render />
      </div>
    </div>
  );
}
