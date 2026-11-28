"use client";

import { EstadoNoListo, type EstadoDatos } from "@/components/admin/datos";
import { Barras, numero } from "@/components/admin/inicio/graficos";
import { Conclusion, Encabezado, Lienzo, SCROLL_FINO, SI_ALCANZA, Tarjeta } from "@/components/admin/inicio/piezas";
import { Vacia } from "@/components/admin/lista/Tabla";
import { MEDIO_DE_PAGO, plata } from "@/lib/admin/formato";
import type { CobroCifras, CobroCursos, CobroMes, CobroMoneda } from "@/lib/admin/tipos";
import { pegar } from "@/lib/texto";

/**
 * Las piezas de Cobros que no son la lista (2026-11-27, D-011). Pesos y dólares van siempre por separado: una
 * tarjeta por moneda, nunca una cifra que los sume.
 */

export const MESES_LARGOS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const MESES_CORTOS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const NOMBRE_MONEDA = { ARS: "Pesos", USD: "Dólares" } as const;
const mesDe = (clave: string) => MESES_LARGOS[Number(clave.slice(5, 7)) - 1] ?? clave;

/** «12 % más que en octubre» / «8 % menos…» / nada si antes no hubo cobros. */
function contraAntes(ahora: number, antes: number, mesAnterior: string): string | null {
  if (antes === 0) return null;
  const p = Math.round(((ahora - antes) / antes) * 100);
  if (p === 0) return `igual que en ${mesAnterior}`;
  return `${Math.abs(p)} % ${p > 0 ? "más" : "menos"} que en ${mesAnterior}`;
}

// --- Lo del mes, una tarjeta por moneda -------------------------------------------------------------------------------

export function DelMes({ estado, recargar }: { estado: EstadoDatos<CobroCifras>; recargar: () => void }) {
  if (estado.tipo === "cargando") {
    return <div className="grid shrink-0 grid-cols-1 gap-3 sm:grid-cols-2">{[0, 1].map((k) => <span key={k} aria-hidden className="h-[76px] rounded-[18px] bg-neutral-0 ring-1 ring-ink-100" />)}</div>;
  }
  if (estado.tipo !== "listo") return <div className="shrink-0 rounded-[18px] bg-neutral-0 p-4"><EstadoNoListo estado={estado} recargar={recargar} /></div>;
  const d = estado.datos;
  const mes = mesDe(d.mes);
  const anterior = MESES_LARGOS[(Number(d.mes.slice(5, 7)) + 10) % 12]!;
  return (
    <div className="grid shrink-0 grid-cols-1 gap-3 sm:grid-cols-2">
      {d.por_moneda.map((m) => <Moneda key={m.moneda} m={m} mes={mes} anterior={anterior} />)}
    </div>
  );
}

function Moneda({ m, mes, anterior }: { m: CobroMoneda; mes: string; anterior: string }) {
  const comparacion = contraAntes(Number(m.cobrado), Number(m.mes_anterior), anterior);
  return (
    <section aria-label={`${NOMBRE_MONEDA[m.moneda]} cobrados en ${mes}`} data-tarjeta=""
      className="flex min-w-0 flex-wrap items-end justify-between gap-x-4 gap-y-1 rounded-[18px] border border-ink-100 bg-neutral-0 px-4 py-3">
      <div className="min-w-0">
        <p className="font-sub text-[11px] font-semibold uppercase tracking-wider text-ink-500">{NOMBRE_MONEDA[m.moneda]} · cobrado en {mes}</p>
        <p className="font-sub text-2xl font-bold tabular-nums tracking-tight text-ink-900">{plata(m.cobrado, m.moneda)}</p>
      </div>
      <dl className={`flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-neutral-700 ${SI_ALCANZA}`}>
        <div><dt className="inline">Pagos </dt><dd className="inline font-semibold tabular-nums text-ink-900">{numero(m.cantidad)}</dd></div>
        <div><dt className="inline">Ticket promedio </dt><dd className="inline font-semibold tabular-nums text-ink-900">{m.ticket ? plata(m.ticket, m.moneda) : "—"}</dd></div>
        <div><dt className="inline">Devuelto </dt><dd className={`inline font-semibold tabular-nums ${m.devueltos ? "text-status-error" : "text-ink-900"}`}>{plata(m.devuelto, m.moneda)}</dd></div>
        {comparacion && <div className="basis-full sm:basis-auto"><dd className="inline">{comparacion}</dd></div>}
      </dl>
    </section>
  );
}

