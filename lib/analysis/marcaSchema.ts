import { z } from "zod";

/** Los contratos de las láminas "Marca" e "Instagram" (marca.ts). Aparte y sin
 *  imports de servidor: el de lectura lo usa también el informe. */

/** El mismo margen que las demás láminas (TOLERANCIA_TOPES en schema.ts). */
const texto = (maximo: number) => z.string().min(1).max(Math.ceil(maximo * 1.3));

const marca = z.object({
  titulo: texto(100),
  aspectos: z
    .array(
      z.object({
        aspecto: z.enum(["mensaje", "imagen", "voz"]),
        estado: z.enum(["coincide", "a_medias", "no_coincide", "a_validar"]),
        lectura: texto(170),
      }),
    )
    .length(3),
  conclusion: texto(200),
});

const devolucion = {
  titulo: texto(100),
  funciona: z.array(texto(110)).min(1).max(2),
  cambiar: z.array(texto(120)).min(2).max(3),
  conclusion: texto(200),
};

/** Lo que devuelve el modelo. */
export const lecturaMarca = z.object({
  marca,
  instagram: z.object({
    ...devolucion,
    temas: z.array(z.object({ nombre: texto(26), publicaciones: z.array(z.number().int()).max(20) })).min(1).max(5),
  }),
});

const imagen = z.string().startsWith("data:image/");

/** Lo que se guarda en `results.marca`. */
export const bloqueMarca = z.object({
  marca,
  instagram: z.object({
    ...devolucion,
    temas: z.array(z.object({ nombre: z.string(), cantidad: z.number() })),
  }),
  perfil: z.object({ usuario: z.string(), nombre: z.string().nullable(), bio: z.string().nullable(), avatar: imagen.nullable() }),
  /** La home en celular, tal como la vio PageSpeed. */
  captura: imagen.nullable(),
  miniaturas: z.array(imagen).max(12),
  /** Cuántas publicaciones se miraron. */
  leidas: z.number(),
  ritmo: z.object({ ultimos30: z.number(), esMinimo: z.boolean(), diasDesdeUltima: z.number() }).nullable(),
});

export type BloqueMarca = z.infer<typeof bloqueMarca>;
