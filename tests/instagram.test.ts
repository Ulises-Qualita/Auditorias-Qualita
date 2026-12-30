import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { avisoDeInstagram, consultarInstagram, ritmo } from "@/lib/analysis/collectors/instagram";
import { armarBloque, completarInstagram, enCorto, hayQueLeerMarca, interpretar } from "@/lib/analysis/marca";
import { normalizarRed, usuarioInstagram } from "@/lib/diagnostico/validacion";

const DIA = 86_400_000;
const hace = (dias: number) => new Date(Date.now() - dias * DIA).toISOString();
const FOTO = "https://scontent.cdninstagram.com/a.jpg";
const post = (dias: number, extra = {}) => ({ type: "Image", caption: "Obra", timestamp: hace(dias), likesCount: 5, commentsCount: 1, displayUrl: FOTO, ...extra });

let perfil: unknown;
let estado = 201;
beforeEach(async () => {
  vi.stubEnv("APIFY_TOKEN", "t");
  estado = 201;
  const jpg = await sharp({ create: { width: 40, height: 50, channels: 3, background: "#b50cc5" } }).jpeg().toBuffer();
  vi.stubGlobal("fetch", vi.fn(async (url: string | URL) =>
    String(url).includes("api.apify.com")
      ? new Response(JSON.stringify(perfil), { status: estado })
      : new Response(new Uint8Array(jpg)),
  ));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("el campo Instagram", () => {
  it.each(["acme", "@Acme", "instagram.com/acme", "https://www.instagram.com/acme/?hl=es", "https://m.instagram.com/acme"])("%s es un perfil", (v) => {
    expect(normalizarRed(v)).toBe("@acme");
  });
  it.each(["", "https://facebook.com/acme", "facebook.com/acme", "https://instagram.com/p/Cxyz", "https://acme.com.ar", "dos palabras", "a..b"])("%s no", (v) => {
    expect(usuarioInstagram(v)).toBeNull();
  });
});

describe("consultarInstagram", () => {
  it("ordena por fecha, no toma los me gusta ocultos como número y achica las imágenes", async () => {
    perfil = [{ username: "acme", followersCount: 1200, followsCount: 80, postsCount: 40, latestPosts: [post(400), post(2, { likesCount: -1, type: "Sidecar" }), post(10)] }];
    const r = (await consultarInstagram("@acme"))!;
    expect(r.facts).toMatchObject({ estado: "visto", seguidores: 1200, seguidos: 80, ritmo: { ultimos30: 2, esMinimo: false, diasDesdeUltima: 2 } });
    expect(r.facts.posts.map((p) => [p.tipo, p.meGusta])).toEqual([["carrusel", null], ["imagen", 5], ["imagen", 5]]);
    expect(r.imagenes.posts[0]?.mini).toMatch(/^data:image\/webp;base64,/);
    expect(hayQueLeerMarca(r)).toBe(true);
  });

  it("los links al servidor de un proveedor de internet se piden al general", async () => {
    perfil = [{ username: "acme", followersCount: 1, latestPosts: [1, 2, 3].map((d) => post(d, { displayUrl: "https://instagram.fcps3-1.fna.fbcdn.net/v/a.jpg?oh=1" })) }];
    const normal = vi.mocked(fetch).getMockImplementation()!;
    vi.mocked(fetch).mockImplementation(async (url, init) => {
      if (String(url).includes(".fna.")) throw new Error("no contesta");
      return normal(url, init);
    });
    const r = (await consultarInstagram("acme"))!;
    expect(hayQueLeerMarca(r)).toBe(true);
    expect(avisoDeInstagram(r)).toEqual([]);
    expect(avisoDeInstagram({ ...r, imagenes: { avatar: null, posts: [null, null, null] } })[0]).toContain("no se pudieron ver");
  });

  it("no baja imágenes de un host que no es de Instagram", async () => {
    perfil = [{ username: "acme", followersCount: 1, latestPosts: [post(1, { displayUrl: "http://169.254.169.254/x" }), post(2, { displayUrl: "https://cdninstagram.com.malo.com/x" })] }];
    expect((await consultarInstagram("acme"))!.imagenes.posts).toEqual([null, null]);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("cuenta inexistente, privada o sin cupo: no tira y no hay láminas", async () => {
    perfil = [{ error: "not_found" }];
    const inexistente = await consultarInstagram("acme");
    expect(inexistente!.facts.estado).toBe("sin_resultados");
    perfil = [{ username: "acme", followersCount: 9, private: true, latestPosts: [] }];
    const privada = await consultarInstagram("acme");
    expect(privada!.facts.privado).toBe(true);
    estado = 402;
    const sinCupo = await consultarInstagram("acme");
    expect(sinCupo!.facts).toMatchObject({ estado: "no_consultado", motivo: "sin_cupo", seguidores: null });
    for (const r of [inexistente, privada, sinCupo, null]) expect(hayQueLeerMarca(r)).toBe(false);
  });

  it("una red vieja que no es Instagram no se consulta", async () => {
    expect(await consultarInstagram("https://facebook.com/acme")).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });
});

const lectura = {
  marca: { titulo: "t", aspectos: ["mensaje", "imagen", "voz"].map((aspecto) => ({ aspecto, estado: "coincide", lectura: "l" })), conclusion: "c" },
  instagram: { titulo: "t", temas: [{ nombre: "Saludos", publicaciones: [1] }, { nombre: "Obras", publicaciones: [1, 2, 2, 3, 99] }], funciona: ["a"], cambiar: ["b", "c"], conclusion: "c" },
};

it("los temas los cuenta el código: sin repetidas ni publicaciones que no existen", async () => {
  perfil = [{ username: "acme", followersCount: 1, latestPosts: [post(1), post(2), post(3)] }];
  const instagram = (await consultarInstagram("acme"))!;
  const leido = interpretar("```json\n" + JSON.stringify(lectura) + "\n```");
  if (!leido.ok) throw new Error(leido.error);
  const bloque = armarBloque(leido.salida, { instagram, captura: null });
  expect(bloque.instagram.temas).toEqual([{ nombre: "Obras", cantidad: 2 }, { nombre: "Saludos", cantidad: 1 }]);
  expect(bloque.miniaturas).toHaveLength(3);
});

it("una respuesta incompleta se rechaza con el motivo", () => {
  expect(interpretar("no pude")).toMatchObject({ ok: false });
  expect(interpretar(JSON.stringify({ ...lectura, marca: undefined }))).toMatchObject({ ok: false, error: expect.stringContaining("marca") });
});

it("los seguidores del informe los pone el código, y sin perfil visto no toca nada", () => {
  const facts = { estado: "visto", seguidores: 35093, fuente: "https://www.instagram.com/acme/" } as never;
  const salida = { redes: [{ red: "Instagram", seguidores: "30K" }, { red: "Facebook" }], sector: { propio: { instagram: "30K" } } } as never;
  const r = completarInstagram(salida, facts);
  expect(r.redes?.map((x) => x.seguidores)).toEqual(["35,1K", undefined]);
  expect(r.sector?.propio.instagram).toBe("35,1K");
  expect(completarInstagram(salida, null)).toBe(salida);
  expect([950, 9400, 41000, 1_200_000].map(enCorto)).toEqual(["950", "9.400", "41K", "1,2M"]);
});

it("ritmo: si las 12 son del último mes, es un piso", () => {
  const ahora = Date.now();
  expect(ritmo(Array.from({ length: 12 }, (_, i) => ahora - i * DIA), ahora)).toMatchObject({ ultimos30: 12, esMinimo: true });
  expect(ritmo([], ahora)).toBeNull();
});
