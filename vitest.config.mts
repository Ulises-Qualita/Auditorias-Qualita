import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/** Tests de errores. Corren en Node, sin red ni base: Supabase, Inngest y
 *  fetch se reemplazan en cada archivo con vi.mock / vi.stubGlobal. */
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./", import.meta.url)),
      // `server-only` tira si lo importa algo que no es un Server Component;
      // en los tests todo es "servidor", así que alcanza con un módulo vacío.
      "server-only": fileURLToPath(new URL("./tests/stubs/server-only.ts", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    restoreMocks: true,
    unstubGlobals: true,
    unstubEnvs: true,
  },
});
