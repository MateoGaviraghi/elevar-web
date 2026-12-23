"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useMemo, useState, type ReactNode } from "react";
import { FilaAviso } from "@/components/admin/avisos";
import { EstadoNoListo, type EstadoDatos } from "@/components/admin/datos";
import { useDatosRecordados } from "@/components/admin/lista/memoria";
import { numero } from "@/components/admin/inicio/graficos";
import { hace } from "@/components/admin/inicio/piezas";
import { Banda, CifraFiltro } from "@/components/admin/lista/Banda";
import { BarraFiltros, Buscador, Limpiar, Menu, Pastilla, type Opcion } from "@/components/admin/lista/BarraFiltros";
import { BotonAccion, Rotulo } from "@/components/admin/lista/Botones";
import { useAviso } from "@/components/admin/lista/Ficha";
import { Paginacion, TAMANOS } from "@/components/admin/lista/Paginacion";
import { ChipPunto, Tabla, Vacia, type Columna } from "@/components/admin/lista/Tabla";
import { FichaOrden, espera, estadoDe, textoDevuelta } from "@/components/admin/ordenes/FichaOrden";
import { avisarContadores } from "@/components/admin/shell";
import { panel } from "@/lib/admin/api";
import { MEDIO_DE_PAGO, fechaHora, plata } from "@/lib/admin/formato";
import type { EstadoOrden, OrdenCifras, OrdenDetalle, OrdenFila } from "@/lib/admin/tipos";
import { gsap, prefersReducedMotion } from "@/lib/gsap";

/**
 * Órdenes (2026-11-25), con la forma del portal CESS como Consultas (D-003, D-004): banda azul con cuatro cifras
 * que filtran y lo cobrado en el mes por moneda; la barra de filtros; la tabla en su tarjeta con la paginación
 * abajo; tocar una fila abre la tarjeta de la orden, que crece desde la fila (↑ ↓ recorren, Esc cierra).
 * La tarjeta: a la izquierda los cursos con sus participantes, el comprador y el pago; a la derecha «Dar acceso»
 * (pide confirmar: no se deshace), escribirle (correo propio o WhatsApp) y las notas internas.
 * Una orden devuelta en Mercado Pago o Stripe queda marcada «Devuelta» (su estado no cambia).
 */

const POR_DEFECTO = { estado: "PAID", medio: "", curso: "", fecha: "", q: "", pagina: "1", por: "10", ver: "", accion: "" };
type Clave = keyof typeof POR_DEFECTO;

const ESTADOS: Opcion<string>[] = [
  { valor: "PAID", texto: "Falta dar acceso" },
  { valor: "FULFILLED", texto: "Cumplidas" },
  { valor: "ESPERAN_COMPROBANTE", texto: "Esperan comprobante" },
  { valor: "SIN_COMPLETAR", texto: "Sin completar" },
  { valor: "PENDING", texto: "Pendientes de pago" },
  { valor: "FAILED", texto: "Pago rechazado" },
  { valor: "CANCELLED", texto: "Canceladas" },
  { valor: "DEVUELTAS", texto: "Devueltas" },
  { valor: "A_REVISAR", texto: "A revisar" },
  { valor: "TODAS", texto: "Todas" },
];
const MEDIOS: Opcion<string>[] = [
  { valor: "", texto: "Todos" },
  { valor: "MERCADOPAGO", texto: "Mercado Pago" },
  { valor: "STRIPE", texto: "Stripe" },
  { valor: "MANUAL", texto: "Fuera del sistema" },
  { valor: "TRANSFER", texto: "Transferencia" },
  { valor: "WESTERNUNION", texto: "Western Union" },
];
const FECHAS: Opcion<string>[] = [
  { valor: "", texto: "Siempre" },
  { valor: "hoy", texto: "Hoy" },
  { valor: "7", texto: "Últimos 7 días" },
  { valor: "30", texto: "Últimos 30 días" },
  { valor: "90", texto: "Últimos 90 días" },
];
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

