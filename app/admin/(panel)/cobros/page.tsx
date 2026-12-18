"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import { DelMes, MESES_LARGOS, PorCurso, PorMes } from "@/components/admin/cobros/Vistas";
import { FormularioVenta } from "@/components/admin/cobros/FormularioVenta";
import { EstadoNoListo, type EstadoDatos } from "@/components/admin/datos";
import { numero } from "@/components/admin/inicio/graficos";
import { Banda, CifraFiltro, Pestanas } from "@/components/admin/lista/Banda";
import { BarraFiltros, Buscador, Limpiar, Menu, Pastilla, type Opcion } from "@/components/admin/lista/BarraFiltros";
import { BotonAccion, BotonFicha } from "@/components/admin/lista/Botones";
import { useAviso } from "@/components/admin/lista/Ficha";
import { useDatosRecordados } from "@/components/admin/lista/memoria";
import { Paginacion, TAMANOS } from "@/components/admin/lista/Paginacion";
import { ChipPunto, Tabla, Vacia, type Columna } from "@/components/admin/lista/Tabla";
import { FichaOrden } from "@/components/admin/ordenes/FichaOrden";
import { avisarContadores } from "@/components/admin/shell";
import { panel } from "@/lib/admin/api";
import { FORMA_MANUAL, MEDIO_DE_PAGO, fechaHora, plata } from "@/lib/admin/formato";
import type { CobroCifras, CobroFila, EstadoCobro, OrdenDetalle } from "@/lib/admin/tipos";

/**
 * Cobros (2026-11-27, D-011), con la forma del portal CESS como las otras listas: banda azul con cuatro cifras que
 * filtran (lo del mes), las pestañas Lista · Por mes · Por curso y «Cargar una venta a mano»; abajo, lo cobrado en
 * el mes en una tarjeta por moneda (pesos y dólares nunca se suman). La lista son los pagos: tocar una
 * fila abre la tarjeta de su orden acá mismo (D-018; antes llevaba a Órdenes). La planilla para el contador baja lo filtrado.
 */

const POR_DEFECTO = { vista: "lista", estado: "COBRADOS", medio: "", moneda: "", curso: "", fecha: "mes", q: "", pagina: "1", por: "10", venta: "", ver: "" };
type Clave = keyof typeof POR_DEFECTO;
type Vista = "lista" | "meses" | "cursos";
const VISTAS: readonly { id: Vista; texto: string }[] = [{ id: "lista", texto: "Lista" }, { id: "meses", texto: "Por mes" }, { id: "cursos", texto: "Por curso" }];
const ESTADOS: Opcion<EstadoCobro>[] = [
  { valor: "COBRADOS", texto: "Cobrados" }, { valor: "DEVUELTOS", texto: "Devueltos" }, { valor: "A_MANO", texto: "Fuera del sistema" }, { valor: "TODOS", texto: "Todos" },
];
const MEDIOS: Opcion<string>[] = [{ valor: "", texto: "Todos" }, { valor: "MERCADOPAGO", texto: "Mercado Pago" }, { valor: "STRIPE", texto: "Stripe" }, { valor: "MANUAL", texto: "Fuera del sistema" }, { valor: "TRANSFER", texto: "Transferencia" }, { valor: "WESTERNUNION", texto: "Western Union" }];
const MONEDAS: Opcion<string>[] = [{ valor: "", texto: "Las dos" }, { valor: "ARS", texto: "Pesos" }, { valor: "USD", texto: "Dólares" }];
const FECHAS: Opcion<string>[] = [
  { valor: "mes", texto: "Este mes" }, { valor: "anterior", texto: "El mes pasado" }, { valor: "90", texto: "Últimos 90 días" },
  { valor: "anio", texto: "Últimos 12 meses" }, { valor: "", texto: "Siempre" },
];
const ZONA = "America/Argentina/Cordoba";

