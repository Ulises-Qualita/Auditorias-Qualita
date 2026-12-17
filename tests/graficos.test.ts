import { describe, expect, it } from "vitest";
import { conteoBusquedas, leerDestinos, quienesOcupan } from "@/app/(cliente)/d/[token]/Graficos";
import { extraerHechos } from "@/lib/diagnostico/hechos";

type Rankings = Parameters<typeof conteoBusquedas>[0];
const busqueda = (aparece: string, ocupan: string[] = []) => ({ keyword: "k", aparece, ocupan });
const lista = (...filas: object[]) => filas as unknown as Rankings;

describe("búsquedas", () => {
  it("lo no concluyente no cuenta ni a favor ni en contra", () => {
    expect(conteoBusquedas(lista(busqueda("si"), busqueda("no"), busqueda("no_concluyente")))).toEqual({
      aparece: 1,
      total: 2,
    });
  });

  it("quién ocupa: una vez por búsqueda, sin distinguir mayúsculas, y solo los que se repiten", () => {
    const r = lista(
      busqueda("no", ["Zonaprop", "zonaprop", "Uno"]),
      busqueda("no", ["ZONAPROP", "Dos"]),
    );
    expect(quienesOcupan(r)).toEqual([{ nombre: expect.stringMatching(/^zonaprop$/i), valor: "2" }]);
  });
});

describe("leerDestinos", () => {
  it("lee los textos que escribe el código", () => {
    const r = leerDestinos(["Abv: 8 de 10 revisados → WhatsApp", "Abv: 2 de 10 revisados → abv.com.ar"]);
    expect(r).toEqual([
      { nombre: "Abv", total: 10, partes: [{ destino: "WhatsApp", n: 8 }, { destino: "abv.com.ar", n: 2 }] },
    ]);
  });

  it("con otro texto, o si los números no cierran, no dibuja nada", () => {
    expect(leerDestinos([])).toBeNull();
    expect(leerDestinos(["La mayoría va a WhatsApp"])).toBeNull();
    expect(leerDestinos(["A: 8 de 10 revisados → x", "A: 5 de 10 revisados → y"])).toBeNull();
  });
});

describe("hechos para los gráficos", () => {
  const sitio = (dominio: string, relacion: string, cambios: object = {}) => ({
    dominio, relacion, abierto: true, ga4: [], ga4EnTagManager: [], gtm: [], ads: [], pixeles: [],
    pixelesEnTagManager: [], whatsapp: [], tagManagerSinLeer: false, paginas: [], ...cambios,
  });
  const hechos = (dominios: object[]) =>
    extraerHechos({
      facts: {
        recorrido: {
          paginasLeidas: 6,
          cortado: false,
          enlacesRotos: [],
          patrones: { sinH1: 0, sinDescripcion: 0 },
          dominios,
          medicion: {
            sitiosComparados: 2, ga4Separadas: true, pixelesSeparados: false,
            ga4Distintas: 2, pixelesDistintos: 0, whatsappDistintos: 1,
          },
        },
      },
    });

  it("el mapa va sin ids, con la cuenta común primero y el número con y sin 9 como uno", () => {
    const h = hechos([
      sitio("acme.com", "principal", { ga4: ["G-SOLO1", "G-COMUN"], whatsapp: ["5491100000000"] }),
      sitio("uno.com", "mismo_sistema", { ga4: ["G-COMUN"], whatsapp: ["541100000000"] }),
      sitio("ajeno.com", "solo_enlazado", { ga4: ["G-AJENA"] }),
    ]);
    expect(h?.sitios?.cuentas.analytics).toEqual([[true, true], [true, false]]);
    expect(h?.sitios?.cuentas.whatsapp).toEqual([[true, true]]);
    expect(JSON.stringify(h)).not.toMatch(/G-|1100000000/);
  });

  it("páginas: cuenta las del sitio principal, y con pocas no dice nada", () => {
    const pagina = (descripcion: string | null, h1Total: number) => ({ url: "https://acme.com/x", descripcion, h1Total });
    const seis = [pagina(null, 0), pagina(null, 1), pagina("d", 1), pagina("d", 1), pagina("d", 1), pagina("d", 1)];
    expect(hechos([sitio("acme.com", "principal", { paginas: seis })])?.paginas).toEqual({
      leidas: 6, sinDescripcion: 2, sinH1: 1,
    });
    expect(hechos([sitio("acme.com", "principal", { paginas: seis.slice(0, 5) })])?.paginas).toBeNull();
  });
});
