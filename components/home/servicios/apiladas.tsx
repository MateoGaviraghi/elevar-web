"use client";

/* «Nuestros servicios» (inicio): cinco tarjetas de pantalla completa que se apilan con el scroll, con los
 * pictogramas de ELEVAR rodando hasta su lugar. Referencia Olivier Larose «Cards Parallax»; elegida por
 * Mateo el 2026-12-22 («La 3, Apiladas… inmersivo con gsap… dar el wow»).
 *
 * Un solo número manda: `p`, la tarjeta que está adelante (0 a 4, con decimales a mitad de camino). El
 * scroll mueve `p` y `pintar()` escribe todo desde ahí: saltar, volver o cambiar de tamaño no puede
 * dejar nada desfasado. Los textos no van atados a la rueda: entran a su tiempo cuando llega su tarjeta. */

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { airMasks, gsap, LINE_FROM, ScrollTrigger, SplitText, useGSAP } from "@/lib/gsap";
import { scrollPageTo } from "@/components/anim/smooth-scroll";
import { Container } from "@/components/ui/container";
import { hrefServicio } from "@/lib/servicios";
import css from "./apiladas.module.css";

export interface ServicioInicio {
  id: string;
  nombre: string;
  frase: string;
  /** Pictograma de ELEVAR. */
  logo: string;
  /** El dibujo viene sin su círculo naranja. */
  suelto: boolean;
  /** Archivo en /assets/servicios-inicio (sin extensión). */
  foto: string;
  /** Punto de la foto que no se puede cortar. */
  foco: string;
}

const MQ = "(min-height: 560px) and (prefers-reduced-motion: no-preference)";
/** Alto del header fijo. */
const HEADER = 64;

const EN_AZUL = "bg-brand-600 text-neutral-0 before:bg-neutral-0 [@media(hover:hover)]:hover:text-ink-900";
const EN_NARANJA = "bg-neutral-0 text-ink-900 before:bg-ink-900 [@media(hover:hover)]:hover:text-neutral-0";
const TARJETA = [
  { fondo: "bg-ink-900", boton: EN_AZUL },
  { fondo: "bg-brand-600", boton: EN_NARANJA },
  { fondo: "bg-ink-600", boton: EN_AZUL },
  { fondo: "bg-brand-600", boton: EN_NARANJA },
  { fondo: "bg-ink-900", boton: EN_AZUL },
];

function Flecha({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={`h-4 w-4 shrink-0 transition-transform duration-500 ${className}`}>
      <path d="M4 12h15M13 6l6 6-6 6" />
    </svg>
  );
}

function Logo({ item, sizes }: { item: ServicioInicio; sizes: string }) {
  return (
    <span className="relative block h-full w-full overflow-clip rounded-full bg-brand-500">
      <Image src={item.logo} alt="" fill sizes={sizes} className={item.suelto ? "scale-[0.58] object-contain brightness-0 invert" : "object-contain"} />
    </span>
  );
}

const tope = (n: number) => Math.min(1, Math.max(0, n));

