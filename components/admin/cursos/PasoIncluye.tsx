"use client";

import type { ReactNode } from "react";
import { BotonFicha, Rotulo } from "@/components/admin/lista/Botones";
import { MODALITY_TEMPLATES, type ModalityTemplate } from "@/lib/formacion-templates";
import type { CursoDatos, Modalidad } from "@/lib/admin/tipos";

/**
 * Paso «Incluye» del formulario del curso (D-014, 2026-11-30): «Qué incluye», el certificado y las formas de pago
 * se pueden cambiar para un curso. Cada bloque arranca con el texto de su modalidad (el que hoy sale en el sitio,
 * de `lib/formacion-templates.ts`); «Cambiar para este curso» lo copia para editarlo y «Volver al texto de la
 * modalidad» lo deja como antes (se guarda vacío). «Cómo es la cursada» y las promociones no se cambian por curso.
 */

/** Lo que se edita, como lo escribe la persona. null = el texto de la modalidad. */
export interface Contenido {
  incluye: string | null;
  certificado: { sin: boolean; intro: string; tipos: { name: string; rule: string }[] } | null;
  pago: { region: string; metodos: string }[] | null;
}

const MAX_PUNTOS = 12;
const MAX_TIPOS = 3;
const MAX_REGIONES = 3;
const MAX_MEDIOS = 8;

/** Los textos de la modalidad vienen con espacios duros (`pegar`): para editarlos van con espacios comunes. */
const llano = (t: string) => t.replace(/ /g, " ");
const lineas = (t: string) => t.split("\n").map((l) => l.trim()).filter(Boolean);
const plantilla = (m: Modalidad): ModalityTemplate | undefined => (MODALITY_TEMPLATES as Partial<Record<Modalidad, ModalityTemplate>>)[m];

export function contenidoDe(d: CursoDatos): Contenido {
  return {
    incluye: d.includes ? d.includes.join("\n") : null,
    certificado: d.certificate ? { sin: d.certificate.tiers.length === 0, intro: d.certificate.intro, tipos: d.certificate.tiers.length ? d.certificate.tiers : [{ name: "", rule: "" }] } : null,
    pago: d.payment ? d.payment.map((g) => ({ region: g.region, metodos: g.methods.join("\n") })) : null,
  };
}

/** Lo que viaja al guardar. */
export function contenidoAEnviar(c: Contenido): Pick<CursoDatos, "includes" | "certificate" | "payment"> {
  return {
    includes: c.incluye === null ? null : lineas(c.incluye),
    certificate: c.certificado === null ? null
      : c.certificado.sin ? { intro: "", tiers: [] }
      : { intro: c.certificado.intro.trim(), tiers: c.certificado.tipos.map((t) => ({ name: t.name.trim(), rule: t.rule.trim() })) },
    payment: c.pago === null ? null : c.pago.map((g) => ({ region: g.region.trim(), methods: lineas(g.metodos) })),
  };
}

/** Los errores que se ven sin ir al servidor. */
export function erroresDeContenido(c: Contenido): Record<string, string> {
  const e: Record<string, string> = {};
  if (c.incluye !== null) {
    const p = lineas(c.incluye);
    if (!p.length) e.includes = "Escribí al menos un punto, o volvé al texto de la modalidad.";
    else if (p.length > MAX_PUNTOS) e.includes = `Van ${p.length} puntos: el máximo es ${MAX_PUNTOS}.`;
    else if (p.some((x) => x.length > 300)) e.includes = "Cada punto puede tener hasta 300 letras.";
  }
  if (c.certificado && !c.certificado.sin && c.certificado.tipos.some((t) => !t.name.trim())) {
    e.certificate = "Cada tipo de certificado necesita un nombre, por ejemplo «De aprobación».";
  }
  if (c.pago !== null) {
    if (c.pago.some((g) => !g.region.trim())) e.payment = "Cada región necesita un nombre, por ejemplo «Para Argentina».";
    else if (c.pago.some((g) => !lineas(g.metodos).length)) e.payment = "Cada región necesita al menos una forma de pago.";
    else if (c.pago.some((g) => lineas(g.metodos).length > MAX_MEDIOS)) e.payment = `Cada región puede tener hasta ${MAX_MEDIOS} formas de pago.`;
  }
  return e;
}