function hoy(): { anio: number; mes: number; dia: string } {
  const d = new Intl.DateTimeFormat("sv-SE", { timeZone: ZONA }).format(new Date());
  return { anio: Number(d.slice(0, 4)), mes: Number(d.slice(5, 7)), dia: d };
}
const primeroDe = (anio: number, mes: number) => {
  const m = ((mes - 1) % 12 + 12) % 12;
  const a = anio + Math.floor((mes - 1) / 12);
  return `${a}-${String(m + 1).padStart(2, "0")}-01`;
};
const diaAtras = (dias: number) => new Intl.DateTimeFormat("sv-SE", { timeZone: ZONA }).format(new Date(Date.now() - dias * 86_400_000));

/** El período del filtro Fecha, en días de Argentina (`hasta` incluye el día). */
function rangoDe(fecha: string): { desde?: string; hasta?: string } {
  const h = hoy();
  if (fecha === "mes") return { desde: primeroDe(h.anio, h.mes) };
  if (fecha === "anterior") {
    const fin = new Date(`${primeroDe(h.anio, h.mes)}T12:00:00`);
    fin.setDate(fin.getDate() - 1);
    return { desde: primeroDe(h.anio, h.mes - 1), hasta: fin.toISOString().slice(0, 10) };
  }
  if (fecha === "90") return { desde: diaAtras(89) };
  if (fecha === "anio") return { desde: primeroDe(h.anio, h.mes - 11) };
  return {};
}

