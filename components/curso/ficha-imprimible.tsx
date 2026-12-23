import type { ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import { LOGO_GRAY } from "@/components/brand/logo-geometry";
import { armarFicha, ICONOS, tieneCursada, type DatosFicha, type IconoFicha } from "@/lib/ficha-curso";
import { pegar, sinViuda } from "@/lib/texto";

// La ficha del curso en pantalla, con el diseño de las fichas modelo de Laura (2026-12-23). La usan la página
// `/cursos/<slug>/imprimir` y el paso «Revisar» del formulario de cursos del panel (D-021). El PDF que se descarga
// (`ficha-pdf.tsx`) sale de los mismos datos (`lib/ficha-curso.ts`): un cambio de contenido se hace ahí.

export type { DatosFicha };

function Icono({ nombre, className = "h-4 w-4" }: { nombre: IconoFicha; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={`shrink-0 text-brand-500 ${className}`}>
      {ICONOS[nombre].map((d) => <path key={d} d={d} />)}
    </svg>
  );
}

/** `nivel` 2 en la primera parte (cuelga del título del curso) y 3 dentro de «Información de cursada» y «Formas de pago». */
function Bloque({ titulo, nivel = 3, children }: { titulo: string; nivel?: 2 | 3; children: ReactNode }) {
  const Titulo = nivel === 2 ? "h2" : "h3";
  return (
    <section className="mt-8">
      <Titulo className="mb-3 break-after-avoid text-[13px] font-bold uppercase tracking-[0.02em] text-brand-600">{pegar(titulo)}</Titulo>
      <div className="text-[14px] leading-relaxed text-neutral-900">{children}</div>
    </section>
  );
}

const Seccion = ({ children }: { children: string }) => (
  <h2 className="mt-14 break-before-page border-t border-neutral-200 pt-10 font-display text-[26px] font-semibold leading-tight text-neutral-700 print:mt-0 print:border-0 print:pt-0">{children}</h2>
);

function Tarjetas({ items, columnas }: { items: { etiqueta: string; valor: string; detalle: string[]; icono?: IconoFicha }[]; columnas: string }) {
  return (
    <dl className={`grid gap-3 ${columnas}`}>
      {items.map((t) => (
        <div key={t.etiqueta} className="break-inside-avoid border-t-4 border-brand-500 bg-[#F8F4F3] px-3.5 pb-4 pt-3">
          <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.03em] text-ink-900">
            {t.icono && <Icono nombre={t.icono} />}
            {t.etiqueta}
          </dt>
          <dd className="mt-2.5 text-lg font-bold leading-tight text-brand-600">{t.valor}</dd>
          {t.detalle.map((d) => <dd key={d} className="mt-1.5 text-[13px] leading-snug text-neutral-900">{sinViuda(d)}</dd>)}
        </div>
      ))}
    </dl>
  );
}

const Puntos = ({ children }: { children: ReactNode }) => (
  <ul className="list-disc space-y-2 pl-5 marker:text-brand-500">{children}</ul>
);

