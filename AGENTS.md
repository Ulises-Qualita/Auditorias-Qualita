# Proyecto: Autodiagnóstico Digital — Qualita Studio

Estoy construyendo una plataforma donde una empresa completa un formulario y recibe un diagnóstico automático de su presencia digital. El análisis lo genera Claude vía API, en el servidor. Es un producto de Qualita Studio (agencia de marketing, Bahía Blanca, Argentina). Tiene dos vistas: la del cliente (form + informe) y una consola interna para el equipo de Qualita.

## Estado actual (ya hecho, no rehacer)
- Supabase con 3 tablas: `companies`, `diagnostics`, `share_tokens`.
  - `companies`: name, website, industry, province, client_type, contact_name, contact_email, competidores (text[], opcional, hasta 3), perfil (jsonb: lo que la empresa declara de su negocio), contact_whatsapp, contact_rol, created_at. Las tres últimas salen de `docs/migracion-formulario.sql`.
  - `diagnostics`: company_id, status (pending|analyzing|preliminary|sent|failed), lead_status (nuevo|contactado|conversacion|cliente|descartado), score_general, score_marca, score_infra, results (jsonb), method_version, reviewed_by, created_at, updated_at.
  - `share_tokens`: token (uuid), diagnostic_id, created_at.
  - RLS activado en las 3, SIN policies todavía (todo pasa por el servidor con la secret key).
  - `pagos` (docs/migracion-pagos.sql): un pago de Mercado Pago por auditoría. Ya NO hay índice único por email: el límite es el pago.
- Clientes de Supabase en `lib/supabase/client.ts` (browser, publishable key) y `lib/supabase/admin.ts` (servidor, secret key, ignora RLS).
- Route handler `app/api/diagnostics/route.ts`: valida con zod, toma un pago acreditado y sin usar, y crea company + diagnostic + share_token.