function diaAtras(dias: number): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Argentina/Cordoba" }).format(new Date(Date.now() - dias * 86_400_000));
}
function rangoDe(fecha: string): { desde?: string; hasta?: string } {
  if (fecha === "hoy") return { desde: diaAtras(0), hasta: diaAtras(0) };
  if (["7", "30", "90"].includes(fecha)) return { desde: diaAtras(Number(fecha) - 1) };
  return {};
}

const iniciales = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join("") || "·";
/** Pagada, sin acceso y con el plazo vencido. El plazo lo calcula el servidor (D-027). */
const demorada = (o: OrdenFila) => espera(o) && Date.now() > new Date(o.vence).getTime();
/** Mientras espera: cuándo pagó o, si es toda en vivo, cuándo empieza. */
const cuando = (o: OrdenFila) => o.empieza
  ? `${new Date(o.empieza).getTime() > Date.now() ? "Empieza" : "Empezó"} el\u00A0${fechaHora(o.empieza).slice(0, 10)}`
  : `Pagó ${hace(o.paid_at ?? o.created_at)}`;

function Ordenes() {
  const params = useSearchParams();
  const pathname = usePathname();
  const v = useMemo(() => {
    const r = { ...POR_DEFECTO };
    for (const k of Object.keys(POR_DEFECTO) as Clave[]) r[k] = params.get(k) ?? POR_DEFECTO[k];
    return r;
  }, [params]);
  const pagina = Math.max(1, Number.parseInt(v.pagina, 10) || 1);
  const por = (TAMANOS as readonly number[]).includes(Number(v.por)) ? Number(v.por) : 10;

  const enlace = useCallback((cambios: Partial<Record<Clave, string>>) => {
    const nuevos = new URLSearchParams(params.toString());
    if (Object.keys(cambios).some((k) => !["pagina", "por", "ver", "accion"].includes(k))) nuevos.delete("pagina");
    for (const [k, val] of Object.entries(cambios) as [Clave, string][]) {
      if (val === POR_DEFECTO[k]) nuevos.delete(k);
      else nuevos.set(k, val);
    }
    const texto = nuevos.toString();
    return texto ? `${pathname}?${texto}` : pathname;
  }, [params, pathname]);
  // La dirección cambia sin pedirle nada al servidor (15-MEMORY 2026-11-25: router.replace se sentía «tildado»).
  const ir = useCallback((cambios: Partial<Record<Clave, string>>) => window.history.replaceState(null, "", enlace(cambios)), [enlace]);

  const [version, setVersion] = useState(0);
  // Cambios en los avisos desde la tarjeta: se vuelven a pedir la banda y la lista, sin volver a pedir la tarjeta.
  const [avisosVersion, setAvisosVersion] = useState(0);
  // Las que esperan el acceso, primero la que vence antes (D-027); el resto, de la más nueva a la más vieja.
  const orden = v.estado === "PAID" ? "urgentes" : "nuevas";
  const claveLista = [v.estado, v.medio, v.curso, v.fecha, v.q, pagina, por, version, avisosVersion].join("|");
  const lista = useDatosRecordados(
    () => panel.ordenes({ estado: v.estado, medio: v.medio, curso: v.curso, q: v.q, orden, ...rangoDe(v.fecha), page: pagina, page_size: por }),
    [claveLista],
  );
  const cifras = useDatosRecordados(() => panel.ordenCifras(), [version, avisosVersion]);
  // Los pagos que no son de ninguna orden se ven arriba de la lista con el filtro «A revisar» (2026-11-27).
  const hayPagosSinOrden = cifras.estado.tipo === "listo" && cifras.estado.datos.pagos_sin_orden > 0;
  const avisos = useDatosRecordados(
    () => (v.estado === "A_REVISAR" && hayPagosSinOrden ? panel.avisos() : Promise.resolve([])),
    [v.estado, hayPagosSinOrden, version, avisosVersion],
  );
  const sinOrden = avisos.estado.tipo === "listo" ? avisos.estado.datos.filter((a) => !a.orden) : [];
  const cursos = useDatosRecordados(() => panel.cursos({ page_size: 100 }), []);
  const { aviso, avisar } = useAviso();

  const filas = lista.estado.tipo === "listo" ? lista.estado.datos.results : [];
  const total = lista.estado.tipo === "listo" ? lista.estado.datos.count : 0;
  const hayFiltros = v.medio !== "" || v.curso !== "" || v.fecha !== "" || v.q !== "" || v.estado !== "PAID";
  const opcionesCurso: Opcion<string>[] = [
    { valor: "", texto: "Todos" },
    ...(cursos.estado.tipo === "listo" ? cursos.estado.datos.results.map((c) => ({ valor: String(c.id), texto: `${c.code} · ${c.title}` })) : []),
  ];

  /** Después de dar acceso: la fila se pliega si deja de entrar en el filtro, y todo se vuelve a pedir. */
  const cumplida = useCallback(async (o: OrdenDetalle) => {
    if (v.estado === "PAID" && !prefersReducedMotion()) {
      await gsap.to(`[data-fila="${o.public_id}"]`, { opacity: 0, x: 18, duration: 0.22, ease: "power2.in" });
    }
    setVersion((n) => n + 1);
    avisarContadores();
    avisar(`#${o.numero} de ${o.buyer_name}: cumplida.`);
  }, [avisar, v.estado]);

  const idx = filas.findIndex((f) => f.public_id === v.ver);
  const [mostrada, setMostrada] = useState(v.ver);
  if (v.ver && v.ver !== mostrada) setMostrada(v.ver);
  const cerrarFicha = useCallback(() => ir({ ver: "", accion: "" }), [ir]);
  const alSalir = useCallback(() => {
    const id = mostrada;
    setMostrada("");
    [...document.querySelectorAll<HTMLElement>(`[data-abrir="${id}"]`)].find((b) => b.offsetParent !== null)?.focus();
  }, [mostrada]);
  const filaDe = useCallback((id: string) => () => {
    const el = [...document.querySelectorAll<HTMLElement>(`[data-fila="${id}"]`)].find((f) => f.offsetParent !== null);
    return el?.getBoundingClientRect() ?? null;
  }, []);

  const columnas: Columna<OrdenFila>[] = [
    { titulo: "Comprador", celda: (o) => <Comprador o={o} />, flexible: true },
    {
      titulo: "Orden", ocultar: "hidden xl:table-cell", centro: true,
      celda: (o) => (
        <span className="block whitespace-nowrap">
          <span className="block font-mono text-sm font-semibold text-ink-900">#{o.numero}</span>
          <span className="block text-xs tabular-nums text-neutral-700">{fechaHora(o.created_at)}</span>
        </span>
      ),
    },
    {
      titulo: "Total", centro: true,
      celda: (o) => (
        <span className="block whitespace-nowrap">
          <span className={`block font-sub text-sm font-semibold tabular-nums ${o.refunded_at ? "text-neutral-500 line-through" : "text-ink-900"}`}>{plata(o.total, o.currency)}</span>
          <span className="block text-xs text-neutral-700">{MEDIO_DE_PAGO[o.payment_method] ?? o.payment_method}</span>
        </span>
      ),
    },
    { titulo: "Estado", celda: (o) => <EstadoFila o={o} />, centro: true, ocultar: "hidden md:table-cell" },
    {
      titulo: "Acciones", centro: true,
      celda: (o) => espera(o)
        ? <BotonAccion icono="llave" variante="marca" onClick={() => ir({ ver: o.public_id, accion: "acceso" })} etiqueta={`Dar acceso a ${o.buyer_name}`}>Dar acceso</BotonAccion>
        : <BotonAccion icono="sobre" onClick={() => ir({ ver: o.public_id, accion: "escribir" })} etiqueta={`Escribirle a ${o.buyer_name}`}>Escribirle</BotonAccion>,
    },
  ];

  const pastillas: ReactNode[] = [];
  if (v.estado !== "PAID") pastillas.push(<Pastilla key="e" texto={`Estado: ${ESTADOS.find((o) => o.valor === v.estado)?.texto ?? v.estado}`} onQuitar={() => ir({ estado: "PAID" })} />);
  if (v.medio) pastillas.push(<Pastilla key="m" texto={`Medio: ${MEDIO_DE_PAGO[v.medio] ?? v.medio}`} onQuitar={() => ir({ medio: "" })} />);
  if (v.curso) pastillas.push(<Pastilla key="c" texto={`Curso: ${opcionesCurso.find((o) => o.valor === v.curso)?.texto.split(" · ")[0] ?? v.curso}`} onQuitar={() => ir({ curso: "" })} />);
  if (v.fecha) pastillas.push(<Pastilla key="f" texto={FECHAS.find((o) => o.valor === v.fecha)?.texto ?? v.fecha} onQuitar={() => ir({ fecha: "" })} />);
  if (v.q) pastillas.push(<Pastilla key="q" texto={`«${v.q}»`} onQuitar={() => ir({ q: "" })} />);
  const limpiar = () => ir({ estado: "PAID", medio: "", curso: "", fecha: "", q: "" });

  return (
    <div className="mx-auto flex w-full max-w-[1480px] flex-col gap-3 xl:h-[calc(100dvh-4rem)]">
      <Banda sobre="Atender" titulo="Órdenes" cinco
        contador={cifras.estado.tipo === "listo" ? `${numero(cifras.estado.datos.falta_acceso)} para dar acceso` : undefined}
        derecha={<Cobrado estado={cifras.estado} />}>
        <Cifras estado={cifras.estado} v={v} enlace={enlace} />
      </Banda>

      <div className="flex min-h-0 flex-1 flex-col gap-3">
        <BarraFiltros pastillas={pastillas.length ? <>{pastillas}<Limpiar onLimpiar={limpiar} /></> : undefined}>
          <Buscador etiqueta="Buscar por nombre o número" valor={v.q} onCambiar={(q) => ir({ q })} />
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:flex">
            <Menu etiqueta="Estado" valor={v.estado} opciones={ESTADOS} porDefecto="PAID" onCambiar={(estado) => ir({ estado })} />
            <Menu etiqueta="Medio" valor={v.medio} opciones={MEDIOS} porDefecto="" onCambiar={(medio) => ir({ medio })} />
            <Menu etiqueta="Curso" valor={v.curso} opciones={opcionesCurso} porDefecto="" onCambiar={(curso) => ir({ curso })} />
            <Menu etiqueta="Fecha" valor={v.fecha} opciones={FECHAS} porDefecto="" onCambiar={(fecha) => ir({ fecha })} />
          </div>
        </BarraFiltros>

        {sinOrden.length > 0 && (
          <section aria-label="Pagos sin orden" className="max-h-[38dvh] shrink-0 overflow-auto overscroll-contain rounded-[18px] border-2 border-ink-200 bg-neutral-0 p-4 [scrollbar-width:thin]">
            <Rotulo>{sinOrden.length === 1 ? "1 pago sin orden" : `${sinOrden.length} pagos sin orden`}</Rotulo>
            <ul className="mt-2 flex flex-col divide-y divide-ink-100">
              {sinOrden.map((a) => <FilaAviso key={a.clave} a={a} avisar={avisar} onCambio={() => setAvisosVersion((n) => n + 1)} />)}
            </ul>
          </section>
        )}

        {lista.estado.tipo !== "listo" && lista.estado.tipo !== "cargando" ? (
          <div className="min-h-0 flex-1 overflow-auto rounded-[18px] border border-ink-100 bg-neutral-0 p-4">
            <EstadoNoListo estado={lista.estado} recargar={lista.recargar} />
          </div>
        ) : (
          <Tabla etiqueta="Órdenes" filas={filas} columnas={columnas} clave={(o) => o.public_id} activa={v.ver || null}
            alAbrir={(o) => ir({ ver: o.public_id, accion: "" })} movil={(o) => <FilaMovil o={o} />} cargando={lista.estado.tipo === "cargando"}
            vacio={v.estado === "A_REVISAR"
              ? <Vacia titulo={sinOrden.length ? "Ninguna orden para revisar." : "Nada para revisar."} texto="Cuando un pago tenga un problema, aparece acá." />
              : hayFiltros
              ? <Vacia titulo="No hay órdenes con estos filtros." texto="Probá con otro estado, otro medio u otra fecha." accion={<Limpiar onLimpiar={limpiar} />} />
              : <Vacia titulo="Todo al día." texto="No queda ninguna orden pagada esperando el acceso." />}
            pie={total > 0 ? <Paginacion total={total} pagina={pagina} porPagina={por} onPagina={(n) => ir({ pagina: String(n) })} onPorPagina={(n) => ir({ por: String(n), pagina: "1" })} /> : undefined} />
        )}
      </div>

      {mostrada && (
        <FichaOrden id={mostrada} abierta={!!v.ver} fila={filas.find((f) => f.public_id === mostrada)} origen={filaDe(mostrada)} onSalida={alSalir}
          version={version} accion={v.accion} onCerrar={cerrarFicha} onCumplida={cumplida} avisar={avisar}
          onAvisos={() => { setAvisosVersion((n) => n + 1); avisarContadores(); }}
          onAnulada={(o) => { setVersion((n) => n + 1); avisarContadores(); avisar(`#${o.numero} de ${o.buyer_name}: venta anulada.`); }}
          posicion={idx >= 0 ? `${idx + 1} de ${filas.length}` : undefined}
          onAnterior={idx > 0 ? () => ir({ ver: filas[idx - 1]!.public_id, accion: "" }) : undefined}
          onSiguiente={idx >= 0 && idx < filas.length - 1 ? () => ir({ ver: filas[idx + 1]!.public_id, accion: "" }) : undefined} />
      )}
      {aviso}
    </div>
  );
}