function Cobros() {
  const params = useSearchParams();
  const pathname = usePathname();
  const v = useMemo(() => {
    const r = { ...POR_DEFECTO };
    for (const k of Object.keys(POR_DEFECTO) as Clave[]) r[k] = params.get(k) ?? POR_DEFECTO[k];
    return r;
  }, [params]);
  const vista: Vista = VISTAS.some((x) => x.id === v.vista) ? (v.vista as Vista) : "lista";
  const pagina = Math.max(1, Number.parseInt(v.pagina, 10) || 1);
  const por = (TAMANOS as readonly number[]).includes(Number(v.por)) ? Number(v.por) : 10;

  const enlace = useCallback((cambios: Partial<Record<Clave, string>>) => {
    const nuevos = new URLSearchParams(params.toString());
    if (Object.keys(cambios).some((k) => !["pagina", "por", "venta", "vista", "ver"].includes(k))) nuevos.delete("pagina");
    for (const [k, val] of Object.entries(cambios) as [Clave, string][]) {
      if (val === POR_DEFECTO[k]) nuevos.delete(k);
      else nuevos.set(k, val);
    }
    const texto = nuevos.toString();
    return texto ? `${pathname}?${texto}` : pathname;
  }, [params, pathname]);
  // La dirección cambia sin pedirle nada al servidor (15-MEMORY 2026-11-25).
  const ir = useCallback((cambios: Partial<Record<Clave, string>>) => window.history.replaceState(null, "", enlace(cambios)), [enlace]);

  const [version, setVersion] = useState(0);
  const filtro = { estado: v.estado, medio: v.medio, moneda: v.moneda, curso: v.curso, q: v.q, ...rangoDe(v.fecha) };
  const claveLista = [v.estado, v.medio, v.moneda, v.curso, v.fecha, v.q, pagina, por, version].join("|");
  const lista = useDatosRecordados(() => (vista === "lista" ? panel.cobros({ ...filtro, page: pagina, page_size: por }) : Promise.resolve(null)), [claveLista, vista]);
  const cifras = useDatosRecordados(() => panel.cobroCifras(), [version]);
  const meses = useDatosRecordados(() => (vista === "meses" ? panel.cobroMeses() : Promise.resolve([])), [vista, version]);
  const cursosCobrados = useDatosRecordados(() => (vista === "cursos" ? panel.cobroCursos() : Promise.resolve({ ARS: { cursos: [], resto: "0.00", resto_cursos: 0 }, USD: { cursos: [], resto: "0.00", resto_cursos: 0 } })), [vista, version]);
  const cursos = useDatosRecordados(() => panel.cursos({ page_size: 100 }), []);
  const { aviso, avisar } = useAviso();

  const datosLista = lista.estado.tipo === "listo" ? lista.estado.datos : null;
  const filas = datosLista?.results ?? [];
  const total = datosLista?.count ?? 0;
  const hayFiltros = v.medio !== "" || v.moneda !== "" || v.curso !== "" || v.fecha !== "mes" || v.q !== "" || v.estado !== "COBRADOS";
  const opcionesCurso: Opcion<string>[] = [
    { valor: "", texto: "Todos" },
    ...(cursos.estado.tipo === "listo" ? cursos.estado.datos.results.map((c) => ({ valor: String(c.id), texto: `${c.code} · ${c.title}` })) : []),
  ];

  // «Cargar una venta a mano»: la tarjeta crece desde el botón.
  const origenVenta = useRef<HTMLElement | null>(null);
  const [ventaMostrada, setVentaMostrada] = useState(v.venta === "nueva");
  if (v.venta === "nueva" && !ventaMostrada) setVentaMostrada(true);
  const abrirVenta = () => ir({ venta: "nueva" });
  const cargada = (o: OrdenDetalle) => {
    ir({ venta: "" });
    setVersion((n) => n + 1);
    avisarContadores();
    avisar(`Venta cargada: #${o.numero} de ${o.buyer_name}, ${plata(o.total, o.currency)}. Está en Órdenes, esperando el acceso.`);
  };

  // La tarjeta de la orden se abre acá, desde la fila, y al cerrarla quedan los mismos filtros (D-018).
  const idx = filas.findIndex((f) => f.public_id === v.ver);
  const [mostrada, setMostrada] = useState(v.ver);
  if (v.ver && v.ver !== mostrada) setMostrada(v.ver);
  const cerrarFicha = useCallback(() => ir({ ver: "" }), [ir]);
  const alSalir = useCallback(() => {
    const id = mostrada;
    setMostrada("");
    [...document.querySelectorAll<HTMLElement>(`[data-abrir="${id}"]`)].find((b) => b.offsetParent !== null)?.focus();
  }, [mostrada]);
  const filaDe = useCallback((id: string) => () => {
    const el = [...document.querySelectorAll<HTMLElement>(`[data-fila="${id}"]`)].find((f) => f.offsetParent !== null);
    return el?.getBoundingClientRect() ?? null;
  }, []);
  /** Algo cambió desde la tarjeta (acceso, anulación o un aviso): se vuelven a pedir la lista, las cifras y el menú. */
  const recargar = () => {
    setVersion((n) => n + 1);
    avisarContadores();
  };

  const columnas: Columna<CobroFila>[] = [
    { titulo: "Comprador", celda: (c) => <Comprador c={c} />, flexible: true },
    {
      titulo: "Cobro", ocultar: "hidden md:table-cell", centro: true,
      celda: (c) => (
        <span className="block whitespace-nowrap">
          <span className="block text-sm tabular-nums text-ink-900">{fechaHora(c.paid_at)}</span>
          <span className="block font-mono text-xs text-neutral-700">#{c.numero}</span>
        </span>
      ),
    },
    {
      titulo: "Monto", centro: true,
      celda: (c) => (
        <span className="block whitespace-nowrap">
          <span className={`block font-sub text-sm font-semibold tabular-nums ${c.refunded_at ? "text-neutral-500 line-through" : "text-ink-900"}`}>{plata(c.total, c.currency)}</span>
          <span className="block text-xs text-neutral-700" title={medioDe(c)}>{MEDIO_DE_PAGO[c.payment_method] ?? c.payment_method}</span>
        </span>
      ),
    },
    { titulo: "Estado", celda: (c) => <EstadoCobroChip c={c} />, centro: true, ocultar: "hidden xl:table-cell" },
    {
      titulo: "Acciones", centro: true,
      celda: (c) => <BotonAccion icono="abrir" onClick={() => ir({ ver: c.public_id })} etiqueta={`Ver la orden de ${c.buyer_name}`}>Ver la orden</BotonAccion>,
    },
  ];

  const pastillas: ReactNode[] = [];
  if (v.estado !== "COBRADOS") pastillas.push(<Pastilla key="e" texto={ESTADOS.find((o) => o.valor === v.estado)?.texto ?? v.estado} onQuitar={() => ir({ estado: "COBRADOS" })} />);
  if (v.moneda) pastillas.push(<Pastilla key="mo" texto={`Moneda: ${MONEDAS.find((o) => o.valor === v.moneda)?.texto ?? v.moneda}`} onQuitar={() => ir({ moneda: "" })} />);
  if (v.medio) pastillas.push(<Pastilla key="m" texto={`Medio: ${MEDIO_DE_PAGO[v.medio] ?? v.medio}`} onQuitar={() => ir({ medio: "" })} />);
  if (v.curso) pastillas.push(<Pastilla key="c" texto={`Curso: ${opcionesCurso.find((o) => o.valor === v.curso)?.texto.split(" · ")[0] ?? v.curso}`} onQuitar={() => ir({ curso: "" })} />);
  if (v.fecha !== "mes") pastillas.push(<Pastilla key="f" texto={FECHAS.find((o) => o.valor === v.fecha)?.texto ?? v.fecha} onQuitar={() => ir({ fecha: "mes" })} />);
  if (v.q) pastillas.push(<Pastilla key="q" texto={`«${v.q}»`} onQuitar={() => ir({ q: "" })} />);
  const limpiar = () => ir({ estado: "COBRADOS", medio: "", moneda: "", curso: "", fecha: "mes", q: "" });

  // Con poco alto la página se scrollea entera: 800 px dejan cuatro o cinco pagos en la lista (D-019).
  return (
    <div className="mx-auto flex w-full max-w-[1480px] flex-col gap-3 xl:h-[max(calc(100dvh-4rem),800px)]">
      <Banda sobre="Administración" titulo="Cobros"
        contador={cifras.estado.tipo === "listo" ? `${numero(cifras.estado.datos.cobrados)} ${cifras.estado.datos.cobrados === 1 ? "pago" : "pagos"} en ${MESES_LARGOS[Number(cifras.estado.datos.mes.slice(5, 7)) - 1]}` : undefined}
        derecha={
          <div className="flex flex-wrap items-center gap-2">
            <Pestanas etiqueta="Vistas de cobros" vistas={VISTAS} vista={vista} elegir={(x) => ir({ vista: x })} />
            <span ref={(el) => void (origenVenta.current = el)} className="inline-block">
              <BotonFicha onClick={abrirVenta} icono="mas">Cargar una venta fuera del sistema</BotonFicha>
            </span>
          </div>
        }>
        <Cifras estado={cifras.estado} v={v} enlace={enlace} />
      </Banda>

      <DelMes estado={cifras.estado} recargar={cifras.recargar} />

      {vista === "lista" ? (
        <div id="vista-lista" role="tabpanel" aria-labelledby="pestana-lista" className="flex min-h-0 flex-1 flex-col gap-3">
          <BarraFiltros pastillas={pastillas.length ? <>{pastillas}<Limpiar onLimpiar={limpiar} /></> : undefined}>
            <Buscador etiqueta="Buscar por nombre, número o comprobante" valor={v.q} onCambiar={(q) => ir({ q })} />
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:flex">
              <Menu etiqueta="Fecha" valor={v.fecha} opciones={FECHAS} porDefecto="mes" onCambiar={(fecha) => ir({ fecha })} />
              <Menu etiqueta="Moneda" valor={v.moneda} opciones={MONEDAS} porDefecto="" onCambiar={(moneda) => ir({ moneda })} />
              <Menu etiqueta="Medio" valor={v.medio} opciones={MEDIOS} porDefecto="" onCambiar={(medio) => ir({ medio })} />
              <Menu etiqueta="Curso" valor={v.curso} opciones={opcionesCurso} porDefecto="" onCambiar={(curso) => ir({ curso })} />
            </div>
          </BarraFiltros>

          {datosLista && total > 0 && (
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 px-1">
              <p className="text-sm text-neutral-700">
                <span className="font-semibold text-ink-900">{numero(total)} {total === 1 ? "pago" : "pagos"}</span>
                {datosLista.totales.map((t) => <span key={t.moneda}> · <span className="font-sub font-semibold tabular-nums text-ink-900">{plata(t.suma, t.moneda)}</span></span>)}
              </p>
              <BotonFicha variante="contorno" href={panel.urlExportarCobros(filtro)} icono="descargar">Descargar la planilla</BotonFicha>
            </div>
          )}

          {lista.estado.tipo !== "listo" && lista.estado.tipo !== "cargando" ? (
            <div className="min-h-0 flex-1 overflow-auto rounded-[18px] border border-ink-100 bg-neutral-0 p-4">
              <EstadoNoListo estado={lista.estado} recargar={lista.recargar} />
            </div>
          ) : (
            <Tabla etiqueta="Pagos" filas={filas} columnas={columnas} clave={(c) => c.public_id} alAbrir={(c) => ir({ ver: c.public_id })}
              movil={(c) => <FilaMovil c={c} />} cargando={lista.estado.tipo === "cargando"} activa={v.ver || null}
              vacio={hayFiltros
                ? <Vacia titulo="No hay pagos con estos filtros." texto="Probá con otra fecha, otra moneda u otro medio." accion={<Limpiar onLimpiar={limpiar} />} />
                : <Vacia titulo="Todavía no entró ningún pago este mes." texto="Cuando alguien pague en el sitio o cargues una venta fuera del sistema, aparece acá." accion={<BotonFicha onClick={abrirVenta} icono="mas">Cargar una venta fuera del sistema</BotonFicha>} />}
              pie={total > 0 ? <Paginacion total={total} pagina={pagina} porPagina={por} onPagina={(n) => ir({ pagina: String(n) })} onPorPagina={(n) => ir({ por: String(n), pagina: "1" })} /> : undefined} />
          )}
        </div>
      ) : vista === "meses" ? (
        <div id="vista-meses" role="tabpanel" aria-labelledby="pestana-meses" className="flex min-h-0 flex-1 flex-col gap-3">
          <PorMes estado={meses.estado} recargar={meses.recargar} />
        </div>
      ) : (
        <div id="vista-cursos" role="tabpanel" aria-labelledby="pestana-cursos" className="flex min-h-0 flex-1 flex-col gap-3">
          <PorCurso estado={cursosCobrados.estado} recargar={cursosCobrados.recargar} filtrar={(curso) => ir({ vista: "lista", curso: String(curso), fecha: "anio" })} />
        </div>
      )}

      {mostrada && (
        <FichaOrden id={mostrada} abierta={!!v.ver} nombre={filas[idx]?.buyer_name} origen={filaDe(mostrada)} onSalida={alSalir} version={0} accion="" onCerrar={cerrarFicha} avisar={avisar}
          onCumplida={async (o) => { recargar(); avisar(`#${o.numero} de ${o.buyer_name}: cumplida.`); }} onAvisos={recargar}
          onAnulada={(o) => { recargar(); avisar(`#${o.numero} de ${o.buyer_name}: venta anulada.`); }}
          posicion={idx >= 0 ? `${idx + 1} de ${filas.length}` : undefined}
          onAnterior={idx > 0 ? () => ir({ ver: filas[idx - 1]!.public_id }) : undefined}
          onSiguiente={idx >= 0 && idx < filas.length - 1 ? () => ir({ ver: filas[idx + 1]!.public_id }) : undefined} />
      )}
      {ventaMostrada && (
        <FormularioVenta abierta={v.venta === "nueva"} origen={() => origenVenta.current?.getBoundingClientRect() ?? null}
          onCerrar={() => ir({ venta: "" })} onSalida={() => setVentaMostrada(false)} onCargada={cargada} />
      )}
      {aviso}
    </div>
  );
}

