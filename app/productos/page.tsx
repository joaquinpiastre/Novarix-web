import type { Metadata } from "next";
import { Bullets, CtaBand, PageHeader } from "@/components/Blocks";
import { Screen } from "@/components/Screens";
import { PRODUCTS } from "@/lib/products";
import type { ScreenKind } from "@/lib/projects";

export const metadata: Metadata = {
  title: "Productos: Seller Hub, IA para WhatsApp, portal de clientes y ERP",
  description:
    "Productos propios de Novarix: margen real en Mercado Libre, asistente con IA para WhatsApp, portal de clientes y un ERP con facturación electrónica de ARCA.",
  alternates: { canonical: "/productos/" },
};

const ART_BG = [
  "linear-gradient(135deg, #2A0A4E, #7A22E3)",
  "#EFE4FE",
  "linear-gradient(160deg, #7A22E3, #C226F4)",
  "#1C0638",
  "linear-gradient(135deg, #F7EDFF, #E3CCFD)",
];

const SCREEN_FOR: Record<string, ScreenKind> = {
  "seller-hub": "dashboard",
  "novarix-ia": "chat",
  "portal-clientes": "schedule",
  erp: "erp",
};

export default function ProductosPage() {
  return (
    <>
      <PageHeader
        eyebrow="Productos Novarix"
        title="Herramientas propias, listas para tu negocio"
        intro="Listas para usar. Las configuramos con tus datos y capacitamos a tu equipo."
      />
      <div className="container-site space-y-6 pb-8">
        {[...PRODUCTS].sort((a, b) => (a.id === "erp" ? -1 : b.id === "erp" ? 1 : 0)).map((p, i) => (
          <section key={p.id} id={p.id} className="reveal scroll-mt-24 overflow-hidden rounded-[28px] bg-card ring-1 ring-line">
            <div className={`grid lg:grid-cols-2 ${i % 2 ? "lg:[&>*:first-child]:order-2" : ""}`}>
              <div className="flex flex-col justify-center p-7 sm:p-12">
                <span
                  className={`inline-flex self-start rounded-full px-2.5 py-1 text-xs font-semibold ${
                    p.status === "disponible" ? "bg-[#E7F5EC] text-ok" : "bg-[#FDF1E2] text-warn"
                  }`}
                >
                  {p.status === "disponible" ? "Disponible" : "Próximamente"}
                </span>
                <h2 className="h-display mt-4 text-[30px] leading-[1.05] sm:text-[40px]">{p.name}</h2>
                <p className="mt-3 font-display text-xl font-medium tracking-tight text-brand">{p.tagline}</p>
                <Bullets items={p.features.slice(0, 4)} className="mt-7" />
              </div>
              <div className="flex min-h-[340px] items-center justify-center px-6 py-12" style={{ background: ART_BG[i % ART_BG.length] }}>
                <Screen kind={SCREEN_FOR[p.id] ?? "dashboard"} className="w-full max-w-[440px] [&>div]:mx-auto" />
              </div>
            </div>
          </section>
        ))}
      </div>
      <CtaBand title="¿Querés verlo funcionando?" text="Agendá una reunión y te lo mostramos con datos de tu rubro." />
    </>
  );
}