// --- La banda --------------------------------------------------------------------------------------------

function Cifras({ estado, v, enlace }: { estado: EstadoDatos<OrdenCifras>; v: typeof POR_DEFECTO; enlace: (c: Partial<Record<Clave, string>>) => string }) {
  if (estado.tipo !== "listo") {
    return <>{[0, 1, 2, 3, 4].map((k) => <span key={k} aria-hidden className="h-16 rounded-[16px] bg-neutral-0/[0.06] ring-1 ring-neutral-0/10" />)}</>;
  }
  const d = estado.datos;
  const base = { pagina: "1", ver: "", accion: "", medio: "", curso: "" };
  const sinOtros = !v.medio && !v.curso;
  const elegida = (e: string) => sinOtros && v.estado === e;
  return (
    <>
      <CifraFiltro href={enlace({ ...base, estado: "PAID" })} icono="candado" nombre="Falta dar acceso" detalle="Pagaron y esperan el curso" valor={d.falta_acceso} elegida={elegida("PAID")}
        aviso={[
          d.demoradas ? `${numero(d.demoradas)} ${d.demoradas === 1 ? "atrasada" : "atrasadas"}` : "",
          // Transferencias o Western Union sin confirmar (D-020): van aparte, en el filtro «Esperan comprobante».
          d.esperan_comprobante ? `${numero(d.esperan_comprobante)} ${d.esperan_comprobante === 1 ? "espera" : "esperan"} comprobante` : "",
        ].filter(Boolean).join(" · ") || undefined} />
      <CifraFiltro href={enlace({ ...base, estado: "SIN_COMPLETAR" })} icono="reloj" nombre="Sin completar" detalle="No terminaron de pagar" valor={d.sin_completar} elegida={elegida("SIN_COMPLETAR")} />
      <CifraFiltro href={enlace({ ...base, estado: "FULFILLED" })} icono="inscripciones" nombre="Cumplidas" detalle="Ya tienen el curso" valor={d.cumplidas} elegida={elegida("FULFILLED")} />
      <CifraFiltro href={enlace({ ...base, estado: "DEVUELTAS" })} icono="moneda" nombre="Devueltas" detalle="Plata devuelta" valor={d.devueltas} elegida={elegida("DEVUELTAS")} />
      <CifraFiltro href={enlace({ ...base, estado: "A_REVISAR" })} icono="alerta" nombre="A revisar" detalle="Problemas de cobro" valor={d.a_revisar + d.pagos_sin_orden} elegida={elegida("A_REVISAR")}
        className="col-span-2 xl:col-span-1"
        aviso={d.pagos_sin_orden ? `${numero(d.pagos_sin_orden)} ${d.pagos_sin_orden === 1 ? "pago" : "pagos"} sin orden` : undefined} />
    </>
  );
}

