import type { MetadataRoute } from "next";

import { SITIO } from "@/lib/sitio";

/** Lo privado (informes, pagos) no se bloquea acá: lleva `noindex`, y para
 *  leerlo el buscador tiene que poder entrar. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/app$", "/app/", "/api/", "/auth/"] },
    sitemap: `${SITIO}/sitemap.xml`,
  };
}