// --- Por mes ----------------------------------------------------------------------------------------------------------

export function PorMes({ estado, recargar }: { estado: EstadoDatos<CobroMes[]>; recargar: () => void }) {
  if (estado.tipo === "cargando") return <span aria-busy="true" className="min-h-[300px] flex-1 rounded-[18px] bg-neutral-0" />;
  if (estado.tipo !== "listo") return <div className="rounded-[18px] bg-neutral-0 p-4"><EstadoNoListo estado={estado} recargar={recargar} /></div>;
  return (
    <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 lg:grid-cols-2">
      {(["ARS", "USD"] as const).map((moneda) => <MesesDe key={moneda} meses={estado.datos} moneda={moneda} />)}
    </div>
  );
}

function MesesDe({ meses, moneda }: { meses: CobroMes[]; moneda: "ARS" | "USD" }) {
  const valores = meses.map((m) => Number(m[moneda].suma));
  const id = `meses-${moneda}`;
  const encabezado = (
    <Encabezado id={id} icono="moneda" etiqueta={NOMBRE_MONEDA[moneda]} titulo="¿Cuánto entró cada mes?" chico
      paraQue={`Lo cobrado en ${moneda === "ARS" ? "pesos" : "dólares"} en los últimos 12 meses, sin las devoluciones. Tocá una barra para ver el detalle.`} />
  );
  if (valores.every((v) => v === 0)) {
    return <Tarjeta aria-labelledby={id}>{encabezado}<Vacia titulo={`No entraron ${moneda === "ARS" ? "pesos" : "dólares"} en estos 12 meses.`} texto={moneda === "USD" ? "Los pagos en dólares llegan por Stripe o cargados como ventas fuera del sistema." : undefined} /></Tarjeta>;
  }
  const actual = meses[meses.length - 1]!;
  const previo = meses[meses.length - 2];
  const porMedio: Record<string, number> = {};
  for (const m of meses) for (const [medio, suma] of Object.entries(m[moneda].por_medio)) porMedio[medio] = (porMedio[medio] ?? 0) + Number(suma);
  const reparto = Object.entries(porMedio).sort((a, b) => b[1] - a[1]);
  const total12 = valores.reduce((a, v) => a + v, 0);
  const texto = (n: number) => plata(n.toFixed(2), moneda);
  return (
    <Tarjeta aria-labelledby={id}>
      {encabezado}
      <Lienzo min={180}>{(alto) => (
        <Barras valores={valores} alto={alto} resaltar={valores.length - 1} apagado="#B9C7D5"
          etiquetas={meses.map((m) => MESES_CORTOS[Number(m.mes.slice(5, 7)) - 1]!)}
          detalle={(k) => {
            const m = meses[k]!;
            const medios = Object.entries(m[moneda].por_medio).map(([medio, s]) => `${MEDIO_DE_PAGO[medio] ?? medio} ${plata(s, moneda)}`).join(" · ");
            return <>{mesDe(m.mes)}: <b>{plata(m[moneda].suma, moneda)}</b> en {numero(m[moneda].cantidad)} {m[moneda].cantidad === 1 ? "pago" : "pagos"}{medios ? <><br />{medios}</> : null}{Number(m[moneda].devuelto) > 0 ? <><br />Devuelto {plata(m[moneda].devuelto, moneda)}</> : null}</>;
          }} />
      )}</Lienzo>
      <ul className={`flex flex-wrap gap-x-4 gap-y-1 text-xs text-neutral-700 ${SI_ALCANZA}`} aria-label="En 12 meses, por medio de pago">
        {reparto.map(([medio, suma]) => (
          <li key={medio}><span className="font-semibold text-ink-900">{MEDIO_DE_PAGO[medio] ?? medio}</span> {texto(suma)} ({Math.round((suma / total12) * 100)} %)</li>
        ))}
      </ul>
      <Conclusion>{pegar(`En ${mesDe(actual.mes)} van ${plata(actual[moneda].suma, moneda)}${previo ? `; en ${mesDe(previo.mes)} entraron ${plata(previo[moneda].suma, moneda)}` : ""}.`)}</Conclusion>
    </Tarjeta>
  );
}