export function FichaImprimible({ course, url = null, id = "ficha-pdf", className = "" }: { course: DatosFicha; url?: string | null; id?: string; className?: string }) {
  const f = armarFicha(course, { url });
  const hayCursada = tieneCursada(f);

  return (
    <article id={id} className={`mx-auto max-w-[820px] border border-neutral-200 bg-neutral-0 shadow-sm ${className}`}>
      <header className="relative flex h-[88px] items-center overflow-hidden bg-[#F8F4F3] px-5 [print-color-adjust:exact] sm:px-16">
        <Logo wordColor={LOGO_GRAY} className="h-8 w-auto sm:h-9" />
        {/* En el celular se ven las franjas y el comienzo del naranja; el lema, desde 640. */}
        <svg viewBox="0 0 304 72" preserveAspectRatio="xMinYMid slice" aria-hidden className="absolute inset-y-0 right-0 h-full w-[150px] sm:w-[372px]">
          <path d="M0 72 42 0H83L41 72Z" fill="#FADCD2" />
          <path d="M47 72 89 0H130L88 72Z" fill="#EF8560" />
          <path d="M94 72 136 0H304V72Z" className="fill-brand-500" />
        </svg>
        <p className="absolute right-6 hidden w-[170px] text-[19px] font-bold leading-[1.2] text-neutral-0 sm:block"><span className="block">Compartimos lo que</span> <span className="block">aprendimos a hacer</span></p>
      </header>

      <div className="px-5 pb-10 pt-9 sm:px-16 print:px-0">
        <p className="text-xl text-brand-600">
          <strong className="font-bold">{f.codigo}</strong>
          <span aria-hidden>{" | "}</span>
          {f.tipo}
        </p>
        <h1 className="mt-3 text-balance font-display text-[22px] font-bold leading-[1.18] text-ink-900 sm:text-[30px]">{f.titulo}</h1>
        {f.bajada && <p className="mt-3 text-base font-semibold text-neutral-700">{f.bajada}</p>}

        <div className="mt-8">
          <Tarjetas items={f.tarjetas} columnas={f.tarjetas.length === 3 ? "sm:grid-cols-3" : f.tarjetas.length === 2 ? "sm:grid-cols-2" : ""} />
        </div>

        {f.encuentros.length > 0 && (
          <Bloque nivel={2} titulo="Encuentros">
            <Puntos>{f.encuentros.map((e) => <li key={e}>{e}</li>)}</Puntos>
          </Bloque>
        )}
        {f.objetivos.length > 0 && (
          <Bloque nivel={2} titulo={f.objetivos.length > 1 ? "Objetivos" : "Objetivo"}>
            {f.objetivos.length > 1 ? <Puntos>{f.objetivos.map((o) => <li key={o}>{o}</li>)}</Puntos> : <p>{f.objetivos[0]}</p>}
          </Bloque>
        )}
        {f.temario.length > 0 && (
          <Bloque nivel={2} titulo="Temario">
            <ol className="space-y-2">
              {f.temario.map((t, i) =>
                t.numero === null ? (
                  <li key={i} className={i ? "pt-3" : ""}>
                    <strong className="font-bold text-ink-900">{t.rotulo}: {t.titulo}</strong>
                    {t.detalle && <span className="mt-1 block">{t.detalle}</span>}
                  </li>
                ) : (
                  <li key={i} className="grid grid-cols-[1.75rem_minmax(0,1fr)]">
                    <span className="font-bold tabular-nums text-brand-600">{t.numero}.</span>
                    <span>{t.titulo}</span>
                  </li>
                ),
              )}
            </ol>
          </Bloque>
        )}

        {hayCursada && <Seccion>{f.ebook ? "Información del e-book" : "Información de cursada"}</Seccion>}
        {f.incluye.length > 0 && (
          <Bloque titulo={f.ebook ? "El e-book incluye" : "El curso incluye"}>
            <ul className="grid gap-2 sm:grid-cols-2 sm:gap-x-3">
              {f.incluye.map((x) => (
                <li key={x.texto} className="flex items-center gap-3 bg-[#F8F4F3] px-3.5 py-2.5">
                  <Icono nombre={x.icono} className="h-5 w-5" />
                  {pegar(x.texto)}
                </li>
              ))}
            </ul>
          </Bloque>
        )}
        {f.cursada.length > 0 && (
          <Bloque titulo="Modalidad y condiciones de cursada">
            <Puntos>
              {f.cursada.map((p) => (
                <li key={p.texto}>
                  {p.rotulo && <strong className="font-bold text-ink-900">{p.rotulo}: </strong>}
                  {p.texto}
                </li>
              ))}
            </Puntos>
          </Bloque>
        )}
        {f.certificado && (
          <Bloque titulo="Certificado ELEVAR">
            <p className="mb-2">{f.certificado.intro}</p>
            <Puntos>
              {f.certificado.tipos.map((t) => (
                <li key={t.nombre}>
                  <strong className="font-bold text-ink-900">{t.nombre}{t.regla ? ": " : ""}</strong>
                  {t.regla && `${t.regla.replace(/\.$/, "")}.`}
                </li>
              ))}
            </Puntos>
          </Bloque>
        )}
        {f.costos.length > 0 && (
          <Bloque titulo="Costo">
            <Tarjetas items={f.costos.map((c) => ({ ...c, detalle: [c.detalle] }))} columnas={f.costos.length > 1 ? "sm:grid-cols-2" : ""} />
            {f.fechaPrecios && <p className="mt-2 text-[13px] text-neutral-700">{f.fechaPrecios}</p>}
          </Bloque>
        )}

        {!f.gratis && <Seccion>Formas de pago e inscripción</Seccion>}
        {f.pagos.map((g) => (
          <Bloque key={g.region} titulo={g.region}>
            <Puntos>
              {g.opciones.map((o, i) => (
                <li key={o.medio}>
                  <strong className="font-bold text-ink-900">Opción {i + 1} | {o.medio}</strong>
                  {o.detalle && `: ${o.detalle}`}
                </li>
              ))}
            </Puntos>
          </Bloque>
        ))}
        {f.recordatorio && (
          <div className="mt-8 break-inside-avoid bg-[#F8F4F3] px-3.5 py-3">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.03em] text-brand-600"><Icono nombre="aviso" className="h-3.5 w-3.5" />Recordatorio</p>
            <p className="mt-1.5 text-[14px] leading-relaxed text-neutral-900">{f.recordatorio}</p>
          </div>
        )}
        {f.beneficios.length > 0 && (
          <Bloque titulo="Promociones y descuentos">
            <Tarjetas items={f.beneficios.map((b) => ({ ...b, detalle: [pegar(b.detalle)] }))} columnas="sm:grid-cols-2" />
          </Bloque>
        )}
        {f.url && (
          <Bloque nivel={f.gratis ? 2 : 3} titulo="Inscripción">
            <p>{f.gratis ? pegar("La inscripción es gratuita. Te anotás en la página del curso:") : pegar("Te inscribís en la página del curso:")}</p>
            <a href={f.url} className="break-all text-brand-600 underline-offset-4 hover:underline">{f.url.replace(/^https?:\/\//, "")}</a>
          </Bloque>
        )}
        <Bloque nivel={f.gratis ? 2 : 3} titulo="Contacto">
          <ul className="space-y-2">
            {f.contacto.map((c) => (
              <li key={c.texto} className="flex items-start gap-2.5">
                <Icono nombre={c.icono} className="mt-1 h-4 w-4" />
                {c.href ? <a href={c.href} className="underline-offset-4 hover:underline">{c.texto}</a> : <span>{pegar(c.texto)}</span>}
              </li>
            ))}
          </ul>
        </Bloque>
      </div>

      <footer className="bg-[#F8F4F3] px-5 py-3.5 text-[13px] font-bold text-ink-900 [print-color-adjust:exact] sm:px-16">www.elevar.com.ar</footer>
    </article>
  );
}
