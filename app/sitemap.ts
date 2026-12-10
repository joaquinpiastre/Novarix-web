import type { MetadataRoute } from "next";
import { PROJECTS } from "@/lib/projects";
import { SITE_URL } from "@/lib/site";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  const pages = ["", "servicios/", "trabajo/", "productos/", "nosotros/", "agendar/", "contacto/"];
  return [
    ...pages.map((p) => ({ url: `${SITE_URL}/${p}`, changeFrequency: "monthly" as const, priority: p === "" ? 1 : 0.8 })),
    ...PROJECTS.map((p) => ({ url: `${SITE_URL}/trabajo/${p.id}/`, changeFrequency: "yearly" as const, priority: 0.6 })),
  ];
}
