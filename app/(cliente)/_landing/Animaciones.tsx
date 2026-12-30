"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** Las entradas al bajar por la página, tal como están en el diseño. Lo que
 *  tenga `data-rv="…"` entra con esa variante cuando asoma; la línea de "Cómo
 *  funciona" se dibuja y va encendiendo cada paso. Sin JavaScript, o con el
 *  movimiento reducido, todo se ve desde el principio. */

const SALIDA = "cubic-bezier(.22,1,.36,1)";
const VAIVEN = "cubic-bezier(.45,0,.55,1)";
const nitido = { opacity: 1, filter: "blur(0px)" };
const borroso = { opacity: 0, filter: "blur(12px)" };

const VARIANTES: Record<string, Keyframe[]> = {
  sube: [
    { ...borroso, transform: "translateY(48px)" },
    { ...nitido, transform: "translateY(-8px)", offset: 0.62 },
    { ...nitido, transform: "translateY(0px)" },
  ],
  diagonal: [
    { ...borroso, transform: "translate(40px,40px)" },
    { ...nitido, transform: "translate(0px,-8px)", offset: 0.62 },
    { ...nitido, transform: "translate(0px,0px)" },
  ],
  crece: [
    { ...borroso, transform: "translateY(30px) scale(.9)" },
    { ...nitido, transform: "translateY(-6px) scale(1.02)", offset: 0.62 },
    { ...nitido, transform: "translateY(0px) scale(1)" },
  ],
  linea: [
    { opacity: 0, transform: "scaleX(0)" },
    { opacity: 1, transform: "scaleX(1)" },
  ],
  q: [
    { opacity: 0, transform: "translate(640px,-160px) rotate(36deg)" },
    { opacity: 1, transform: "translate(0px,0px) rotate(0deg)", offset: 0.4 },
    { opacity: 1, transform: "translate(0px,0px) rotate(0deg)" },
  ],
  papel: [
    { opacity: 0, transform: "translateY(160px)" },
    { opacity: 1, transform: "translateY(-14px)", offset: 0.62 },
    { opacity: 1, transform: "translateY(0px)" },
  ],
};
const LENTAS = new Set(["q", "papel"]);

export function Animaciones({ className, children }: { className: string; children: ReactNode }) {
  const raiz = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const nodo = raiz.current;
    const reducido = matchMedia("(prefers-reduced-motion: reduce)");
    if (!nodo || reducido.matches) return;

    const ocultos = new Set<HTMLElement>();
    const animaciones: Animation[] = [];
    const ocultar = (el: HTMLElement) => {
      el.style.opacity = "0";
      ocultos.add(el);
    };
    const animar = (el: HTMLElement, cuadros: Keyframe[], opciones: KeyframeAnimationOptions) => {
      el.style.opacity = "";
      ocultos.delete(el);
      animaciones.push(el.animate(cuadros, { fill: "backwards", ...opciones }));
    };

    // Si una caja tiene piezas que se animan, entran las piezas y no la caja.
    const items = [...nodo.querySelectorAll<HTMLElement>("[data-rv]")].filter((el) => !el.querySelector("[data-rv]"));

    // En el celular los pasos no llevan línea: entran como todo lo demás.
    const grupo = nodo.querySelector<HTMLElement>("[data-linea=grupo]");
    const trazo = grupo?.querySelector<HTMLElement>("[data-linea=trazo]") ?? null;
    const pasos = [...(grupo?.querySelectorAll<HTMLElement>("[data-linea=paso]") ?? [])];
    const conLinea = !!trazo && trazo.offsetWidth > 0;
    if (!conLinea) items.push(...pasos);

    items.forEach(ocultar);
    const observador = new IntersectionObserver(
      (entradas) => {
        entradas
          .filter((e) => e.isIntersecting)
          .map((e) => e.target as HTMLElement)
          .sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1))
          .forEach((el, i) => {
            observador.unobserve(el);
            const variante = el.dataset.rv && el.dataset.rv in VARIANTES ? el.dataset.rv : "sube";
            const cuadros = VARIANTES[variante].map((c, n) => ({ ...c, easing: n === 0 ? SALIDA : VAIVEN }));
            animar(el, cuadros, { duration: LENTAS.has(variante) ? 2600 : 2000, delay: Math.min(i, 8) * 140 });
          });
      },
      { rootMargin: "0px 0px -12% 0px" },
    );
    items.forEach((el) => observador.observe(el));

    const observadorLinea = new IntersectionObserver(
      (entradas) => {
        if (!trazo || !grupo || !entradas.some((e) => e.isIntersecting)) return;
        observadorLinea.disconnect();
        const TOTAL = 2600;
        const izquierda = grupo.getBoundingClientRect().left + 12;
        const ancho = trazo.offsetWidth;
        animar(trazo, [{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], {
          duration: TOTAL,
          delay: 300,
          easing: "cubic-bezier(.45,0,.3,1)",
        });
        for (const paso of pasos) {
          const punto = paso.querySelector<HTMLElement>("[data-linea=punto]");
          const x = punto ? (punto.getBoundingClientRect().left - izquierda) / ancho : 0;
          const delay = 300 + Math.max(0, Math.min(1, x)) * TOTAL * 0.92;
          animar(
            paso,
            [
              { opacity: 0, transform: "translateY(24px)", filter: "blur(8px)" },
              { ...nitido, transform: "translateY(-5px)", offset: 0.62 },
              { ...nitido, transform: "translateY(0px)" },
            ],
            { duration: 1500, delay, easing: SALIDA },
          );
          if (punto) {
            animar(punto, [{ transform: "scale(0)" }, { transform: "scale(1.35)", offset: 0.6 }, { transform: "scale(1)" }], {
              duration: 700,
              delay,
              easing: SALIDA,
            });
          }
        }
      },
      { rootMargin: "0px 0px -15% 0px" },
    );
    if (conLinea && grupo && trazo) {
      [trazo, ...pasos].forEach(ocultar);
      observadorLinea.observe(grupo);
    }

    const mostrarTodo = () => {
      observador.disconnect();
      observadorLinea.disconnect();
      animaciones.forEach((a) => a.cancel());
      ocultos.forEach((el) => (el.style.opacity = ""));
    };
    const alCambiar = () => reducido.matches && mostrarTodo();
    reducido.addEventListener("change", alCambiar);
    return () => {
      reducido.removeEventListener("change", alCambiar);
      mostrarTodo();
    };
  }, []);

  return (
    <div ref={raiz} className={className}>
      {children}
    </div>
  );
}