## Reglas duras (importantes)
- La ANTHROPIC_API_KEY y la SUPABASE_SERVICE_ROLE_KEY NUNCA llegan al browser. Todo lo que las use corre en servidor (route handlers / server actions).
- El análisis con Claude corre en el servidor, nunca en el cliente.
- El pipeline mezcla chequeos DETERMINISTAS (con código: title/meta, URLs, GA4/GTM/píxel, DMARC por DNS, PageSpeed) + interpretación con Claude. Lo que no se puede verificar se marca "a validar", NUNCA se inventa (ni cifras de inversión, ni métricas).
- En modo live, Claude además INVESTIGA con búsqueda web (tool `web_search` de Anthropic, tope de búsquedas por auditoría en `lib/analysis/websearch.ts`): posiciones en Google Argentina, competencia, ficha de Google, redes, pauta, las páginas internas del propio sitio tal como las indexó Google —el recorrido del código ya trae su título y su formulario— y, con eso, la arquitectura (cómo está ordenado el sitio vs. cómo busca el comprador). La búsqueda NO ejecuta el JavaScript del sitio: la medición (GA4, GTM, píxel, conversiones) no se puede confirmar ni descartar por esta vía y sigue saliendo de los facts; los links rotos, los campos exactos de un formulario y cualquier interacción quedan "a validar". Cada dato externo que se afirma tiene que traer la URL que lo respalda —el esquema lo valida— y lo que la búsqueda no confirma va como "no_concluyente" o "a_validar". Las cifras de inversión, presupuesto e impresiones siguen prohibidas: no son públicas.
- El diagnóstico tiene UN solo pilar: **"Arquitectura digital"**. El pilar "Marca implementadora" se sacó (2026-09-09): nunca tuvo datos y la auditoría real de Qualita no se organiza en pilares. Las columnas `score_marca` y el campo `pilar_marca` siguen en la base para que los informes viejos parseen, pero no se calculan ni se muestran.
- El código recorre el sitio más allá de la home (`facts.recorrido`, desde collect-1.6.0): páginas internas, links rotos y los OTROS sitios que enlaza, con las cuentas de medición y los WhatsApp de cada uno. Un sitio enlazado no es de la empresa sin prueba (`relacion`), y las cuentas de un tercero no se guardan. Si la empresa tiene varios sitios sin una cuenta de Analytics (o un píxel) común a todos, Medición tiene techo 2: lo aplica el código (`lib/analysis/fragmentacion.ts`), no el modelo. Varias cuentas en un mismo sitio son una alerta y no bajan la nota.
- Los anuncios en Google y en Meta y la ficha de Google (de la empresa y de hasta 4 competidores) los consulta el CÓDIGO con SerpApi y Apify (`lib/analysis/collectors/mercado.ts`, desde analysis-2.5.0): `facts.mercado` y `lecturas[].mercado`. Los números del informe los pone el código (`completarMercado.ts`); el modelo los interpreta. No ver anuncios NUNCA es "no pauta" ni un cero. Desde analysis-2.7.0 también mira quién anuncia en Google al buscar la marca (`facts.mercado.marca`: el nombre de la empresa y el de sus otros sitios, hasta 4 búsquedas de SerpApi por auditoría); sale en la lámina de Google Ads y no cambia la nota. Sin clave o sin cupo la auditoría sale igual, con esos datos "a validar", y el panel de la consola avisa (`lib/consola/proveedores.ts`).
- El recorrido dice también quién recibe la consulta en cada versión de los otros sitios de la empresa (`facts.recorrido.consultas`, desde collect-1.7.0): compara el WhatsApp de cada página con los números del sitio principal (WhatsApp o teléfono) y con el que publican en su propia home las empresas que esa página enlaza. Solo se dice que es de otro con esa prueba. Si pasa, sale la lámina "Quién recibe la consulta" (la escribe el código); nunca se muestra el número.
- El Instagram es obligatorio en el formulario del cliente (se guarda en `perfil.red` como "@usuario"; en las altas internas es opcional). Desde analysis-2.11.0 el código lee el perfil y las últimas 12 publicaciones (`facts.instagram`) y salen dos láminas que no están en el ejemplo, antes de "Redes y ficha": "Marca" (el sitio contra el Instagram) e "Instagram" (de qué habla, qué funciona, qué cambiar). Los números los cuenta el código; los me gusta ocultos no son un cero. Con menos de 3 publicaciones, cuenta privada o sin poder consultarla, no se dibujan. No cambian el score.
- Los competidores se eligen entre quienes pagan anuncios en las búsquedas del comprador: herramienta `ver_anunciantes` (`lib/analysis/lecturas.ts`, desde analysis-2.8.0, hasta 3 búsquedas de SerpApi por auditoría). Los que aparecen y no se comparan van en `descartes`, con el motivo. Si un competidor detectado no muestra anuncios ni medición, la revisión pide reemplazarlo.
- La nota de Google orgánico la calcula el código (`puntuarOrganico`, desde analysis-2.10.0) SOLO con las búsquedas de categoría: las que nombran a la empresa, una obra o un producto suyo (`de_marca`) se muestran y no puntúan.
- El nombre de la empresa se muestra como lo escribe ella en su sitio (`lib/diagnostico/nombre.ts`): solo cambian mayúsculas y tildes, en `companies` queda lo que cargaron.
- La nota de Sitio web y de Qué ve Google la calcula el código (`lib/analysis/rubrica.ts`, desde analysis-2.4.0); el modelo solo señala las palabras textuales de la home que dicen qué vende (`mensaje_home`).
- El análisis puntúa con la rúbrica cinco canales del SITIO, solo con los facts: Sitio web, Vías de contacto, Cómo está ordenado el sitio, Qué ve Google (on-page) y Medición (incluye DMARC). Siguen en `results.canales`, con sus checks, para la consola.
- El informe del cliente sigue lámina por lámina `docs/auditoria-ejemplo.html` (desde analysis-2.0.0, 2026-09-21): portada con tesis y puntaje → alcance → punto de partida → la pregunta que ordena → sitio web (cómo aparece en Google, home, modelo, captación, quién recibe la consulta) → arquitectura → Google orgánico → Google Ads → Meta Ads → redes y ficha → medición (con más de un sitio, suma el mapa de qué cuentas comparten) → mapa del sector → score por canal → método Qualita → síntesis → nota de método → cierre. Cada lámina trae su título (el hallazgo) y su "Conclusión", salvo alcance, punto de partida, mapa del sector, score, síntesis y nota de método, que desde analysis-2.10.0 no la llevan porque repetía la tesis. Una lámina sin evidencia no se dibuja. Los gráficos (`Graficos.tsx`, desde analysis-2.6.0) los arma el código con datos verificados, y cada dato se explica en una sola lámina: no repetirlo en otra. Lo controla el código (`lib/analysis/repeticiones.ts`): si un dato aparece fuera de su lámina, la revisión pide reescribirlo. La síntesis son tres líneas; el punto de partida muestra lo que la empresa construyó, sin anuncios, opiniones ni posiciones.
- El score 0-100 sale de los SEIS canales del ejemplo: Sitio web (promedio de los cuatro canales del sitio) y Medición, con la rúbrica de los facts; Google orgánico, Redes + ficha, Google Ads y Meta Ads, con la rúbrica externa sobre lo que devolvió la búsqueda. Un canal externo que no se pudo mirar va en null y no puntúa. Sin búsqueda, el score es el de los cinco canales del sitio.
- Los canales que salen de la búsqueda (posiciones en Google, Google Ads, Meta Ads, redes, ficha de Google, competencia, páginas internas y arquitectura) viven en bloques APARTE del JSON (`seo`, `google_ads`, `meta_ads`, `mapa_sector`, `ficha_google`, `redes`, `paginas`, `estructura`; el viejo `arquitectura` ya no se genera) y no tocan la madurez de los cinco canales del sitio, que se siguen puntuando solo con los facts. Desde analysis-2.0.0 SÍ se muestran en el informe del cliente, en sus láminas. Un bloque sin nada que decir no se devuelve; nunca se rellena.
- En modo live el modelo tiene además la herramienta `leer_pagina` (`lib/analysis/lecturas.ts`, tope `MAX_LECTURAS`): el CÓDIGO lee la home de cada competidor y páginas internas del cliente con los mismos recolectores de la home. La tabla de medición de la competencia y la comparación de formularios salen de esas lecturas (`results.lecturas`), no de lo que el modelo diga. Como la URL la elige el modelo, `fetchSite` corre en modo `soloPublico` (rechaza IPs privadas, de loopback y de metadata, también en los redirects).
- Cada diagnóstico guarda su method_version.
- El formulario (2 pantallas) tiene sus opciones en un solo lugar: `lib/diagnostico/perfil.ts`. A Claude le llega `companies.perfil` (zona, facturación, equipo, cierre, inversión, red), nunca el nombre, el email, el WhatsApp ni el rol. La facturación y la inversión NO se escriben en el informe: se abre con un link sin clave.
- El alta pública pasa por `lib/seguridad/formulario.ts` antes de escribir: origen, tamaño, campo trampa, captcha de Cloudflare (APAGADO por ahora; se enciende cargando `NEXT_PUBLIC_TURNSTILE_SITE_KEY` y `TURNSTILE_SECRET_KEY`), y el pago. El tope por conexión (`PAGOS_MAX_HORA`, 10) está en la compra (`/api/pagos`); si no se puede controlar, no deja pasar.
- El informe va directo al cliente, sin revisión humana (2026-12-17). `sent` queda como marca opcional del equipo.
- Se cobra ANTES del formulario (`lib/pagos/`, $90.000 en `precio.ts`, Checkout Pro). Un pago se acredita SOLO con lo que contesta la API de Mercado Pago, nunca con el aviso ni con la dirección de vuelta. Variables: `MERCADOPAGO_ACCESS_TOKEN`, `MERCADOPAGO_WEBHOOK_SECRET` y, opcional, `AVISOS_A` (a quién avisar; sin ella, matias@). Cada pago acreditado le manda un mail a esa casilla (los de prueba lo dicen en el asunto; los simulados no avisan).
- La cuenta de Mercado Pago que cobra se carga en /app/pagos (desde 2026-12-29; ahí también están la compra de prueba y los últimos pagos): Access Token y clave de los avisos, comprobados contra la API de Mercado Pago al guardar, cifrados en la tabla `secretos` (`docs/migracion-lanzamiento.sql`, solo service_role) con una clave derivada de SUPABASE_SERVICE_ROLE_KEY. Nunca vuelven al browser. Sin cuenta cargada se usan MERCADOPAGO_ACCESS_TOKEN y MERCADOPAGO_WEBHOOK_SECRET (`lib/pagos/credenciales.ts`).
- La venta se abre y se cierra con el botón de /app/lanzamiento (`producto_publico` en app_settings; `lib/lanzamiento/estado.ts`). Cerrado es el estado por defecto y el de cualquier duda: la landing se ve sin indexar y sus botones llevan a /pagar, que avisa que no abrimos; /pagar y /api/pagos no venden salvo al equipo con sesión. No se puede abrir mientras algo de la lista de esa página esté en "Impide abrir" (`lib/lanzamiento/checklist.ts`); lo que la app no puede comprobar se tilda a mano.
- Compra de prueba (2026-12-29): con el ajuste `compra_prueba` prendido en /app/pagos, quien tenga sesión @qualita.studio paga `PRECIO_PRUEBA_ARS` ($10, `lib/pagos/precio.ts`) en vez del precio normal. Es un cobro real y habilita una auditoría real. El monto lo decide el servidor (`precioDeCompra`), nunca el pedido.
- Una auditoría paga que falla se relanza sola UNA vez, a los 10 minutos; si vuelve a fallar, sale un mail al equipo (`resolverFallo` en `lib/inngest/functions.ts`). Las devoluciones se hacen a mano en Mercado Pago.
- "Simular pago" (`/api/pagos/simular`): para probar sin Mercado Pago. Anda en local y, publicado, SOLO con sesión de la consola, porque la auditoría que habilita es real y cuesta plata. Esos pagos quedan con `mp_payment_id` "simulado-…".
- Recorrido de prueba sin gastar: `/pago/ejemplo` (espera del pago) → `/diagnostico?c=ejemplo` → `/analizando/ejemplo` (espera simulada, con sus variantes) → `/d/ejemplo`. Usa las pantallas reales y no escribe nada.