// --- Por curso --------------------------------------------------------------------------------------------------------

export function PorCurso({ estado, recargar, filtrar }: { estado: EstadoDatos<CobroCursos>; recargar: () => void; filtrar: (curso: number) => void }) {
  if (estado.tipo === "cargando") return <span aria-busy="true" className="min-h-[300px] flex-1 rounded-[18px] bg-neutral-0" />;
  if (estado.tipo !== "listo") return <div className="rounded-[18px] bg-neutral-0 p-4"><EstadoNoListo estado={estado} recargar={recargar} /></div>;
  return (
    <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 lg:grid-cols-2">
      {(["ARS", "USD"] as const).map((moneda) => <CursosDe key={moneda} datos={estado.datos[moneda]} moneda={moneda} filtrar={filtrar} />)}
    </div>
  );
}

function CursosDe({ datos, moneda, filtrar }: { datos: CobroCursos["ARS"]; moneda: "ARS" | "USD"; filtrar: (curso: number) => void }) {
  const id = `cursos-${moneda}`;
  const max = Math.max(1, ...datos.cursos.map((c) => Number(c.suma)));
  return (
    <Tarjeta aria-labelledby={id}>
      <Encabezado id={id} icono="cursos" etiqueta={NOMBRE_MONEDA[moneda]} titulo="¿Qué cursos dejaron más?" chico
        paraQue={`Lo cobrado en ${moneda === "ARS" ? "pesos" : "dólares"} por curso en los últimos 12 meses, sin devoluciones. Tocá un curso para ver sus pagos.`} />
      {datos.cursos.length === 0 ? (
        <Vacia titulo={`Ningún curso cobrado en ${moneda === "ARS" ? "pesos" : "dólares"} en estos 12 meses.`} />
      ) : (
        <div className={`min-h-0 flex-1 ${SCROLL_FINO}`}>
          <table className="w-full table-fixed text-sm">
            <caption className="sr-only">Cobrado por curso en {moneda === "ARS" ? "pesos" : "dólares"}</caption>
            <thead>
              <tr className="text-left font-sub text-xs font-semibold text-neutral-700">
                <th scope="col" className="pb-2 font-semibold">Curso</th>
                <th scope="col" className="w-20 pb-2 text-right font-semibold">Lugares</th>
                <th scope="col" className="w-32 pb-2 text-right font-semibold sm:w-36">Cobrado</th>
              </tr>
            </thead>
            <tbody>
              {datos.cursos.map((c, i) => (
                <tr key={c.id} className="border-t border-ink-100">
                  <td className="py-1.5 pr-2">
                    <button type="button" onClick={() => filtrar(c.id)} title={c.curso}
                      className="group flex w-full min-w-0 flex-col gap-1 rounded-[8px] py-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-brand-500">
                      <span className="block truncate font-semibold text-ink-900 [@media(hover:hover)]:group-hover:underline"><span className="font-mono text-xs text-neutral-700">{c.codigo}</span> {c.curso}</span>
                      <span aria-hidden className="block h-1.5 rounded-full bg-ink-50">
                        <span className={`block h-full rounded-full ${i === 0 ? "bg-brand-500" : "bg-ink-200"}`} style={{ width: `${Math.max(2, (Number(c.suma) / max) * 100)}%` }} />
                      </span>
                    </button>
                  </td>
                  <td className="py-1.5 text-right tabular-nums text-neutral-700">{numero(c.lugares)}</td>
                  <td className="py-1.5 text-right font-sub font-semibold tabular-nums text-ink-900">{plata(c.suma, moneda)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {datos.resto_cursos > 0 && (
            <p className="mt-2 text-xs text-neutral-700">Y {numero(datos.resto_cursos)} {datos.resto_cursos === 1 ? "curso más" : "cursos más"}: {plata(datos.resto, moneda)}.</p>
          )}
        </div>
      )}
    </Tarjeta>
  );
}
