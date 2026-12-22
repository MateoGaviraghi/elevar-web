"use client";

/* «Cuatro formas de capacitarte» (inicio): mosaico de color. Referencia Rodeo Film; elegido por Mateo
 * el 2026-12-22 («me gustó este de los colores») entre seis prototipos. Una foto por modalidad, teñida
 * con un color de la marca; al abrirla vuelve a sus colores.
 *
 * Todo sale de un punto: el cruce de los cortes. Cada foto es una ventana girada con esquina en el
 * cruce y su contenido va contra-girado: solo se mueve `transform` y las cuatro siempre quedan
 * pegadas. Las fotos teñidas son archivos (/assets/formas/*-color.webp): teñirlas en vivo congelaba
 * la pantalla al abrir. */

import { useEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import Image from "next/image";
import Link from "next/link";
import { gsap, prefersReducedMotion, useGSAP } from "@/lib/gsap";
import { Container } from "@/components/ui/container";
import { pegar } from "@/lib/texto";

export interface FormaCurso {
  code: string;
  title: string;
  slug: string;
  /** "23 OCT" en las modalidades con fecha; si no, el precio ("$ 50.000" / "Gratis"). */
  meta: string;
}

export interface Forma {
  slug: string;
  title: string;
  short: string;
  desc: string;
  count: number;
  picks: FormaCurso[];
  /** Texto cuando la modalidad todavía no tiene cursos para mostrar. */
  note: string | null;
  /** Nombre del archivo en /assets/formas: `<foto>.webp` y `<foto>-color.webp`. */
  foto: string;
  /** Punto de la foto que no se puede cortar. */
  foco: string;
}

/** Color de la letra sobre cada foto teñida; la cuarta es clara. */
const LETRA = ["text-neutral-0", "text-neutral-0", "text-neutral-0", "text-ink-900"];
const SUAVE = "power3.out";

function Flecha({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={`h-4 w-4 shrink-0 ${className}`}>
      <path d="M4 12h15M13 6l6 6-6 6" />
    </svg>
  );
}

/** Cuántos cursos hay, o el aviso. Sin ninguno de los dos guarda el renglón: el texto de abajo cuenta con ese alto. */
function Cuantos({ item, className }: { item: Forma; className: string }) {
  return <p className={className}>{item.count > 0 ? `${item.count} ${item.count === 1 ? "curso" : "cursos"}` : item.note ?? "\u00a0"}</p>;
}

/** Los tres cursos de la modalidad (o el aviso de que todavía no hay) y el link a la lista. */
function Cursos({ item }: { item: Forma }) {
  if (item.picks.length === 0) return item.note ? <p className="fm-abre text-balance border-t border-neutral-0/30 pt-4 text-base">{item.note}</p> : null;
  return (
    <ul className="border-t border-neutral-0/30">
      {item.picks.map((c) => (
        <li key={c.slug} className="fm-abre border-b border-neutral-0/30">
          <Link href={`/cursos/${c.slug}`} className="grid min-h-11 grid-cols-[3.25rem_minmax(0,1fr)_auto] items-center gap-3 text-sm underline-offset-4 hover:underline">
            <span className="font-semibold">{c.code}</span>
            <span className="truncate">{c.title}</span>
            <span className="whitespace-nowrap">{c.meta}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function Ver({ href, children, className }: { href: string; children: string; className: string }) {
  return (
    <Link href={href} className={`group/ver inline-flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap text-sm font-semibold ${className}`}>
      {children}
      <Flecha className="transition-transform duration-500 group-hover/ver:translate-x-1" />
    </Link>
  );
}
const verModalidad = (m: Forma) => (m.count > 1 ? `Ver los ${m.count} cursos` : m.count === 1 ? "Ver el curso" : `Ver ${m.short}`);

/** Foto natural y, encima, la teñida: al abrir se apaga la teñida (solo opacidad). */
function Foto({ item, es, sizes }: { item: Forma; es: boolean; sizes: string }) {
  const comun = { alt: "", fill: true, sizes, style: { objectPosition: item.foco } } as const;
  return (
    <>
      <Image {...comun} alt="" src={`/assets/formas/${item.foto}.webp`} className="object-cover" />
      <Image {...comun} alt="" src={`/assets/formas/${item.foto}-color.webp`} className={`fm-luz object-cover transition-opacity duration-700 ${es ? "opacity-0" : "opacity-100"}`} />
    </>
  );
}

/** Lo que oscurece la foto abierta, detrás del texto. */
const SOMBRA =
  "fm-luz absolute -inset-1 bg-gradient-to-b from-ink-900/90 via-ink-900/75 via-55% to-ink-900/15 transition-opacity duration-700 [@media(max-height:800px)]:via-ink-900/80 [@media(max-height:800px)]:via-80%";
/** Capas propias solo en las fotos y con la sección cerca de la pantalla: moverse no las vuelve a dibujar.
 * El texto va sin capa: con ella se veía borroso. */
const CAPAS = "[&[data-cerca]_.fm-capa]:will-change-transform [&[data-cerca]_.fm-luz]:will-change-[opacity]";

function useCerca(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => el.toggleAttribute("data-cerca", e.isIntersecting), { rootMargin: "60% 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [ref]);
}

type Parte = "fuera" | "dentro" | "foto" | "texto";
/** Escribe las transformaciones en cada parte de cada foto (los elementos se buscan una sola vez). */
function pintor(root: HTMLElement, n: number) {
  const partes = Array.from({ length: n }, (_, i) =>
    (["fuera", "dentro", "foto", "texto"] as Parte[]).map((k) => [k, root.querySelector<HTMLElement>(`[data-${k}="${i}"]`)!] as const)
  );
  return (calcular: (i: number) => Record<Parte, string>) =>
    partes.forEach((p, i) => {
      const v = calcular(i);
      for (const [k, el] of p) el.style.transform = v[k];
    });
}

/** El contenido de la foto que se abre sube de a una línea. */
function subirTexto(root: HTMLElement, i: number) {
  gsap.fromTo(root.querySelectorAll(`[data-texto="${i}"] .fm-abre`), { y: 24, opacity: 0 }, { y: 0, opacity: 1, duration: 0.8, ease: "expo.out", stagger: 0.05, delay: 0.25, overwrite: true });
}

/* ---------- Escritorio: el cruce ---------- */

interface Cruce { x: number; y: number; a: number }
const REPOSO: Cruce = { x: 0.5, y: 0.5, a: 3.5 };
const ENTERA: Cruce = { x: 1.12, y: 1.16, a: 3.5 };
const CAJA = 1.3; // la ventana mide 130 % del mosaico, para que el giro no deje huecos

/** Las transformaciones de la foto `i` (0 arriba izq. · 1 arriba der. · 2 abajo izq. · 3 abajo der.). */
function ventana(i: number, c: Cruce): Record<Parte, string> {
  const der = i % 2 === 1;
  const abajo = i > 1;
  const px = ((c.x * 100) / CAJA).toFixed(3);
  const py = ((c.y * 100) / CAJA).toFixed(3);
  const a = c.a.toFixed(3);
  const ancho = der ? 1 - c.x : c.x;
  const alto = abajo ? 1 - c.y : c.y;
  return {
    fuera: `translate(${px}%, ${py}%) rotate(${a}deg)`,
    dentro: `rotate(${-a}deg) translate(${-px}%, ${-py}%)`,
    foto: `scale(${Math.min(1.04, Math.max(ancho + 0.05, alto + 0.14, 0.4)).toFixed(4)})`,
    texto: `translate(${der ? (c.x * 100).toFixed(3) : 0}%, ${abajo ? (c.y * 100).toFixed(3) : 0}%)`,
  };
}

function Escritorio({ items }: { items: Forma[] }) {
  const root = useRef<HTMLDivElement>(null);
  const cruce = useRef<Cruce>({ ...REPOSO });
  const pinta = useRef<ReturnType<typeof pintor> | null>(null);
  const listo = useRef(true);
  const [abierta, setAbierta] = useState<number | null>(null);
  useCerca(root);

  const pintar = () => {
    if (!root.current) return;
    pinta.current ??= pintor(root.current, items.length);
    pinta.current((i) => ventana(i, cruce.current));
  };
  const ir = (c: Cruce, duration: number) => {
    gsap.killTweensOf(cruce.current);
    gsap.to(cruce.current, { ...c, duration: prefersReducedMotion() ? 0 : duration, ease: SUAVE, onUpdate: pintar });
  };

  // Entrada: se ve una sola foto y se parte en cuatro.
  useGSAP(
    () => {
      if (prefersReducedMotion() || !root.current?.getClientRects().length) return;
      Object.assign(cruce.current, ENTERA);
      listo.current = false;
      pintar();
      const nombres = root.current.querySelectorAll(".fm-nombre");
      gsap.set(nombres, { autoAlpha: 0, y: 24 });
      gsap
        .timeline({ scrollTrigger: { trigger: root.current, start: "top 65%", once: true } })
        .to(cruce.current, { ...REPOSO, duration: 1.5, ease: "power3.inOut", onUpdate: pintar })
        .to(nombres, { autoAlpha: 1, y: 0, duration: 0.8, ease: "expo.out", stagger: 0.06 }, 0.7)
        .add(() => void (listo.current = true), 1.2);
    },
    { scope: root }
  );

  const tocar = (i: number | null) => {
    setAbierta(i);
    listo.current = true;
    if (i === null) return ir(REPOSO, 1.1);
    ir({ x: i % 2 ? 0.13 : 0.87, y: i > 1 ? 0.17 : 0.83, a: 1.2 }, 1.2);
    if (!prefersReducedMotion()) subirTexto(root.current!, i);
  };
  const asomar = (i: number | null) => {
    if (abierta !== null || !listo.current || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    ir(i === null ? REPOSO : { x: i % 2 ? 0.45 : 0.55, y: i > 1 ? 0.44 : 0.56, a: 3.5 }, 1.2);
  };
  const enfocar = (i: number) => root.current?.querySelector<HTMLElement>(`#fm-boton-${i}`)?.focus({ preventScroll: true });

  return (
    <div
      ref={root}
      className={`relative hidden h-[max(23rem,calc(80svh-11.5rem))] overflow-clip text-neutral-0 lg:block ${CAPAS}`}
      onMouseLeave={() => asomar(null)}
      onKeyDown={(e) => {
        if (e.key !== "Escape" || abierta === null) return;
        enfocar(abierta);
        tocar(null);
      }}
    >
      {/* Fondo de las juntas. Lo girado se recorta con dientes en el borde (un hilito punteado): por eso
          el fondo no llega hasta ahí y un marco de 1 px del color de la página tapa el último píxel. */}
      <div aria-hidden className="absolute inset-2 bg-ink-900" />
      {items.map((item, i) => {
        const der = i % 2 === 1;
        const abajo = i > 1;
        const v = ventana(i, REPOSO);
        const es = abierta === i;
        const chica = abierta !== null && !es;
        const origen = `${der ? 0 : 100}% ${abajo ? 0 : 100}%`;
        const caja: CSSProperties = {
          width: `${CAJA * 100}%`,
          height: `${CAJA * 100}%`,
          left: der ? 0 : `${-CAJA * 100}%`,
          top: abajo ? 0 : `${-CAJA * 100}%`,
          transformOrigin: origen,
          transform: v.fuera,
        };
        const mundo: CSSProperties = { width: `${100 / CAJA}%`, height: `${100 / CAJA}%`, left: der ? 0 : "100%", top: abajo ? 0 : "100%" };
        return (
          <div key={item.slug} data-fuera={i} className="pointer-events-none absolute overflow-clip" style={caja}>
            <div data-dentro={i} className="absolute inset-0" style={{ transformOrigin: origen, transform: v.dentro }}>
              <div className="absolute" style={mundo}>
                <div data-foto={i} className="fm-capa absolute -inset-1" style={{ transformOrigin: `${der ? 100 : 0}% ${abajo ? 100 : 0}%`, transform: v.foto }}>
                  <Foto item={item} es={es} sizes="100vw" />
                </div>
                <div className={`${SOMBRA} ${es ? "opacity-100" : "opacity-0"}`} />
                <button
                  id={`fm-boton-${i}`}
                  type="button"
                  aria-expanded={es}
                  aria-labelledby={`fm-titulo-${i}`}
                  onClick={() => tocar(es ? null : i)}
                  onMouseEnter={() => asomar(i)}
                  className="peer pointer-events-auto absolute inset-0 cursor-pointer outline-none"
                />
                <div data-texto={i} className={`absolute inset-0 transition-colors duration-500 peer-focus-visible:[&_.fm-foco]:outline ${es ? "text-neutral-0" : LETRA[i]}`} style={{ transform: v.texto }}>
                  {/* Franja: cuando otra está abierta queda el nombre corto. */}
                  <span aria-hidden className={`fm-foco absolute left-6 whitespace-nowrap font-display text-lg font-semibold outline-2 outline-offset-4 outline-current transition-opacity duration-500 ${abajo ? "top-7" : "top-5"} ${chica ? "opacity-100 delay-300" : "opacity-0"}`}>
                    {item.short}
                  </span>
                  <div className={`absolute left-0 top-0 h-[83%] w-[87%] pr-12 transition-opacity duration-300 xl:pr-16 ${der ? "pl-12 xl:pl-16" : "pl-[max(3rem,calc((100vw-80rem)/2+2rem))]"} ${abajo ? "pt-12 [@media(max-height:800px)]:pt-9" : "pt-10 [@media(max-height:800px)]:pt-7"} ${chica ? "opacity-0" : "opacity-100"}`}>
                    <div className="fm-nombre">
                      <h3 id={`fm-titulo-${i}`} className="fm-foco inline-block whitespace-nowrap font-display text-[clamp(2rem,3.1vw,3.25rem)] font-semibold leading-tight tracking-tight outline-2 outline-offset-4 outline-current">
                        {item.title}
                      </h3>
                      <Cuantos item={item} className={`text-base transition-opacity duration-300 ${es ? "opacity-0" : "opacity-100"}`} />
                    </div>
                    <div inert={!es} className={`-mt-4 grid grid-cols-[minmax(0,5fr)_minmax(0,6fr)] gap-12 transition-opacity duration-300 xl:gap-20 ${es ? "pointer-events-auto opacity-100" : "opacity-0"}`}>
                      <div>
                        <p className="fm-abre text-base leading-relaxed xl:text-lg">{item.desc}</p>
                        <Ver href={`/formacion/${item.slug}`} className="fm-abre mt-3">{verModalidad(item)}</Ver>
                      </div>
                      <div className="pt-1"><Cursos item={item} /></div>
                    </div>
                  </div>
                  <button
                    type="button"
                    inert={!es}
                    onClick={() => { enfocar(i); tocar(null); }}
                    className={`absolute right-[15%] inline-flex min-h-11 items-center gap-2 text-sm font-semibold transition-opacity duration-500 ${abajo ? "top-11" : "top-8"} ${es ? "pointer-events-auto opacity-100 delay-300" : "opacity-0"}`}
                  >
                    Cerrar
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden className="h-4 w-4"><path d="M6 6l12 12M18 6 6 18" /></svg>
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })}
      <div aria-hidden className="pointer-events-none absolute inset-0 border border-neutral-50" />
    </div>
  );
}

/* ---------- Celular y tableta: cuatro franjas; cada una tapa a la anterior ---------- */

const GIRO_ABIERTA = 1.2;
const ALTO_CAJA = 1.25;
interface Topes { t1: number; t2: number; t3: number; a: number }
const FRANJAS: Topes = { t1: 0.25, t2: 0.5, t3: 0.75, a: 3.5 };

function franja(i: number, { t1, t2, t3, a }: Topes): Record<Parte, string> {
  const t = [0, t1, t2, t3, 1];
  const alto = t[i + 1] - t[i];
  const p = (((i === 0 ? -0.15 : t[i]) * 100) / ALTO_CAJA).toFixed(3);
  const g = a.toFixed(3);
  return {
    fuera: `translateY(${p}%) rotate(${g}deg)`,
    dentro: `rotate(${-g}deg) translateY(${-p}%)`,
    // La foto mide todo el alto; su centro va al centro de la franja.
    foto: `translateY(${(Math.min(t[i], t[i] + alto / 2 - 0.5) * 100).toFixed(3)}%)`,
    texto: `translateY(${(t[i] * 100).toFixed(3)}%)`,
  };
}

function Celular({ items }: { items: Forma[] }) {
  const root = useRef<HTMLDivElement>(null);
  const topes = useRef<Topes>({ ...FRANJAS });
  const pinta = useRef<ReturnType<typeof pintor> | null>(null);
  const [abierta, setAbierta] = useState<number | null>(null);
  useCerca(root);

  const pintar = () => {
    if (!root.current) return;
    pinta.current ??= pintor(root.current, items.length);
    pinta.current((i) => franja(i, topes.current));
  };

  useGSAP(
    () => {
      if (prefersReducedMotion() || !root.current?.getClientRects().length) return;
      Object.assign(topes.current, { t1: 0.76, t2: 0.88, t3: 1 });
      pintar();
      gsap.to(topes.current, { ...FRANJAS, duration: 1.3, ease: "expo.out", onUpdate: pintar, scrollTrigger: { trigger: root.current, start: "top 75%", once: true } });
    },
    { scope: root }
  );

  const tocar = (i: number | null) => {
    setAbierta(i);
    const el = root.current!;
    const c = (58 + el.offsetWidth * 0.012) / el.offsetHeight; // alto de una franja cerrada
    const tope = (k: number) => (k <= i! ? k * c : 1 - (4 - k) * c);
    gsap.killTweensOf(topes.current);
    gsap.to(topes.current, {
      ...(i === null ? FRANJAS : { t1: tope(1), t2: tope(2), t3: tope(3), a: GIRO_ABIERTA }),
      duration: prefersReducedMotion() ? 0 : 1,
      ease: SUAVE,
      onUpdate: pintar,
    });
    if (i !== null && !prefersReducedMotion()) subirTexto(el, i);
  };

  return (
    <div ref={root} className={`relative h-[max(33rem,calc(100svh-11rem-2*var(--aire)))] max-[359px]:h-[39rem] overflow-clip md:max-h-[44rem] lg:hidden ${CAPAS}`}>
      <div aria-hidden className="absolute inset-2 bg-ink-900" />
      {items.map((item, i) => {
        const v = franja(i, FRANJAS);
        const es = abierta === i;
        return (
          <div key={item.slug} data-fuera={i} className="pointer-events-none absolute -left-[10%] top-0 w-[120%] overflow-clip" style={{ height: `${ALTO_CAJA * 100}%`, transformOrigin: "50% 0", transform: v.fuera }}>
            <div data-dentro={i} className="absolute inset-0" style={{ transformOrigin: "50% 0", transform: v.dentro }}>
              <div className="absolute top-0" style={{ left: `${10 / 1.2}%`, width: `${100 / 1.2}%`, height: `${100 / ALTO_CAJA}%` }}>
                <div data-foto={i} className="fm-capa absolute -inset-1" style={{ transform: v.foto }}>
                  <Foto item={item} es={es} sizes="(min-width: 640px) 100vw, 200vw" />
                </div>
                <div className={`fm-luz absolute -inset-1 bg-gradient-to-b from-ink-900/85 to-ink-900/60 transition-opacity duration-700 ${es ? "opacity-100" : "opacity-0"}`} />
                <button type="button" aria-expanded={es} aria-labelledby={`fc-titulo-${i}`} onClick={() => tocar(es ? null : i)} className="peer pointer-events-auto absolute inset-0 outline-none" />
                <div data-texto={i} className={`absolute inset-0 px-5 transition-colors duration-500 peer-focus-visible:[&_h3]:outline sm:px-8 ${es ? "text-neutral-0" : LETRA[i]}`} style={{ transform: v.texto }}>
                  <div className="pt-5">
                    <h3 id={`fc-titulo-${i}`} className="inline-block font-display text-2xl font-semibold outline-2 outline-offset-2 outline-current">{item.title}</h3>
                    <Cuantos item={item} className={`text-balance text-sm transition-opacity duration-300 ${abierta !== null ? "opacity-0" : "opacity-100"}`} />
                  </div>
                  <div inert={!es} className={`-mt-3 transition-opacity duration-300 ${es ? "pointer-events-auto opacity-100" : "opacity-0"}`}>
                    <p className="fm-abre mb-3 text-base leading-snug">{item.desc}</p>
                    <Cursos item={item} />
                    <Ver href={`/formacion/${item.slug}`} className="fm-abre mt-1">{verModalidad(item)}</Ver>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })}
      <div aria-hidden className="pointer-events-none absolute inset-0 border border-neutral-50" />
    </div>
  );
}

/** `--aire` es el espacio de arriba y de abajo: la sección ocupa una pantalla bajo el header, con
 * el mosaico entero y blanco de los dos lados («hacerlo como una sección aparte», Mateo, 2026-12-22). */
export function Mosaico({ items }: { items: Forma[] }) {
  return (
    <section className="bg-neutral-50 py-[--aire] [--aire:3rem] lg:[--aire:clamp(3.5rem,12svh,8rem)]">
      <Container className="mb-4 flex flex-wrap items-end justify-between gap-x-6 lg:mb-6">
        <div>
          <h2 className="font-display text-[1.75rem] font-semibold leading-tight tracking-tight text-ink-900 md:text-[2.5rem]">Cuatro formas de capacitarte</h2>
          <p className="hidden text-lg text-ink-700 lg:block">{pegar("Elegí la modalidad que mejor se adapta a tu equipo y tus tiempos.")}</p>
        </div>
        <Ver href="/formacion" className="text-ink-900 hover:text-brand-600">Ver todos los cursos</Ver>
      </Container>
      <Escritorio items={items} />
      <Celular items={items} />
    </section>
  );
}