## Flujo del producto
0. En `/pagar` pone su email y Mercado Pago se abre en una pestaña nueva. La de la web queda en `/pago/[codigo]` ("Esperando el pago") y pasa sola al formulario cuando se acredita; la de Mercado Pago termina en `/pago/[codigo]/listo`. Además le llega el link al formulario por mail.
1. Empresa completa el form (`/diagnostico?c=<codigo>`): "Tu empresa" y "Para que el informe sea más preciso".
2. Submit → crea registros → dispara análisis en background.
3. Pantalla "analizando" con polling del status.
4. Informe público en /d/[token], con la estructura de `docs/auditoria-ejemplo.html` (ver Reglas duras). El método Qualita y la síntesis se ven completos (ya no hay plan gateado); el CTA a WhatsApp va en la lámina de cierre.
5. Consola interna (con login) para ver leads/diagnósticos y revisarlos.

## Cómo quiero trabajar
- Andá paso a paso, un archivo o feature a la vez. Explicá brevemente qué hacés y por qué.
- No reescribas lo que ya funciona sin avisar. Respetá la estructura y las convenciones existentes.
- Preguntá si algo es ambiguo en vez de asumir.
- Priorizá seguridad (claves, RLS) y no inventar datos.

## Metodología del diagnóstico (fuente de verdad del análisis)
La lógica completa del diagnóstico está en `docs/metodologia-diagnostico.md`: qué se investiga en cada canal, el análisis de arquitectura (cómo piensa la empresa vs. cómo busca el comprador), el mapa del sector, las reglas anti-invención, el scoring por canal y el Método Qualita en 6 pasos.

- Es la referencia de calidad: cualquier output del análisis debe estar a la altura de ese documento.
- El prompt real que se le pasa a la API de Claude es una versión DERIVADA y condensada de ese doc, adaptada para devolver JSON estructurado (hallazgos por canal + las secciones del informe), no un deck. Vive en `lib/analysis/prompt.ts`.
- Reglas que salen de ahí y son innegociables: no inventar cifras (inversión, impresiones, presupuestos), marcar lo no verificable como "a validar", y separar chequeos deterministas (código) de interpretación (Claude).
- Ese archivo NO se importa en el cliente ni se sirve al browser.

# Especificaciones de diseño

La identidad visual de Qualita (tipografías, paleta, componentes, tonos y antipatrones) está en `app/AGENTS.md`. Leela antes de tocar cualquier pantalla.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
