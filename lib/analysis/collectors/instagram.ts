import "server-only";
import sharp from "sharp";

import { usuarioInstagram } from "@/lib/diagnostico/validacion";
import { apify, fallo, type Base } from "./mercado";

/** El Instagram de la empresa: su perfil público y las últimas publicaciones,
 *  con Apify (USD 0,0023 por perfil). Los hechos van a `facts.instagram`; las
 *  imágenes van aparte, porque el informe y la lectura de marca (marca.ts) las
 *  necesitan y los links de Instagram vencen a los pocos días. */

export const INSTAGRAM_VERSION = "instagram-1.1.0";

const ACTOR = "apify~instagram-profile-scraper";
const MAX_POSTS = 12;
const DIA = 86_400_000;

export type PostInstagram = {
  fecha: string;
  tipo: "imagen" | "carrusel" | "video";
  texto: string;
  /** null = la cuenta los oculta. No es un cero. */
  meGusta: number | null;
  comentarios: number | null;
};

export type InstagramFacts = Base & {
  usuario: string;
  consultadoEn: string;
  nombre: string | null;
  bio: string | null;
  link: string | null;
  seguidores: number | null;
  /** A cuántas cuentas sigue. Desde instagram-1.1.0. */
  seguidos?: number | null;
  /** Todas las que tiene la cuenta, no solo las leídas. */
  publicaciones: number | null;
  privado: boolean;
  /** Las últimas, de la más nueva a la más vieja. */
  posts: PostInstagram[];
  ritmo: { ultimos30: number; esMinimo: boolean; diasDesdeUltima: number } | null;
};

export type InstagramMedido = {
  facts: InstagramFacts;
  /** Data URLs, en el orden de `facts.posts`. null = esa no se pudo bajar.
   *  `grande` es para la lectura de marca; `mini`, para el informe. */
  imagenes: { avatar: string | null; posts: Array<{ grande: string; mini: string } | null> };
};

type PerfilApify = {
  username?: string;
  fullName?: string;
  biography?: string;
  externalUrl?: string;
  followersCount?: number;
  followsCount?: number;
  postsCount?: number;
  private?: boolean;
  profilePicUrl?: string;
  latestPosts?: Array<{
    type?: string;
    caption?: string;
    timestamp?: string;
    likesCount?: number;
    commentsCount?: number;
    displayUrl?: string;
  }>;
};

/** Nunca tira. null = lo cargado no es un usuario de Instagram. */
export async function consultarInstagram(cargado: string): Promise<InstagramMedido | null> {
  const usuario = usuarioInstagram(cargado);
  if (!usuario) return null;
  const vacio: InstagramFacts = {
    estado: "sin_resultados",
    motivo: null,
    fuente: `https://www.instagram.com/${usuario}/`,
    usuario,
    consultadoEn: new Date().toISOString(),
    nombre: null,
    bio: null,
    link: null,
    seguidores: null,
    publicaciones: null,
    privado: false,
    posts: [],
    ritmo: null,
  };
  const sinImagenes = { avatar: null, posts: [] };

  try {
    const [perfil] = await apify<PerfilApify>({ usernames: [usuario] }, ACTOR);
    // Una cuenta que no existe vuelve sin datos, o con un campo de error.
    if (!perfil || perfil.username?.toLowerCase() !== usuario || typeof perfil.followersCount !== "number") {
      return { facts: vacio, imagenes: sinImagenes };
    }
    const crudos = (perfil.private ? [] : (perfil.latestPosts ?? []))
      .filter((p) => !Number.isNaN(Date.parse(p.timestamp ?? "")))
      // Las fijadas vienen primero aunque sean viejas.
      .sort((a, b) => Date.parse(b.timestamp!) - Date.parse(a.timestamp!))
      .slice(0, MAX_POSTS);
    const facts: InstagramFacts = {
      ...vacio,
      estado: "visto",
      nombre: perfil.fullName?.trim() || null,
      bio: perfil.biography?.trim() || null,
      link: perfil.externalUrl ?? null,
      seguidores: perfil.followersCount,
      seguidos: perfil.followsCount ?? null,
      publicaciones: perfil.postsCount ?? null,
      privado: perfil.private === true,
      posts: crudos.map((p) => ({
        fecha: new Date(p.timestamp!).toISOString(),
        tipo: p.type === "Sidecar" ? "carrusel" : p.type === "Video" ? "video" : "imagen",
        texto: (p.caption ?? "").trim().slice(0, 280),
        meGusta: conteo(p.likesCount),
        comentarios: conteo(p.commentsCount),
      })),
      ritmo: ritmo(crudos.map((p) => Date.parse(p.timestamp!)), Date.now()),
    };
    const [avatar, ...posts] = await Promise.all([
      imagen(perfil.profilePicUrl).then((b) => (b ? reducir(b, 160, 160) : null)),
      ...crudos.map(async (p) => {
        const bytes = await imagen(p.displayUrl);
        if (!bytes) return null;
        const [grande, mini] = await Promise.all([reducir(bytes, 512), reducir(bytes, 220, 275)]);
        return grande && mini ? { grande, mini } : null;
      }),
    ]);
    return { facts, imagenes: { avatar, posts } };
  } catch (error) {
    return { facts: { ...vacio, ...fallo(error), fuente: null }, imagenes: sinImagenes };
  }
}