/** Para Revisar: de dónde sale cada bloque. */
export function resumenDeContenido(c: Contenido): [string, string][] {
  return [
    ["Qué incluye", c.incluye === null ? "El de la modalidad" : `Propio · ${lineas(c.incluye).length} puntos`],
    ["Certificado", c.certificado === null ? "El de la modalidad" : c.certificado.sin ? "Sin certificado" : `Propio · ${c.certificado.tipos.map((t) => t.name.trim()).filter(Boolean).join(", ") || "sin nombre"}`],
    ["Formas de pago", c.pago === null ? "Las de la modalidad" : `Propias · ${c.pago.map((g) => g.region.trim()).filter(Boolean).join(", ")}`],
  ];
}

const CAMPO = "min-h-[44px] w-full rounded-[10px] border bg-neutral-0 px-3 text-base text-ink-900 outline-none transition-colors duration-150 placeholder:text-neutral-500 focus:border-ink-900 focus:ring-2 focus:ring-ink-900/10 sm:text-sm";
const conError = (e?: string) => `${CAMPO} ${e ? "border-status-error" : "border-ink-200"}`;
const ETIQUETA = "font-sub text-xs font-semibold text-ink-900";
const ENLACE = "inline-flex min-h-[36px] items-center rounded-[8px] px-2 font-sub text-[13px] font-semibold text-ink-900 outline-none focus-visible:ring-2 focus-visible:ring-brand-500 [@media(hover:hover)]:hover:bg-ink-50";

function Bloque({ id, titulo, propio, error, alCambiar, alVolver, original, children }: {
  id: string; titulo: string; propio: boolean; error?: string; alCambiar: () => void; alVolver: () => void; original: ReactNode; children: ReactNode;
}) {
  return (
    <section aria-labelledby={`bloque-${id}`} className="flex min-w-0 flex-col gap-3 rounded-[16px] border border-ink-100 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <h3 id={`bloque-${id}`} className="font-display text-base font-semibold text-ink-900">{titulo}</h3>
          <span className={`whitespace-nowrap rounded-full px-2.5 py-0.5 font-sub text-xs font-semibold ${propio ? "bg-ink-900 text-neutral-0" : "bg-ink-50 text-ink-800 ring-1 ring-ink-100"}`}>
            {propio ? "Propio de este curso" : "Texto de la modalidad"}
          </span>
        </div>
        {propio
          ? <BotonFicha variante="contorno" onClick={alVolver}>Volver al texto de la modalidad</BotonFicha>
          : <BotonFicha variante="contorno" icono="editar" onClick={alCambiar}>Cambiar para este curso</BotonFicha>}
      </div>
      {propio ? children : <div className="rounded-[12px] bg-ink-50 px-3.5 py-3 text-sm text-ink-800 ring-1 ring-ink-100">{original}</div>}
      {error && <p id={`curso-${id}-error`} role="alert" className="text-sm text-status-error">{error}</p>}
    </section>
  );
}

