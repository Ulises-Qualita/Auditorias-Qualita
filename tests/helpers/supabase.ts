import { vi } from "vitest";

/** Un cliente de Supabase falso, suficiente para los route handlers y las
 *  actions: cada tabla devuelve lo que se le configure, y cualquier cadena de
 *  métodos (insert/select/eq/single/…) termina en ese resultado. */

export type Resultado = { data?: unknown; error?: unknown; count?: number | null };

export function supabaseFalso(porTabla: Record<string, Resultado | (() => Resultado)> = {}) {
  const llamadas: { tabla: string; metodo: string; args: unknown[] }[] = [];

  const cadena = (tabla: string): unknown => {
    const config = porTabla[tabla];
    const resultado = () => {
      const r = typeof config === "function" ? config() : config;
      return { data: r?.data ?? null, error: r?.error ?? null, count: r?.count ?? null };
    };
    const proxy: unknown = new Proxy(
      {},
      {
        get(_t, metodo: string) {
          // `await` sobre la cadena: se comporta como la promesa del query builder.
          if (metodo === "then") {
            return (ok: (v: unknown) => unknown, mal: (e: unknown) => unknown) =>
              Promise.resolve(resultado()).then(ok, mal);
          }
          return (...args: unknown[]) => {
            llamadas.push({ tabla, metodo, args });
            return proxy;
          };
        },
      },
    );
    return proxy;
  };

  return {
    llamadas,
    from: vi.fn((tabla: string) => cadena(tabla)),
    rpc: vi.fn(async (): Promise<{ data: unknown; error: unknown }> => ({ data: null, error: null })),
  };
}