/** Lo cobrado en el mes, una línea por moneda: nunca se suman pesos con dólares. */
function Cobrado({ estado }: { estado: EstadoDatos<OrdenCifras> }) {
  if (estado.tipo !== "listo") return <span aria-hidden className="block h-11 w-56 rounded-[14px] bg-neutral-0/[0.06]" />;
  const filas = estado.datos.cobrado_mes;
  const mes = MESES[Number(new Intl.DateTimeFormat("en", { timeZone: "America/Argentina/Cordoba", month: "numeric" }).format(new Date())) - 1];
  return (
    <div className="flex flex-col gap-0.5 rounded-[14px] bg-neutral-0/[0.06] px-4 py-2 ring-1 ring-neutral-0/10 lg:items-end lg:text-right">
      <span className="font-sub text-[11px] font-semibold uppercase tracking-wider text-neutral-0/70">Cobrado en {mes}</span>
      <span className="flex flex-wrap items-baseline gap-x-3 font-sub text-lg font-bold tabular-nums lg:justify-end">
        {filas.length ? filas.map((f) => <span key={f.moneda}>{plata(f.suma, f.moneda)}</span>) : <span>{plata("0")}</span>}
      </span>
    </div>
  );
}

// --- Las celdas -------------------------------------------------------------------------------------------