export function Apiladas({ items }: { items: ServicioInicio[] }) {
  const root = useRef<HTMLElement>(null);
  const [activa, setActiva] = useState(0);
  const [cerca, setCerca] = useState(false);
  /** Adónde hay que scrollear para ver cada tarjeta (solo con la escena armada). */
  const destino = useRef<((i: number) => number) | null>(null);

  // Las fotos se piden cuando la sección se acerca, no al cargar el inicio.
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => e.isIntersecting && (setCerca(true), io.disconnect()), { rootMargin: "120% 0px" });
    io.observe(root.current!);
    return () => io.disconnect();
  }, []);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MQ, () => {
        const sec = root.current!;
        const uno = <T extends Element>(e: Element, s: string) => e.querySelector<T & HTMLElement>(s)!;
        const cartas = gsap.utils.toArray<HTMLElement>("[data-carta]", sec).map((el) => ({
          el,
          foto: uno(el, "[data-foto]"),
          logo: uno(el, "[data-logo]"),
          sombra: uno(el, "[data-sombra]"),
          sube: el.querySelectorAll<HTMLElement>("[data-sube]"),
          nombre: uno(el, "h3"),
          adentro: false,
          entra: null as gsap.core.Timeline | null,
        }));
        const e = { p: 0, llega: 0 };
        let vista = 0;

        // Los textos: el nombre sube línea por línea desde atrás de una máscara; frase y botón, detrás.
        const cortes = cartas.map((c) =>
          SplitText.create(c.nombre, {
            type: "lines",
            mask: "lines",
            autoSplit: true,
            onSplit: (self) => {
              airMasks(self.masks);
              c.entra = gsap
                .timeline({ paused: true })
                .fromTo(self.lines, { yPercent: LINE_FROM }, { yPercent: 0, duration: 1.1, ease: "expo.out", stagger: 0.1 }, 0)
                .fromTo(c.sube, { y: 32, opacity: 0 }, { y: 0, opacity: 1, duration: 1, ease: "power3.out", stagger: 0.1 }, 0.2)
                .progress(c.adentro ? 1 : 0);
              return c.entra;
            },
          })
        );
        const textos = (c: (typeof cartas)[number], si: boolean) => {
          if (c.adentro === si) return;
          c.adentro = si;
          if (si) c.entra?.timeScale(1).play();
          else c.entra?.timeScale(2.2).reverse();
        };

        const pintar = () => {
          const { p, llega } = e;
          cartas.forEach((c, k) => {
            const d = p - k; // menos de 0: viene de abajo; más de 0: quedó atrás
            const t = tope(1 + d);
            const atras = Math.min(Math.max(d, 0), 3);
            const f = 1 - t;
            if (f > 0) c.el.style.transform = `translate3d(0,${(f * 104).toFixed(3)}%,0) rotateX(${(-f * 20).toFixed(3)}deg) scale(${(1 - f * 0.12).toFixed(4)})`;
            else if (atras > 0) c.el.style.transform = `translate3d(0,${(-atras * 12).toFixed(2)}px,0) scale(${(1 - atras * 0.045).toFixed(4)})`;
            else if (k === 0 && llega < 1) c.el.style.transform = `translate3d(0,${((1 - llega) * 60).toFixed(2)}px,0) scale(${(0.8 + llega * 0.2).toFixed(4)})`;
            else c.el.style.transform = "none";
            // La foto se aleja mientras la tarjeta llega y sigue corriendo cuando queda atrás.
            const abre = k === 0 ? 1 - llega : f;
            c.foto.style.transform = `translate3d(0,${(-abre * 10 + Math.min(d > 0 ? d : 0, 1) * 5).toFixed(3)}%,0) scale(${(1.12 + abre * 0.32).toFixed(4)})`;
            // El logo sube rodando por la unión hasta su lugar.
            const r = 1 - tope((1 - abre - 0.25) / 0.75);
            c.logo.style.transform = r > 0 ? `translate3d(0,${(r * 150).toFixed(2)}%,0) rotate(${(-r * 270).toFixed(2)}deg) scale(${(1 - r * 0.45).toFixed(4)})` : "none";
            c.sombra.style.opacity = (Math.min(atras, 1) * 0.45).toFixed(3);
            const umbral = c.adentro ? 0.5 : 0.62;
            textos(c, k === 0 ? llega > umbral : t > umbral);
          });
          const i = Math.round(p);
          if (i !== vista) setActiva((vista = i));
        };
        pintar();
        // Siempre visibles (la que espera está abajo, fuera de la escena): así se llega a todas con Tab.
        gsap.set(cartas.map((c) => c.el), { visibility: "visible" });

        // Llegada: la primera crece mientras la sección sube.
        gsap.to(e, { llega: 1, ease: "none", onUpdate: pintar, scrollTrigger: { trigger: sec, start: "top 85%", end: `top ${HEADER}px`, scrub: 0.4 } });

        // El recorrido: quieta un rato, pasa a la siguiente, quieta otro rato.
        const PASO = 1, MUEVE = 0.8, ANTES = 0.12;
        const tl = gsap.timeline({
          defaults: { ease: "sine.inOut" },
          scrollTrigger: { trigger: "[data-recorrido]", start: `top ${HEADER}px`, end: "bottom bottom", scrub: 0.5 },
        });
        for (let k = 1; k < cartas.length; k++) tl.to(e, { p: k, duration: MUEVE, onUpdate: pintar }, ANTES + (k - 1) * PASO);
        tl.to({}, { duration: 0.2 });
        const st = tl.scrollTrigger!;
        destino.current = (i) => st.start + ((i === 0 ? 0 : ANTES + (i - 1) * PASO + MUEVE + 0.08) / tl.duration()) * (st.end - st.start);

        // Con mouse, la foto y el logo acompañan apenas la mano: da profundidad.
        let soltar = () => {};
        if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
          const mover = (s: string, prop: string) => gsap.quickTo(sec.querySelectorAll(s), prop, { duration: 1.1, ease: "power3.out" });
          const fx = mover("[data-mano='foto']", "x"), fy = mover("[data-mano='foto']", "y");
          const lx = mover("[data-mano='logo']", "x"), ly = mover("[data-mano='logo']", "y");
          const mano = (ev: PointerEvent) => {
            const x = ev.clientX / window.innerWidth - 0.5, y = ev.clientY / window.innerHeight - 0.5;
            fx(-x * 34); fy(-y * 22); lx(x * 26); ly(y * 26);
          };
          sec.addEventListener("pointermove", mano, { passive: true });
          soltar = () => sec.removeEventListener("pointermove", mano);
        }

        return () => {
          soltar();
          destino.current = null;
          cortes.forEach((c) => c.revert());
          cartas.forEach((c) => {
            for (const x of [c.el, c.foto, c.logo, c.sombra]) x.removeAttribute("style");
          });
          setActiva(0);
        };
      });
      // El tipo de letra cambia los renglones: se vuelve a medir cuando carga.
      document.fonts?.ready.then(() => ScrollTrigger.refresh());
    },
    { scope: root }
  );

  const ir = (i: number) => {
    if (destino.current) scrollPageTo(destino.current(i), 1.2);
  };

  return (
    <section ref={root} data-servicios className="bg-neutral-0 pb-14 lg:pb-24">
      <div data-recorrido className={css.recorrido}>
        <div className={css.escena}>
          <Container className="flex w-full items-center justify-between gap-4 pb-1 pt-6 lg:pb-2 lg:pt-[clamp(1rem,3.5svh,2.25rem)]">
            <h2 className="whitespace-nowrap font-display text-[1.75rem] font-semibold leading-tight tracking-tight text-ink-900 md:text-[2.5rem]">Nuestros servicios</h2>
            <div className="flex items-center gap-10">
              {/* Los cinco logos: dónde estoy y atajo a cada uno. */}
              <ul className="hidden items-center gap-1 lg:flex motion-reduce:lg:hidden">
                {items.map((s, i) => (
                  <li key={s.id}>
                    <button type="button" onClick={() => ir(i)} aria-label={`Ir a ${s.nombre}`} aria-current={i === activa || undefined} className="group/l grid h-[3.75rem] w-[3.75rem] place-items-center rounded-full outline-2 outline-ink-900 focus-visible:outline">
                      {/* Azules; el de la tarjeta que se ve (o el que señala el mouse) se enciende en naranja. */}
                      <span className={`relative block h-14 w-14 rounded-full transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] ${i === activa ? "scale-100" : "scale-[0.76] group-hover/l:scale-[0.88]"}`}>
                        <Image src={`/assets/servicios-inicio/logo-${s.foto}-azul.webp`} alt="" fill sizes="56px" className="object-contain" />
                        <span className={`absolute inset-0 transition-opacity duration-500 ${i === activa ? "opacity-100" : "opacity-0 group-hover/l:opacity-100"}`}>
                          <Logo item={s} sizes="56px" />
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              <Link href="/servicios" aria-label="Ver todos los servicios" className="group/v inline-flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap text-sm font-semibold text-ink-900 outline-2 outline-offset-4 outline-current transition-colors duration-300 hover:text-brand-600 focus-visible:outline">
                <span>Ver todos<span className="max-sm:hidden"> los servicios</span></span>
                <Flecha className="group-hover/v:translate-x-1" />
              </Link>
            </div>
          </Container>

          <ul className={css.mazo}>
            {items.map((s, i) => (
              <li key={s.id} data-carta={i} className={`${css.carta} relative grid overflow-clip text-neutral-0 max-lg:grid-rows-[minmax(8rem,1fr)_auto] lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] ${TARJETA[i].fondo}`}>
                <div className="relative overflow-clip lg:order-2">
                  <div data-foto className="absolute inset-0 will-change-transform">
                    <div data-mano="foto" className="absolute inset-0">
                      <Image src={`/assets/servicios-inicio/${s.foto}.webp`} alt="" fill sizes="(min-width: 1024px) 60vw, 130vw" loading={cerca ? "eager" : "lazy"} className="object-cover" style={{ objectPosition: s.foco }} />
                    </div>
                  </div>
                </div>

                <div className="relative z-10 flex flex-col gap-4 px-4 pb-6 pt-8 sm:px-8 sm:pb-10 lg:justify-between lg:gap-6 lg:py-[clamp(2rem,7svh,4.5rem)] lg:pl-[max(2rem,calc((100vw-80rem)/2+2rem))] lg:pr-8">
                  <h3 className="text-balance font-display text-[1.75rem] font-semibold leading-[1.1] tracking-tight sm:text-[2.25rem] lg:text-[clamp(2rem,min(3.4vw,7svh),3.1rem)]">{s.nombre}</h3>
                  <div className="flex flex-col items-start gap-5 lg:gap-7 lg:pr-[min(11svh,7.2vw)]">
                    {/* En celular los botones flotantes quedan quietos sobre la tarjeta: la frase les deja lugar. */}
                    <p data-sube className="text-base leading-normal max-sm:pr-14 max-sm:[@media(min-height:740px)]:text-lg sm:text-xl max-lg:sm:pr-16 lg:text-[clamp(1.125rem,min(1.9vw,2.9svh),1.625rem)] lg:leading-[1.4]">{s.frase}</p>
                    <div data-sube>
                      <Link
                        href={hrefServicio(s.id)}
                        onFocus={(ev) => ev.currentTarget.matches(":focus-visible") && i !== activa && ir(i)}
                        className={`group relative isolate inline-flex h-12 items-center justify-center gap-2 overflow-hidden px-7 text-sm font-semibold lg:h-14 lg:px-9 lg:text-base tracking-wide outline-2 outline-offset-4 outline-neutral-0 transition-[color,transform] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] before:absolute before:inset-0 before:-z-10 before:origin-bottom before:scale-y-0 before:transition-transform before:duration-[800ms] before:ease-[cubic-bezier(0.16,1,0.3,1)] focus-visible:outline active:scale-[0.97] motion-reduce:before:duration-0 [@media(hover:hover)]:hover:before:scale-y-100 ${TARJETA[i].boton}`}
                      >
                        Ver el servicio<span className="sr-only">: {s.nombre}</span>
                        <Flecha className="group-hover:translate-x-1" />
                      </Link>
                    </div>
                  </div>

                  {/* El logo, montado sobre la unión entre el color y la foto. */}
                  <div aria-hidden className="pointer-events-none absolute right-4 top-0 h-[5.5rem] w-[5.5rem] -translate-y-[80%] sm:right-8 sm:h-32 sm:w-32 lg:right-0 lg:top-1/2 lg:h-[min(26svh,17vw,15rem)] lg:w-[min(26svh,17vw,15rem)] lg:translate-x-1/2">
                    <div data-mano="logo" className="h-full w-full">
                      <div data-logo className="h-full w-full rounded-full bg-neutral-0 p-1 will-change-transform lg:p-2">
                        <Logo item={s} sizes="240px" />
                      </div>
                    </div>
                  </div>
                </div>
                <div data-sombra aria-hidden className="pointer-events-none absolute inset-0 z-20 bg-ink-900 opacity-0" />
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