// --- La banda ---------------------------------------------------------------------------------------------------------

function Cifras({ estado, v, enlace }: { estado: EstadoDatos<CobroCifras>; v: typeof POR_DEFECTO; enlace: (c: Partial<Record<Clave, string>>) => string }) {
  if (estado.tipo !== "listo") {
    return <>{[0, 1, 2, 3].map((k) => <span key={k} aria-hidden className="h-16 rounded-[16px] bg-neutral-0/[0.06] ring-1 ring-neutral-0/10" />)}</>;
  }
  const d = estado.datos;
  const mes = MESES_LARGOS[Number(d.mes.slice(5, 7)) - 1]!;
  const base = { pagina: "1", ver: "", vista: "lista", fecha: "mes", medio: "", moneda: "", curso: "", q: "" };
  const elegida = (e: string) => v.vista !== "meses" && v.vista !== "cursos" && v.estado === e;
  return (
    <>
      <CifraFiltro href={enlace({ ...base, estado: "COBRADOS" })} icono="moneda" nombre="Cobrados" detalle="Sin devoluciones" valor={d.cobrados} elegida={elegida("COBRADOS")} />
      <CifraFiltro href={enlace({ ...base, estado: "DEVUELTOS" })} icono="devuelta" nombre="Devueltos" detalle={`Devueltos en ${mes}`} valor={d.devueltos} elegida={elegida("DEVUELTOS")} />
      <CifraFiltro href={enlace({ ...base, estado: "A_MANO" })} icono="nota" nombre="Fuera del sistema" detalle="Transferencias y facturas" valor={d.a_mano} elegida={elegida("A_MANO")} />
      <CifraFiltro href={enlace({ ...base, estado: "TODOS" })} icono="grafico" nombre="Todos" detalle={`Todo lo de ${mes}`} valor={d.todos} elegida={elegida("TODOS")} />
    </>
  );
}

