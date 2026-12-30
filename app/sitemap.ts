import type { MetadataRoute } from "next";

import { SITIO } from "@/lib/sitio";

/** Las páginas que tienen sentido en Google. Con la venta cerrada llevan
 *  `noindex`, así que estar acá no las publica. */
export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: `${SITIO}/` }, { url: `${SITIO}/pagar` }];
}
