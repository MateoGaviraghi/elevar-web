import { Container } from "@/components/ui/container";
import { Reveal } from "@/components/anim/reveal";
import { Pictogram } from "@/components/ui/pictogram";
import { sinViuda } from "@/lib/texto";
import { SERVICIOS } from "@/lib/servicios";

// Los cinco servicios de Laura (revisión 2.0), de `lib/servicios.ts`: nombre, pictograma y su
// párrafo. Orden row-major: índices pares = columna izq, impares = der; el quinto va centrado.

export function ServicesSection() {
  return (
    <section className="bg-neutral-0 py-14 sm:py-20 md:py-28">
      <Container>
        <Reveal variant="blur">
          <h2 className="text-center font-display text-3xl font-semibold tracking-tight text-brand-500 md:text-4xl">
            Nuestros servicios
          </h2>
        </Reveal>

        <Reveal
          as="div"
          stagger={0.1}
          className="mx-auto mt-10 grid max-w-5xl grid-cols-1 gap-x-10 gap-y-10 sm:mt-14 sm:gap-x-14 sm:gap-y-12 md:grid-cols-2"
        >
          {SERVICIOS.map((s, idx) => {
            // Mobile: ícono siempre a la izquierda (prolijo y consistente).
            // Desktop (2 columnas): se alterna para el ritmo editorial.
            const iconRight = idx % 2 === 0;
            const solo = idx === SERVICIOS.length - 1 && SERVICIOS.length % 2 === 1;
            return (
              <div
                key={s.id}
                className={`group flex items-start gap-5 sm:gap-6 ${iconRight ? "md:flex-row-reverse" : ""} ${solo ? "md:col-span-2 md:mx-auto md:w-[calc(50%-1.75rem)]" : ""}`}
              >
                <Pictogram src={s.pictogram} index={idx} className="h-14 w-14 sm:h-24 sm:w-24" />
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-semibold uppercase tracking-wide text-brand-600">{sinViuda(s.nombre)}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-neutral-700">{s.desc}</p>
                </div>
              </div>
            );
          })}
        </Reveal>
      </Container>
    </section>
  );
}
