import type { ScreenKind } from "@/lib/projects";

// Pantallas de muestra de los sistemas, hechas en codigo. Reproducen como se
// ven por dentro, con datos inventados (nunca datos reales de clientes).

export function BrowserFrame({ url, children, className = "" }: { url: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={`overflow-hidden rounded-xl border border-line bg-white shadow-lift ${className}`}>
      <div className="flex items-center gap-2 border-b border-line bg-[#FAF7FE] px-3 py-2">
        <span className="size-2.5 rounded-full bg-[#E2D8F2]" />
        <span className="size-2.5 rounded-full bg-[#E2D8F2]" />
        <span className="size-2.5 rounded-full bg-[#E2D8F2]" />
        <span className="ml-2 truncate rounded-md bg-white px-2.5 py-0.5 text-[10px] text-muted ring-1 ring-line">{url}</span>
      </div>
      <div className="text-[11px] leading-tight text-ink">{children}</div>
    </div>
  );
}

export function PhoneFrame({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`w-[236px] rounded-[2.2rem] border-[7px] border-ink bg-ink shadow-lift ${className}`}>
      <div className="relative overflow-hidden rounded-[1.7rem] bg-white text-[11px] leading-tight text-ink">
        <div className="flex items-center justify-between px-5 pb-1 pt-2 text-[9px] font-semibold">
          <span>9:41</span>
          <span className="h-3.5 w-16 rounded-full bg-ink" />
          <span>100%</span>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Chip({ tone, children }: { tone: "ok" | "warn" | "brand" | "muted" | "bad"; children: React.ReactNode }) {
  const cls = {
    ok: "bg-[#E7F5EC] text-ok",
    warn: "bg-[#FDF1E2] text-warn",
    brand: "bg-brand-soft text-brand",
    muted: "bg-[#F2ECFB] text-muted",
    bad: "bg-[#FCE9E9] text-[#B42318]",
  }[tone];
  return <span className={`inline-flex rounded-full px-1.5 py-0.5 text-[9px] font-semibold ${cls}`}>{children}</span>;
}

function Delivery() {
  const stops = [
    { name: "Corralón Sur", addr: "Av. Mitre 1840", s: <Chip tone="ok">Entregado · foto y firma</Chip> },
    { name: "Taller El Cerro", addr: "Belgrano 512", s: <Chip tone="brand">En camino</Chip> },
    { name: "Pinturas del Valle", addr: "Ruta 143 km 4", s: <Chip tone="muted">Pendiente</Chip> },
    { name: "Obra Barrio Norte", addr: "Los Sauces 77", s: <Chip tone="muted">Pendiente</Chip> },
  ];
  return (
    <PhoneFrame>
      <div className="px-4 pb-2">
        <p className="text-[10px] text-muted">Ruta de hoy</p>
        <p className="font-display text-[15px] font-semibold">14 entregas · 6 hechas</p>
      </div>
      <svg viewBox="0 0 220 96" className="block w-full bg-[#EEF1EA]" aria-hidden>
        <path d="M0 30h220M0 70h220M40 0v96M120 0v96M180 0v96" stroke="#fff" strokeWidth="7" />
        <path d="M20 84 40 70h80V30h60l20-18" fill="none" stroke="#7A22E3" strokeWidth="3" strokeDasharray="1 0" />
        <circle cx="40" cy="70" r="5" fill="#15803D" />
        <circle cx="120" cy="48" r="6" fill="#7A22E3" stroke="#fff" strokeWidth="2.5" />
        <circle cx="180" cy="30" r="4.5" fill="#1A0B2E" />
        <circle cx="200" cy="12" r="4.5" fill="#1A0B2E" />
      </svg>
      <ul className="divide-y divide-line px-4">
        {stops.map((s) => (
          <li key={s.name} className="py-2">
            <p className="font-semibold">{s.name}</p>
            <p className="mb-1 text-[10px] text-muted">{s.addr}</p>
            {s.s}
          </li>
        ))}
      </ul>
      <div className="p-3">
        <div className="rounded-xl bg-ink py-2 text-center text-[11px] font-semibold text-white">Confirmar entrega</div>
      </div>
    </PhoneFrame>
  );
}

function Dashboard() {
  const bars = [42, 55, 48, 66, 58, 74, 69, 82, 77, 90, 84, 96];
  return (
    <BrowserFrame url="gestion.tuempresa.com.ar/resumen">
      <div className="grid grid-cols-[92px_1fr]">
        <div className="space-y-1.5 border-r border-line bg-[#FAF7FE] p-2.5 text-[10px] text-muted">
          <p className="mb-2 font-display text-[12px] font-semibold text-ink">Gestión</p>
          {["Resumen", "Ventas", "Cobranzas", "IVA", "Stock", "Clientes"].map((x, i) => (
            <p key={x} className={i === 0 ? "rounded-md bg-brand-soft px-1.5 py-1 font-semibold text-brand" : "px-1.5 py-1"}>
              {x}
            </p>
          ))}
        </div>
        <div className="space-y-3 p-3">
          <div className="grid grid-cols-3 gap-2">
            {[
              ["Ventas del mes", "$ 48,6 M", "+12% vs. mes anterior"],
              ["Cobrado", "$ 41,2 M", "85% de lo vendido"],
              ["IVA débito", "$ 8,4 M", "Período en curso"],
            ].map(([a, b, c]) => (
              <div key={a} className="rounded-lg border border-line p-2">
                <p className="text-[9px] text-muted">{a}</p>
                <p className="font-display text-[14px] font-semibold">{b}</p>
                <p className="text-[9px] text-ok">{c}</p>
              </div>
            ))}
          </div>
          <div className="rounded-lg border border-line p-2">
            <p className="mb-2 text-[10px] font-semibold">Ventas por mes</p>
            <div className="flex h-20 items-end gap-1">
              {bars.map((h, i) => (
                <div key={i} className={`flex-1 rounded-sm ${i === bars.length - 1 ? "bg-brand" : "bg-brand/25"}`} style={{ height: `${h}%` }} />
              ))}
            </div>
          </div>
          <div className="rounded-lg border border-line">
            {[
              ["Zona Centro", "$ 14,9 M"],
              ["Zona Norte", "$ 11,3 M"],
              ["General Alvear", "$ 9,8 M"],
            ].map(([a, b]) => (
              <div key={a} className="flex justify-between border-b border-line px-2 py-1.5 last:border-0">
                <span>{a}</span>
                <span className="font-semibold">{b}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </BrowserFrame>
  );
}

function Search() {
  const rows = [
    ["Codo 90° termofusión 1/2", "Proveedor A", "$ 1.245", true],
    ["Codo 90° termofusión 1/2", "Proveedor B", "$ 1.390", false],
    ["Codo 90° termofusión 1/2", "Proveedor C", "$ 1.402", false],
    ["Codo 45° termofusión 1/2", "Proveedor A", "$ 1.310", false],
  ] as const;
  return (
    <BrowserFrame url="gestion.tuempresa.com.ar/comparador">
      <div className="space-y-3 p-3">
        <div className="flex items-center justify-between">
          <p className="font-display text-[14px] font-semibold">Comparador de precios</p>
          <p className="text-[9px] text-muted">195 proveedores · 201.028 productos</p>
        </div>
        <div className="flex items-center gap-2 rounded-lg border border-brand/40 bg-white px-2.5 py-2 ring-2 ring-brand/10">
          <span className="text-muted">⌕</span>
          <span>codo de 1/2 termofusión</span>
          <span className="ml-auto rounded bg-brand-soft px-1.5 text-[9px] font-semibold text-brand">IA</span>
        </div>
        <div className="overflow-hidden rounded-lg border border-line">
          <div className="grid grid-cols-[1.6fr_1fr_0.8fr] bg-[#FAF7FE] px-2 py-1.5 text-[9px] font-semibold text-muted">
            <span>Producto</span>
            <span>Proveedor</span>
            <span className="text-right">Precio</span>
          </div>
          {rows.map(([p, v, $, best], i) => (
            <div key={i} className={`grid grid-cols-[1.6fr_1fr_0.8fr] items-center border-t border-line px-2 py-1.5 ${best ? "bg-[#F3FAF5]" : ""}`}>
              <span className="truncate">{p}</span>
              <span className="text-muted">{v}</span>
              <span className="text-right font-semibold">
                {$} {best && <Chip tone="ok">Mejor</Chip>}
              </span>
            </div>
          ))}
        </div>
        <p className="text-[9px] text-muted">Listas actualizadas hoy · dólar del día aplicado</p>
      </div>
    </BrowserFrame>
  );
}

function Member() {
  return (
    <PhoneFrame>
      <div className="space-y-3 px-4 pb-4 pt-1">
        <p className="font-display text-[15px] font-semibold">Hola, Laura</p>
        <div className="rounded-2xl bg-brand-ink p-3.5 text-white">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[9px] uppercase tracking-wider text-white/60">Credencial digital</p>
              <p className="mt-1 font-display text-[13px] font-semibold">Plan Familiar</p>
              <p className="text-[10px] text-white/70">Socio N° 004512 / 02</p>
            </div>
            <svg viewBox="0 0 21 21" className="size-12 rounded bg-white p-1" aria-hidden>
              {Array.from({ length: 49 }).map((_, i) => ((i * 7 + (i % 5)) % 3 === 0 ? <rect key={i} x={(i % 7) * 3} y={Math.floor(i / 7) * 3} width="3" height="3" fill="#1A0B2E" /> : null))}
            </svg>
          </div>
          <span className="mt-3 inline-flex rounded-full bg-white/15 px-2 py-0.5 text-[9px] font-semibold">● Al día</span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {["Cartilla", "Turnos", "Guardias", "Farmacias"].map((x) => (
            <div key={x} className="rounded-xl border border-line p-2.5">
              <span className="mb-1.5 block size-5 rounded-md bg-brand-soft" />
              <p className="font-semibold">{x}</p>
            </div>
          ))}
        </div>
        <div className="rounded-xl bg-[#F3EDFC] p-2.5">
          <p className="text-[9px] text-muted">Próximo turno</p>
          <p className="font-semibold">Clínica médica · jueves 10:30</p>
        </div>
      </div>
    </PhoneFrame>
  );
}

function Catalog() {
  const items = [
    ["Porcelanato 60x60 gris", "$ 18.900 m²", "#D8D3CA"],
    ["Grifería monocomando", "$ 96.400", "#C9CED6"],
    ["Lámpara colgante", "$ 54.200", "#E3D6C3"],
    ["Revestimiento símil madera", "$ 21.300 m²", "#CDB79E"],
    ["Espejo redondo 70 cm", "$ 63.800", "#DCE2E5"],
    ["Vanitory 80 cm", "$ 312.000", "#E8E4DC"],
  ];
  return (
    <BrowserFrame url="tutienda.com.ar/catalogo">
      <div className="space-y-3 p-3">
        <div className="flex flex-wrap gap-1.5">
          {["Todo", "Baño", "Cocina", "Iluminación", "Pisos"].map((c, i) => (
            <span key={c} className={`rounded-full px-2 py-0.5 text-[9px] font-semibold ${i === 0 ? "bg-ink text-white" : "bg-[#F2ECFB] text-ink-2"}`}>
              {c}
            </span>
          ))}
        </div>
        <div className="grid grid-cols-3 gap-2">
          {items.map(([n, p, c]) => (
            <div key={n} className="rounded-lg border border-line p-1.5">
              <div className="mb-1.5 aspect-square rounded-md" style={{ background: `linear-gradient(135deg, ${c}, #F3EDFC)` }} />
              <p className="truncate text-[10px] font-semibold">{n}</p>
              <p className="text-[10px] text-muted">{p}</p>
            </div>
          ))}
        </div>
        <div className="flex items-center justify-between rounded-lg bg-[#F3FAF5] px-2.5 py-2">
          <span className="text-[10px]">3 productos en el carrito</span>
          <span className="rounded-full bg-whatsapp px-2 py-0.5 text-[9px] font-semibold text-white">Pedir por WhatsApp</span>
        </div>
      </div>
    </BrowserFrame>
  );
}

function Booking() {
  const busy = new Set([3, 4, 5, 11, 12, 18, 19, 20, 21, 26]);
  return (
    <BrowserFrame url="tucomplejo.com.ar/reservar">
      <div className="grid gap-3 p-3 sm:grid-cols-[1.2fr_1fr]">
        <div>
          <p className="mb-2 font-display text-[13px] font-semibold">Enero</p>
          <div className="grid grid-cols-7 gap-1 text-center text-[9px]">
            {["L", "M", "M", "J", "V", "S", "D"].map((d, i) => (
              <span key={i} className="text-muted">{d}</span>
            ))}
            {Array.from({ length: 31 }).map((_, i) => {
              const day = i + 1;
              const sel = day >= 14 && day <= 17;
              return (
                <span
                  key={day}
                  className={`rounded py-1 ${sel ? "bg-brand font-semibold text-white" : busy.has(day) ? "bg-[#F2ECFB] text-muted line-through" : "bg-white ring-1 ring-line"}`}
                >
                  {day}
                </span>
              );
            })}
          </div>
        </div>
        <div className="space-y-2">
          <div className="rounded-lg border border-line p-2">
            <p className="text-[9px] text-muted">Cabaña</p>
            <p className="font-semibold">Cabaña 3 · 4 personas</p>
          </div>
          <div className="rounded-lg border border-line p-2">
            <p className="text-[9px] text-muted">Estadía</p>
            <p className="font-semibold">14 al 17 de enero · 3 noches</p>
          </div>
          <div className="flex justify-between rounded-lg bg-[#FAF7FE] p-2">
            <span>Seña 30%</span>
            <span className="font-semibold">$ 162.000</span>
          </div>
          <div className="rounded-lg bg-ink py-1.5 text-center font-semibold text-white">Reservar</div>
          <p className="text-[9px] text-muted">Sincronizado con Airbnb y Booking</p>
        </div>
      </div>
    </BrowserFrame>
  );
}

function Chat() {
  return (
    <PhoneFrame>
      <div className="flex items-center gap-2 border-b border-line px-3 pb-2">
        <span className="size-7 rounded-full bg-brand-soft" />
        <div>
          <p className="font-semibold">Tu negocio</p>
          <p className="text-[9px] text-ok">en línea</p>
        </div>
      </div>
      <div className="space-y-2 bg-[#EDE6F7] px-3 py-3">
        <p className="max-w-[80%] rounded-xl rounded-tl-sm bg-white px-2.5 py-1.5">Hola! Tienen cemento? Hacen envíos a Las Paredes?</p>
        <p className="ml-auto max-w-[85%] rounded-xl rounded-tr-sm bg-[#DCF6C9] px-2.5 py-1.5">
          ¡Hola! Sí, tenemos cemento de 50 kg a $ 11.900. Enviamos a Las Paredes los martes y jueves. ¿Cuántas bolsas necesitás?
        </p>
        <p className="max-w-[60%] rounded-xl rounded-tl-sm bg-white px-2.5 py-1.5">10 bolsas</p>
        <p className="ml-auto max-w-[85%] rounded-xl rounded-tr-sm bg-[#DCF6C9] px-2.5 py-1.5">
          Perfecto. Te paso con Martín de ventas para confirmar el envío 👍
        </p>
        <p className="text-center text-[9px] text-muted">Conversación derivada a Ventas</p>
      </div>
      <div className="flex gap-2 p-2.5">
        <span className="flex-1 rounded-full bg-[#F2ECFB] px-3 py-1.5 text-muted">Mensaje</span>
      </div>
    </PhoneFrame>
  );
}

function Records() {
  const rows = [
    ["Cliente 1024", "Cuota 4/6", "$ 58.400", <Chip key="a" tone="ok">Al día</Chip>],
    ["Cliente 0871", "Renovación", "$ 212.000", <Chip key="b" tone="warn">Vence en 5 días</Chip>],
    ["Cliente 1302", "Cuota 2/3", "$ 41.700", <Chip key="c" tone="bad">Atrasado</Chip>],
    ["Cliente 0655", "Cuota 6/6", "$ 33.900", <Chip key="d" tone="ok">Al día</Chip>],
  ] as const;
  return (
    <BrowserFrame url="gestion.tuempresa.com.ar/cobranzas">
      <div className="space-y-3 p-3">
        <div className="flex items-end justify-between">
          <div>
            <p className="font-display text-[14px] font-semibold">Cobranzas de la semana</p>
            <p className="text-[9px] text-muted">Objetivo: $ 2.400.000</p>
          </div>
          <p className="font-display text-[14px] font-semibold text-ok">72%</p>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-[#F2ECFB]">
          <div className="h-full w-[72%] rounded-full bg-ok" />
        </div>
        <div className="overflow-hidden rounded-lg border border-line">
          {rows.map(([a, b, c, d]) => (
            <div key={a} className="grid grid-cols-[1fr_0.9fr_0.8fr_auto] items-center gap-2 border-b border-line px-2 py-1.5 last:border-0">
              <span className="font-semibold">{a}</span>
              <span className="text-muted">{b}</span>
              <span>{c}</span>
              {d}
            </div>
          ))}
        </div>
        <div className="flex gap-2">
          <span className="rounded-md bg-ink px-2 py-1 text-[9px] font-semibold text-white">Generar recibo PDF</span>
          <span className="rounded-md bg-[#F2ECFB] px-2 py-1 text-[9px] font-semibold">Enviar recordatorio</span>
        </div>
      </div>
    </BrowserFrame>
  );
}

function Stock() {
  return (
    <PhoneFrame>
      <div className="space-y-3 px-4 pb-4 pt-1">
        <p className="font-display text-[15px] font-semibold">Stock en cámara</p>
        <div className="relative overflow-hidden rounded-xl bg-ink p-3 text-white">
          <p className="text-[9px] text-white/60">Escaneando…</p>
          <div className="mt-2 flex h-9 items-end gap-[2px]">
            {Array.from({ length: 34 }).map((_, i) => (
              <span key={i} className="bg-white" style={{ width: i % 3 === 0 ? 3 : 1.5, height: "100%" }} />
            ))}
          </div>
          <span className="absolute inset-x-3 top-1/2 h-px bg-[#F87171]" />
          <p className="mt-2 text-[10px] font-semibold">Media res 2241 · 112,4 kg</p>
        </div>
        {[
          ["Tropa 318", "42 medias", "4.786 kg"],
          ["Tropa 321", "36 medias", "4.012 kg"],
          ["Tropa 322", "18 medias", "2.054 kg"],
        ].map(([a, b, c]) => (
          <div key={a} className="flex items-center justify-between rounded-xl border border-line p-2.5">
            <div>
              <p className="font-semibold">{a}</p>
              <p className="text-[10px] text-muted">{b}</p>
            </div>
            <p className="font-semibold">{c}</p>
          </div>
        ))}
        <div className="rounded-xl bg-brand py-2 text-center font-semibold text-white">Cargar al camión</div>
      </div>
    </PhoneFrame>
  );
}

function Schedule() {
  const slots = [
    ["Lun", "Cerámica", "Huerta"],
    ["Mar", "Música", "Cocina"],
    ["Mié", "Cerámica", "Mariposario"],
    ["Jue", "Visita escolar", "Música"],
    ["Vie", "Cocina", "Cerámica"],
  ];
  return (
    <BrowserFrame url="gestion.tuespacio.com.ar/horarios">
      <div className="space-y-3 p-3">
        <div className="flex items-center justify-between">
          <p className="font-display text-[14px] font-semibold">Horarios de la semana</p>
          <Chip tone="brand">48 alumnos activos</Chip>
        </div>
        <div className="grid grid-cols-5 gap-1.5">
          {slots.map(([d, a, b]) => (
            <div key={d} className="space-y-1.5">
              <p className="text-center text-[9px] font-semibold text-muted">{d}</p>
              <div className="rounded-md bg-brand-soft p-1.5">
                <p className="text-[9px] text-brand">10:00</p>
                <p className="font-semibold">{a}</p>
              </div>
              <div className="rounded-md bg-[#F2ECFB] p-1.5">
                <p className="text-[9px] text-muted">17:30</p>
                <p className="font-semibold">{b}</p>
              </div>
            </div>
          ))}
        </div>
        <div className="flex justify-between rounded-lg border border-line px-2 py-1.5">
          <span>Asistencia de hoy</span>
          <span className="font-semibold">22 de 24</span>
        </div>
      </div>
    </BrowserFrame>
  );
}

function Erp() {
  const rows = [
    ["Factura A 0003-00012845", "Corralón Sur", "$ 1.284.500"],
    ["Factura B 0003-00031102", "Consumidor final", "$ 86.400"],
    ["Nota de crédito A 0003-00000412", "Taller El Cerro", "$ -42.000"],
  ];
  return (
    <BrowserFrame url="erp.novarix.agency/inicio">
      <div className="grid grid-cols-[96px_1fr]">
        <div className="space-y-1 bg-brand-ink p-2.5 text-[10px] text-white/60">
          <p className="mb-2 font-display text-[12px] font-semibold text-white">Novarix ERP</p>
          {["Inicio", "Ventas", "Stock", "Compras", "Ctas. ctes.", "Caja", "Facturación", "Reparto"].map((x, i) => (
            <p key={x} className={i === 0 ? "rounded-md bg-white/15 px-1.5 py-1 font-semibold text-white" : "px-1.5 py-1"}>
              {x}
            </p>
          ))}
        </div>
        <div className="space-y-2.5 p-3">
          <div className="grid grid-cols-3 gap-2">
            {[
              ["Vendido hoy", "$ 3,9 M", "+8% vs. ayer"],
              ["A cobrar", "$ 12,7 M", "34 clientes"],
              ["Stock bajo", "18", "artículos"],
            ].map(([a, b, c]) => (
              <div key={a} className="rounded-lg border border-line p-2">
                <p className="text-[9px] text-muted">{a}</p>
                <p className="font-display text-[14px] font-semibold">{b}</p>
                <p className="text-[9px] text-muted">{c}</p>
              </div>
            ))}
          </div>
          <div className="rounded-lg border border-brand/30 bg-brand-soft/60 p-2">
            <p className="text-[9px] font-semibold text-brand">✦ Asistente IA</p>
            <p className="mt-0.5">3 clientes pasaron su límite de crédito. ¿Les mando el resumen de cuenta por mail?</p>
            <div className="mt-1.5 flex gap-1.5">
              <span className="rounded-md bg-brand px-2 py-0.5 text-[9px] font-semibold text-white">Enviar</span>
              <span className="rounded-md bg-white px-2 py-0.5 text-[9px] font-semibold ring-1 ring-line">Ver clientes</span>
            </div>
          </div>
          <div className="overflow-hidden rounded-lg border border-line">
            {rows.map(([a, b, c]) => (
              <div key={a} className="grid grid-cols-[1.5fr_1fr_auto] items-center gap-2 border-b border-line px-2 py-1.5 last:border-0">
                <span className="truncate font-semibold">{a}</span>
                <span className="truncate text-muted">{b}</span>
                <span className="flex items-center gap-1.5">
                  {c} <Chip tone="ok">CAE ✓</Chip>
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </BrowserFrame>
  );
}

function Assistant() {
  return (
    <PhoneFrame>
      <div className="flex items-center gap-2 border-b border-line px-3 pb-2">
        <span className="flex size-7 items-center justify-center rounded-full bg-brand text-[11px] font-bold text-white">✦</span>
        <div>
          <p className="font-semibold">Asistente Novarix</p>
          <p className="text-[9px] text-muted">Conectado a tu ERP</p>
        </div>
      </div>
      <div className="space-y-2 bg-[#FAF7FE] px-3 py-3">
        <p className="ml-auto max-w-[80%] rounded-xl rounded-tr-sm bg-brand px-2.5 py-1.5 text-white">¿Cuánto vendimos esta semana en la sucursal Centro?</p>
        <div className="max-w-[90%] rounded-xl rounded-tl-sm bg-white px-2.5 py-2 ring-1 ring-line">
          <p>
            <b>$ 12,4 M</b>, un 8% más que la semana pasada. Lo más vendido: látex interior 20 L.
          </p>
          <div className="mt-2 flex h-10 items-end gap-1">
            {[40, 55, 48, 70, 62, 85, 92].map((h, i) => (
              <span key={i} className={`flex-1 rounded-sm ${i === 6 ? "bg-brand-magenta" : "bg-brand/30"}`} style={{ height: `${h}%` }} />
            ))}
          </div>
        </div>
        <p className="ml-auto max-w-[75%] rounded-xl rounded-tr-sm bg-brand px-2.5 py-1.5 text-white">Armame el pedido de reposición</p>
        <p className="max-w-[85%] rounded-xl rounded-tl-sm bg-white px-2.5 py-1.5 ring-1 ring-line">Listo: 18 artículos a 4 proveedores. ¿Lo reviso con vos?</p>
      </div>
      <div className="p-2.5">
        <span className="block rounded-full bg-[#F2ECFB] px-3 py-1.5 text-muted">Preguntale a tu sistema…</span>
      </div>
    </PhoneFrame>
  );
}

const SCREENS: Record<ScreenKind, () => JSX.Element> = {
  delivery: Delivery,
  dashboard: Dashboard,
  search: Search,
  member: Member,
  catalog: Catalog,
  booking: Booking,
  chat: Chat,
  records: Records,
  stock: Stock,
  schedule: Schedule,
  erp: Erp,
  assistant: Assistant,
};

export const PHONE_SCREENS = new Set<ScreenKind>(["delivery", "member", "chat", "stock", "assistant"]);

export function Screen({ kind, className = "" }: { kind: ScreenKind; className?: string }) {
  const S = SCREENS[kind];
  return (
    <div className={className} aria-hidden>
      <S />
    </div>
  );
}