// --- Las celdas -------------------------------------------------------------------------------------------------------

const medioDe = (c: CobroFila) => `${MEDIO_DE_PAGO[c.payment_method] ?? c.payment_method}${c.forma_manual ? ` · ${FORMA_MANUAL[c.forma_manual]}` : ""}`;
const iniciales = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join("") || "·";

function Comprador({ c }: { c: CobroFila }) {
  const cursos = c.cursos.join(" · ") || "Sin cursos";
  return (
    <span className="flex min-w-0 items-center gap-3">
      <span aria-hidden className={`inline-grid h-9 w-9 shrink-0 place-items-center rounded-full font-sub text-xs font-semibold ${c.payment_method === "MANUAL" ? "bg-ink-900 text-neutral-0" : "bg-ink-50 text-ink-900 ring-1 ring-ink-100"}`}>
        {iniciales(c.buyer_name)}
      </span>
      <span className="min-w-0">
        <span className="block truncate font-semibold text-ink-900" title={c.buyer_company ? `${c.buyer_name} · ${c.buyer_company}` : c.buyer_name}>{c.buyer_name}{c.buyer_company ? <span className="font-normal text-neutral-700"> · {c.buyer_company}</span> : null}</span>
        <span className="block truncate text-xs text-neutral-700" title={cursos}>{c.lugares > 1 ? `${c.lugares} lugares · ` : ""}{cursos}</span>
      </span>
    </span>
  );
}

function EstadoCobroChip({ c }: { c: CobroFila }) {
  if (c.refunded_at) return <ChipPunto texto={c.payment_method === "MANUAL" ? "Anulada" : "Devuelto"} tono="peligro" />;
  return <ChipPunto texto="Cobrado" tono="ok" />;
}

function FilaMovil({ c }: { c: CobroFila }) {
  return (
    <span className="flex flex-col gap-1.5">
      <Comprador c={c} />
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1 pl-12 text-xs text-neutral-700">
        <EstadoCobroChip c={c} />
        <span className={`font-sub text-sm font-semibold tabular-nums ${c.refunded_at ? "text-neutral-500 line-through" : "text-ink-900"}`}>{plata(c.total, c.currency)}</span>
      </span>
      <span className="pl-12 text-xs text-neutral-700">
        <span className="font-mono">#{c.numero}</span> · {medioDe(c)} · {fechaHora(c.paid_at)}
      </span>
    </span>
  );
}

export default function CobrosPage() {
  return (
    <Suspense>
      <Cobros />
    </Suspense>
  );
}