function Comprador({ o }: { o: OrdenFila }) {
  return (
    <span className="flex min-w-0 items-center gap-3">
      <span aria-hidden className={`inline-grid h-9 w-9 shrink-0 place-items-center rounded-full font-sub text-xs font-semibold ${demorada(o) ? "bg-brand-500 text-neutral-0" : "bg-ink-50 text-ink-900 ring-1 ring-ink-100"}`}>
        {iniciales(o.buyer_name)}
      </span>
      <span className="min-w-0">
        <span className="block truncate font-semibold text-ink-900" title={o.buyer_name}>{o.buyer_name}</span>
        <span className="block truncate text-xs text-neutral-700" title={o.cursos.join(" · ")}>{o.cursos.join(" · ") || "Sin cursos"}</span>
      </span>
    </span>
  );
}

function EstadoFila({ o }: { o: OrdenFila }) {
  if (o.refunded_at) return <ChipPunto texto={textoDevuelta(o)} tono="peligro" />;
  return (
    <span className="inline-flex flex-col items-center gap-1">
      <ChipPunto texto={estadoDe(o).texto} tono={estadoDe(o).tono} />
      {espera(o) && o.paid_at && <span className={`whitespace-nowrap font-sub text-xs font-semibold ${demorada(o) ? "text-status-error" : o.empieza ? "text-neutral-700" : "text-brand-600"}`}>{cuando(o)}</span>}
    </span>
  );
}

function FilaMovil({ o }: { o: OrdenFila }) {
  return (
    <span className="flex flex-col gap-1.5">
      <Comprador o={o} />
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1 pl-12 text-xs text-neutral-700">
        {o.refunded_at ? <ChipPunto texto={textoDevuelta(o)} tono="peligro" /> : <ChipPunto texto={estadoDe(o).texto} tono={estadoDe(o).tono} />}
        <span className="font-sub text-sm font-semibold text-ink-900">{plata(o.total, o.currency)}</span>
      </span>
      <span className="pl-12 text-xs text-neutral-700">
        <span className="font-mono">#{o.numero}</span> · {MEDIO_DE_PAGO[o.payment_method] ?? o.payment_method} · {espera(o) && o.empieza ? <span className={`whitespace-nowrap ${demorada(o) ? "font-semibold text-status-error" : ""}`}>{cuando(o)}</span> : hace(o.paid_at ?? o.created_at)}
      </span>
    </span>
  );
}

export default function OrdenesPage() {
  return (
    <Suspense>
      <Ordenes />
    </Suspense>
  );
}
