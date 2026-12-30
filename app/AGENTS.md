<!-- Se carga solo al trabajar en app/. Las reglas duras y la metodología siguen en el AGENTS.md de la raíz. -->

# Especificaciones de diseño — Qualita Studio

La identidad ya está definida por el manual de marca. Respetala al pie; no inventes otra dirección visual.

## Tipografías (Google Fonts)
- **Unbounded** — títulos, números grandes y destacados. Pesos 500/600/700. Es display, geométrica, con personalidad.
- **DM Sans** — todo el cuerpo de texto, tablas, labels, botones. Pesos 400/500/600/700.
- **Mulish** — SOLO en el informe del cliente (`/d/[token]`), en todas sus láminas, porque el informe copia `docs/auditoria-ejemplo.html`. Se carga con `next/font` en `app/(cliente)/d/[token]/Laminas.tsx`; los estilos están en `informe.module.css` (láminas 16:9 fijas que escalan con el ancho; en pantallas angostas crecen con el contenido). La consola sigue en Unbounded + DM Sans.
- **Lexend** — títulos de la landing y de la compra (300/400/500), con DM Sans en el cuerpo. Se carga en `app/(cliente)/layout.tsx`.
- Dongle es SOLO para el logo; no se usa en la UI.
- Importar ambas de Google Fonts.

## Landing y compra (desde 2026-12-30)
La landing, `/pagar`, la espera del pago, el formulario, `/analizando` y los avisos siguen `docs/Diseño` (el HTML que pasó Qualita), que manda sobre lo que dice este archivo: fondo `#0D0D1F`, paneles `#14152D`/`#1B1C3A`, magenta `#C72FD4`, gradiente `270deg #FE6F61 → #B50CC4`, textos blancos al 60 y al 86 %, cuadradito magenta en los kickers. Los estilos están en módulos CSS (`_components/marca.module.css`, `_components/compra.module.css`, `_landing/landing.module.css`); las entradas al bajar, en `_landing/Animaciones.tsx` (`data-rv`). El celular es adaptación nuestra: el diseño vino solo en escritorio. El informe (`/d/…`) y la consola no cambiaron: `_components/Shell.tsx` les deja la barra clara.

## Paleta (valores exactos, no aproximar)
- `--navy: #252851` — color estructural y de texto sobre fondo claro. Base de las secciones oscuras. Es el "oscuro" de la marca (NO usar negro puro).
- `--magenta: #B50CC5` — acento principal (énfasis, datos destacados, kickers).
- `--coral: #FE6F61` — segundo acento (Infraestructura, alertas, el guion de los kickers).
- `--blanco: #FFFFFF`
- `--crema: #FFF4EC` — fondo suave alternativo para bandas de sección.
- Grises de UI derivados: bg `#f5f5fb`, borde `#eaeaf2`, texto tenue `#6b6d86`, texto muy tenue `#a0a2b6`.
- Estados: ok verde `#1f9d63`, alerta/rojo `#e0492f`, medio/ámbar `#b57400`, info/violeta-azul `#4a54c4`. Cada uno con su versión de fondo suave (~10% de opacidad).

## Gradientes
- Principal (botones, acentos): `linear-gradient(100deg, #FE6F61, #B50CC5)` (coral→magenta).
- Violeta (del manual de marca) → `linear-gradient(90deg, #d95cf5, #a915c4)`.
- Coral → `linear-gradient(90deg, #ff9084, #FE6F61)`.
- Oscuro/degradé de marca: `linear-gradient(125deg, #B50CC5, #252851)` (magenta→navy).
- Usarlos con moderación, sin tapar la legibilidad.

## Recursos de marca (firma visual)
- El **asterisco** `*` (en Unbounded) como elemento recurrente en heros y CTAs.
- **Auras**: orbes de gradiente desenfocados (blur ~90px, baja opacidad) magenta/coral sobre fondos navy oscuros.
- **Kicker con guion**: etiqueta en mayúscula + letter-spacing, precedida de una rayita coral de ~20px (eyebrow editorial).
- Tarjetas **glass** (fondo blanco translúcido + blur) sobre fondos oscuros.

## Sistema de UI
- Radio de bordes: ~14–16px en tarjetas, ~10–12px en inputs/botones.
- Sombras suaves y sutiles (no marcadas): `0 1px 2px rgba(37,40,81,.04), 0 6px 18px rgba(37,40,81,.05)`. Elevación un poco mayor en hover.
- Botones: primario = gradiente coral→magenta, texto blanco, pill/redondeado. Secundario = fondo blanco, borde gris, texto navy.
- Kickers en mayúscula, `letter-spacing: .2em`, color magenta (o coral sobre oscuro).
- Jerarquía: kicker → título grande en Unbounded → cuerpo corto en DM Sans. Mucho aire.
- Respetar `prefers-reduced-motion`.

## Antipatrones (evitar "look de IA genérico")
- Nada de emojis como iconos (usar SVG).
- Nada de texto en gradiente tipo plantilla (usar color sólido o un resaltador coral detrás de una palabra clave).
- No llenar todo de tarjetas iguales con sombra fuerte; variar ritmo y usar bandas de color intencionales.
- No usar negro puro (#000): el oscuro es siempre `#252851` o `#0e0f1e/#111327` para fondos.
- Evitar la "dona de score" genérica; preferir escalas/barras con contexto.

## Dos vistas, dos tonos
- **Vista empresa (cliente):** la landing y el form, cálidos, guiados, en "vos" argentino. El informe, en cambio, sigue el tono de `docs/auditoria-ejemplo.html`: tercera persona, nombrando a la empresa, como un informe que se presenta en una reunión; portada con la tesis y la tarjeta glass de score, y la escala de 5 puntos por canal (nada de donas).
- **Vista Qualita (consola):** más densa y sobria, tipo SaaS. Sidebar navy, workspace claro, tablas, pills de estado, drawers. Acá sí puede ser más técnica (checklists ✕/!/✓ por vertical).

## Estados y colores semánticos (diagnóstico)
- Estado de canal: "Activo" (verde), "Parcial" (ámbar/magenta), "Ausente" (gris), "Fallas críticas" (rojo).
- Nivel de madurez general: Inicial (0–39, rojo), En desarrollo (40–64, ámbar), Sólido (65–100, verde).
- Estado de lead (consola): nuevo (info), contactado (ámbar), en conversación (magenta), cliente (verde), descartado (gris).
## Referencia
Tengo un mockup HTML funcional en la carpeta /design (el archivo real es `qualita-boceto.html`) con la identidad aplicada: form, dashboard, tabla de leads, drawer y detalle con tabs. Úsalo como fuente de verdad de tokens, componentes y microcopy en vez de inventar.

**Excepción: el informe del cliente.** Su estructura, su tono y su diseño salen de `docs/auditoria-ejemplo.html` (desde 2026-09-21), no del mockup ni del PDF de Audifarm: el HTML manda qué láminas hay, en qué orden, qué conclusiones cierran cada una y cómo se ven. Sumas: la tarjeta de puntaje en la portada y, desde 2026-12-17, un tratamiento gráfico más sobrio que el del ejemplo: trazos finos, líneas en vez de cajas llenas, cifras grandes en peso 300 y un solo acento por lámina (magenta sobre blanco o coral sobre navy = la empresa; gris = el resto; coral punteado = lo que falta).
