import "server-only";
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";

/** Cifrado de las claves que se cargan desde la consola (tabla `secretos`).
 *
 *  La clave de cifrado se deriva de SUPABASE_SERVICE_ROLE_KEY: es la misma en
 *  local y publicado (es el mismo proyecto de Supabase) y no suma otra
 *  variable que alguien se olvide de copiar. Quien tenga solo una copia de la
 *  base no puede leer las claves. Si se rota la service role key, lo guardado
 *  deja de poder leerse y hay que volver a cargarlo (la consola lo avisa). */

const VERSION = "v1";

function claveDeCifrado(): Buffer {
  const base = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!base) throw new Error("Falta SUPABASE_SERVICE_ROLE_KEY");
  return Buffer.from(hkdfSync("sha256", base, "qualita-secretos", "secretos-v1", 32));
}

/** AES-256-GCM: "v1.<iv>.<tag>.<texto>", en base64url. */
export function cifrar(texto: string): string {
  const iv = randomBytes(12);
  const cifrador = createCipheriv("aes-256-gcm", claveDeCifrado(), iv);
  const cuerpo = Buffer.concat([cifrador.update(texto, "utf8"), cifrador.final()]);
  return [VERSION, iv, cifrador.getAuthTag(), cuerpo].map((p) => (typeof p === "string" ? p : p.toString("base64url"))).join(".");
}

/** null si no se puede leer (otra clave, texto tocado): nunca tira. */
export function descifrar(guardado: string): string | null {
  const [version, iv, tag, cuerpo] = guardado.split(".");
  if (version !== VERSION || !iv || !tag || cuerpo === undefined) return null;
  try {
    const descifrador = createDecipheriv("aes-256-gcm", claveDeCifrado(), Buffer.from(iv, "base64url"));
    descifrador.setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([descifrador.update(Buffer.from(cuerpo, "base64url")), descifrador.final()]).toString("utf8");
  } catch {
    return null;
  }
}