/** Instagram manda -1 cuando la cuenta oculta los me gusta. */
const conteo = (n: number | undefined) => (typeof n === "number" && n >= 0 ? n : null);

/** Cuánto publica. `esMinimo`: las leídas son todas del último mes, así que
 *  puede haber más. */
export function ritmo(fechas: number[], ahora: number): InstagramFacts["ritmo"] {
  if (fechas.length === 0) return null;
  const ultimos30 = fechas.filter((f) => ahora - f <= 30 * DIA).length;
  return {
    ultimos30,
    esMinimo: ultimos30 === MAX_POSTS,
    diasDesdeUltima: Math.max(0, Math.floor((ahora - Math.max(...fechas)) / DIA)),
  };
}

/** El servidor general de Instagram. A veces los links vienen apuntando a uno
 *  instalado en un proveedor de internet (instagram.xxx.fna.fbcdn.net), que no
 *  contesta desde afuera; el mismo link anda en el general. */
const CDN_GENERAL = "scontent.cdninstagram.com";

/** Solo del CDN de Instagram: la dirección viene de afuera. */
async function imagen(url: string | undefined): Promise<Buffer | null> {
  if (!url || !URL.canParse(url)) return null;
  const original = new URL(url);
  if (original.protocol !== "https:" || !/\.(cdninstagram\.com|fbcdn\.net)$/.test(original.hostname)) return null;
  const general = new URL(url);
  general.hostname = CDN_GENERAL;
  return (await bajar(general)) ?? (original.hostname === CDN_GENERAL ? null : bajar(original));
}

async function bajar(destino: URL): Promise<Buffer | null> {
  try {
    const r = await fetch(destino, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(15_000) });
    if (!r.ok || Number(r.headers.get("content-length") ?? 0) > 8_000_000) return null;
    return Buffer.from(await r.arrayBuffer());
  } catch {
    return null;
  }
}

async function reducir(bytes: Buffer, ancho: number, alto?: number): Promise<string | null> {
  try {
    const salida = await sharp(bytes)
      .resize(ancho, alto, { fit: alto ? "cover" : "inside", withoutEnlargement: !alto })
      .webp({ quality: 70 })
      .toBuffer();
    return `data:image/webp;base64,${salida.toString("base64")}`;
  } catch {
    return null;
  }
}

/** Lo que quedó sin ver, en palabras del informe. */
export function avisoDeInstagram({ facts, imagenes }: InstagramMedido): string[] {
  if (facts.estado === "no_consultado") {
    return ["Instagram: no se pudo consultar el perfil en esta corrida. Queda a validar."];
  }
  if (facts.estado === "sin_resultados") return [`Instagram: no encontramos el perfil @${facts.usuario}. Queda a validar.`];
  if (facts.privado) return [`Instagram: la cuenta @${facts.usuario} es privada, no se ven sus publicaciones.`];
  if (facts.posts.length > 0 && !imagenes.posts.some(Boolean)) {
    console.warn(`[instagram] no se pudo bajar ninguna imagen de @${facts.usuario}: el informe sale sin sus láminas`);
    return ["Instagram: no se pudieron ver las imágenes de las publicaciones en esta corrida. Queda a validar."];
  }
  return [];
}