export function PasoIncluye({ c, modalidad, errores, poner }: { c: Contenido; modalidad: Modalidad; errores: Record<string, string>; poner: (c: Contenido, campo: string) => void }) {
  const tpl = plantilla(modalidad);
  if (!tpl || (!tpl.includes.length && !tpl.certificate && !tpl.payment.length)) {
    return (
      <p className="mt-1 rounded-[12px] bg-ink-50 px-3.5 py-3 text-sm text-ink-900 ring-1 ring-ink-100">
        Los webinars no muestran «Qué incluye», certificado ni formas de pago en el sitio: no hay nada para cambiar.
      </p>
    );
  }
  const cert = tpl.certificate;
  const tipos = c.certificado?.tipos ?? [];
  const pago = c.pago ?? [];
  return (
    <div className="flex flex-col gap-3 pt-1">
      <p className="text-sm text-neutral-700">Cada bloque muestra lo que hoy sale en el sitio. Cambialo solo si este curso es distinto al resto de su modalidad.</p>

      <Bloque id="includes" titulo="Qué incluye" propio={c.incluye !== null} error={errores.includes}
        alCambiar={() => poner({ ...c, incluye: tpl.includes.map(llano).join("\n") }, "includes")}
        alVolver={() => poner({ ...c, incluye: null }, "includes")}
        original={<ul className="list-disc space-y-1 pl-5">{tpl.includes.map((t) => <li key={t}>{t}</li>)}</ul>}>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="curso-includes" className={ETIQUETA}>Un punto por renglón</label>
          <textarea id="curso-includes" rows={5} value={c.incluye ?? ""} onChange={(e) => poner({ ...c, incluye: e.target.value }, "includes")}
            aria-invalid={!!errores.includes} aria-describedby={errores.includes ? "curso-includes-error" : undefined} className={`${conError(errores.includes)} py-2.5 leading-relaxed`} />
          <p className="text-xs text-neutral-700">Hasta {MAX_PUNTOS} puntos. Van {lineas(c.incluye ?? "").length}.</p>
        </div>
      </Bloque>

      <Bloque id="certificate" titulo="Certificado" propio={c.certificado !== null} error={errores.certificate}
        alCambiar={() => poner({ ...c, certificado: { sin: !cert, intro: llano(cert?.intro ?? "Se otorga un certificado:"), tipos: cert ? cert.tiers.map((t) => ({ name: llano(t.name), rule: llano(t.rule) })) : [{ name: "", rule: "" }] } }, "certificate")}
        alVolver={() => poner({ ...c, certificado: null }, "certificate")}
        original={cert ? <ul className="space-y-1">{cert.tiers.map((t) => <li key={t.name}><b className="font-semibold">{t.name}</b>: {t.rule}</li>)}</ul> : "Sin certificado"}>
        {c.certificado && (
          <div className="flex flex-col gap-3">
            <label htmlFor="curso-certificate" className={`flex min-h-[48px] cursor-pointer items-center gap-3 rounded-[12px] border p-3 ${c.certificado.sin ? "border-ink-900 bg-ink-50" : "border-ink-200"}`}>
              <input id="curso-certificate" type="checkbox" checked={c.certificado.sin} onChange={(e) => poner({ ...c, certificado: { ...c.certificado!, sin: e.target.checked } }, "certificate")} className="h-5 w-5 shrink-0 accent-brand-500" />
              <span className="font-sub text-sm font-semibold text-ink-900">Este curso no da certificado</span>
            </label>
            {!c.certificado.sin && (
              <>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="curso-certificate-intro" className={ETIQUETA}>Frase de arriba</label>
                  <input id="curso-certificate-intro" value={c.certificado.intro} maxLength={200} onChange={(e) => poner({ ...c, certificado: { ...c.certificado!, intro: e.target.value } }, "certificate")} className={conError()} />
                </div>
                <ol aria-label="Tipos de certificado" className="flex flex-col gap-3">
                  {tipos.map((t, i) => {
                    const cambiar = (k: "name" | "rule", v: string) => poner({ ...c, certificado: { ...c.certificado!, tipos: tipos.map((x, j) => (j === i ? { ...x, [k]: v } : x)) } }, "certificate");
                    return (
                      <li key={i} className="flex flex-col gap-2 rounded-[12px] bg-ink-50 p-3 ring-1 ring-ink-100">
                        <div className="flex items-center justify-between gap-2">
                          <Rotulo>Tipo {i + 1}</Rotulo>
                          {tipos.length > 1 && (
                            <button type="button" className={ENLACE} aria-label={`Quitar el tipo ${i + 1}`}
                              onClick={() => poner({ ...c, certificado: { ...c.certificado!, tipos: tipos.filter((_, j) => j !== i) } }, "certificate")}>Quitar</button>
                          )}
                        </div>
                        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
                          <div className="flex min-w-0 flex-col gap-1.5">
                            <label htmlFor={`curso-cert-nombre-${i}`} className={ETIQUETA}>Nombre</label>
                            <input id={`curso-cert-nombre-${i}`} value={t.name} maxLength={60} placeholder="De aprobación" onChange={(e) => cambiar("name", e.target.value)} className={conError(!t.name.trim() ? errores.certificate : undefined)} />
                          </div>
                          <div className="flex min-w-0 flex-col gap-1.5">
                            <label htmlFor={`curso-cert-regla-${i}`} className={ETIQUETA}>Cuándo se da</label>
                            <input id={`curso-cert-regla-${i}`} value={t.rule} maxLength={200} placeholder="si el puntaje del ejercicio final es mayor al 70%" onChange={(e) => cambiar("rule", e.target.value)} className={conError()} />
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ol>
                {tipos.length < MAX_TIPOS && (
                  <div><BotonFicha variante="contorno" icono="mas" onClick={() => poner({ ...c, certificado: { ...c.certificado!, tipos: [...tipos, { name: "", rule: "" }] } }, "certificate")}>Agregar tipo</BotonFicha></div>
                )}
              </>
            )}
          </div>
        )}
      </Bloque>

      <Bloque id="payment" titulo="Formas de pago" propio={c.pago !== null} error={errores.payment}
        alCambiar={() => poner({ ...c, pago: tpl.payment.map((g) => ({ region: llano(g.region), metodos: g.methods.map(llano).join("\n") })) }, "payment")}
        alVolver={() => poner({ ...c, pago: null }, "payment")}
        original={<div className="grid gap-3 sm:grid-cols-2">{tpl.payment.map((g) => (
          <div key={g.region}><p className="font-semibold">{g.region}</p><ul className="mt-1 space-y-0.5">{g.methods.map((m) => <li key={m}>{m}</li>)}</ul></div>
        ))}</div>}>
        <ol aria-label="Regiones" className="grid gap-3 sm:grid-cols-2">
          {pago.map((g, i) => {
            const cambiar = (k: "region" | "metodos", v: string) => poner({ ...c, pago: pago.map((x, j) => (j === i ? { ...x, [k]: v } : x)) }, "payment");
            return (
              <li key={i} className="flex min-w-0 flex-col gap-2 rounded-[12px] bg-ink-50 p-3 ring-1 ring-ink-100">
                <div className="flex items-center justify-between gap-2">
                  <Rotulo>Región {i + 1}</Rotulo>
                  {pago.length > 1 && (
                    <button type="button" className={ENLACE} aria-label={`Quitar la región ${i + 1}`}
                      onClick={() => poner({ ...c, pago: pago.filter((_, j) => j !== i) }, "payment")}>Quitar</button>
                  )}
                </div>
                <div className="flex min-w-0 flex-col gap-1.5">
                  <label htmlFor={i === 0 ? "curso-payment" : `curso-pago-region-${i}`} className={ETIQUETA}>Para quién</label>
                  <input id={i === 0 ? "curso-payment" : `curso-pago-region-${i}`} value={g.region} maxLength={60} placeholder="Para Argentina" onChange={(e) => cambiar("region", e.target.value)} className={conError(!g.region.trim() ? errores.payment : undefined)} />
                </div>
                <div className="flex min-w-0 flex-col gap-1.5">
                  <label htmlFor={`curso-pago-medios-${i}`} className={ETIQUETA}>Formas de pago, una por renglón</label>
                  <textarea id={`curso-pago-medios-${i}`} rows={3} value={g.metodos} onChange={(e) => cambiar("metodos", e.target.value)} className={`${conError(!lineas(g.metodos).length ? errores.payment : undefined)} py-2.5 leading-relaxed`} />
                </div>
              </li>
            );
          })}
        </ol>
        {pago.length < MAX_REGIONES && (
          <div><BotonFicha variante="contorno" icono="mas" onClick={() => poner({ ...c, pago: [...pago, { region: "", metodos: "" }] }, "payment")}>Agregar región</BotonFicha></div>
        )}
      </Bloque>
    </div>
  );
}
