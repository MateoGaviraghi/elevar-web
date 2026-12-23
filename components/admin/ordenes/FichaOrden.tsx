"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { AvisosOrden } from "@/components/admin/avisos";
import { EstadoNoListo, useErrorDeAccion } from "@/components/admin/datos";
import { hace } from "@/components/admin/inicio/piezas";
import { BotonFicha, ChipOscuro, CuadroIcono, Ic, Rotulo } from "@/components/admin/lista/Botones";
import { DatoFicha, Ficha } from "@/components/admin/lista/Ficha";
import { useDatosRecordados } from "@/components/admin/lista/memoria";
import { panel } from "@/lib/admin/api";
import { FORMA_MANUAL, MEDIO_DE_PAGO, fechaHora, plata } from "@/lib/admin/formato";
import type { EstadoOrden, EventoHistorial, OrdenDetalle, OrdenFila } from "@/lib/admin/tipos";
import { gsap, prefersReducedMotion } from "@/lib/gsap";
import { pegar, sinViuda } from "@/lib/texto";

/**
 * La tarjeta de una orden. La abren Órdenes y Cobros (D-018): en las dos crece desde la fila tocada y al cerrarla
 * se queda en esa pantalla.
 */

export const ESTADO: Record<EstadoOrden, { texto: string; tono: "nuevo" | "ok" | "neutro" | "marca" | "peligro" }> = {
  PAID: { texto: "Falta dar acceso", tono: "marca" },
  FULFILLED: { texto: "Cumplida", tono: "ok" },
  PENDING: { texto: "Pendiente de pago", tono: "nuevo" },
  FAILED: { texto: "Pago rechazado", tono: "peligro" },
  CANCELLED: { texto: "Cancelada", tono: "neutro" },
};

const primerNombre = (n: string) => n.trim().split(/\s+/)[0] ?? "";
export const espera = (o: { status: EstadoOrden; refunded_at: string | null }) => o.status === "PAID" && !o.refunded_at;
/** Transferencia o Western Union que espera el comprobante (D-020): no es una compra abandonada. */
export const MEDIOS_MANUALES: readonly string[] = ["TRANSFER", "WESTERNUNION"];
export const esperaComprobante = (o: { status: EstadoOrden; payment_method: string }) =>
  o.status === "PENDING" && MEDIOS_MANUALES.includes(o.payment_method);
export const estadoDe = (o: { status: EstadoOrden; payment_method: string }) =>
  esperaComprobante(o) ? { texto: "Esperando comprobante", tono: "nuevo" as const } : ESTADO[o.status];
/** Una venta cargada a mano que se anuló queda marcada igual que una devuelta, con otro nombre (2026-11-27). */
export const textoDevuelta = (o: { payment_method: string }) => (o.payment_method === "MANUAL" ? "Anulada" : "Devuelta");

/** Lo que le toca hacer a ELEVAR según lo comprado (D-026). Un curso en vivo no pasa por el aula: el enlace, el
 *  certificado y la grabación van por mail. Es la misma regla que usan los mails (`como_sigue` en el backend). */
type Tarea = "aula" | "vivo" | "los_dos";
const tareaDe = (o: OrdenDetalle): Tarea => (!o.como_sigue?.vivo ? "aula" : o.como_sigue.aula ? "los_dos" : "vivo");
const TAREA: Record<Tarea, { titulo: string; boton: string; pregunta: string; si: string; hecho: string; historial: string; devueltaAntes: string; devueltaDespues: string }> = {
  aula: {
    titulo: "Dar acceso al aula", boton: "Ya le di el acceso", pregunta: "¿Ya le diste el acceso?", si: "Sí, ya tiene el acceso", hecho: "Acceso dado",
    historial: "Le dio el acceso", devueltaAntes: "No le des el acceso.", devueltaDespues: "Ya tenía el acceso: revisá si hay que darlo de baja en el aula.",
  },
  vivo: {
    titulo: "Mandar el enlace", boton: "Ya le mandé el enlace", pregunta: "¿Ya le mandaste el enlace?", si: "Sí, ya tiene el enlace", hecho: "Enlace mandado",
    historial: "Le mandó el enlace", devueltaAntes: "No le mandes el enlace.", devueltaDespues: "Ya tenía el enlace del curso en vivo.",
  },
  los_dos: {
    titulo: "Dar acceso y mandar el enlace", boton: "Ya hice los dos", pregunta: "¿Ya le diste el acceso y le mandaste el enlace?", si: "Sí, ya tiene los dos", hecho: "Acceso dado y enlace mandado",
    historial: "Le dio el acceso y le mandó el enlace", devueltaAntes: "No le des el acceso ni le mandes el enlace.",
    devueltaDespues: "Ya tenía el acceso y el enlace: revisá si hay que darlo de baja en el aula.",
  },
};
const despuesDelVivo = (o: OrdenDetalle) =>
  pegar(`Dentro de las 48\u00A0horas de terminado, mandale ${o.como_sigue.vivo_certificado ? "el certificado y la grabación" : "la grabación"}.`);

interface FichaOrdenProps {
  id: string;
  abierta: boolean;
  fila?: OrdenFila;
  /** El título mientras llega la orden, si la pantalla no tiene la fila completa (Cobros). */
  nombre?: string;
  origen: () => DOMRect | null;
  onSalida: () => void;
  version: number;
  /** «acceso» o «escribir»: la tarjeta abre con esa parte a mano. */
  accion: string;
  posicion?: string;
  onCerrar: () => void;
  onAnterior?: () => void;
  onSiguiente?: () => void;
  onCumplida: (o: OrdenDetalle) => Promise<void>;
  /** Se resolvió, pospuso o reenvió un aviso: la banda y la lista vuelven a pedirse. */
  onAvisos: () => void;
  /** Se anuló una venta cargada a mano. */
  onAnulada: (o: OrdenDetalle) => void;
  avisar: (texto: string) => void;
}

export function FichaOrden({ id, abierta, fila, nombre, origen, onSalida, version, accion, posicion, onCerrar, onAnterior, onSiguiente, onCumplida, onAvisos, onAnulada, avisar }: FichaOrdenProps) {
  const { estado, recargar, setEstado } = useDatosRecordados(() => panel.orden(id), [id, version]);
  const cuerpo = useRef<HTMLDivElement>(null);
  const o = estado.tipo === "listo" && estado.datos.public_id === id ? estado.datos : null;
  const cabeza = o ?? fila ?? null;

  useLayoutEffect(() => {
    const partes = cuerpo.current?.querySelectorAll<HTMLElement>("[data-entra]");
    if (!o || !partes?.length || prefersReducedMotion()) return;
    gsap.fromTo(partes, { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.3, stagger: 0.05, ease: "power3.out", clearProps: "opacity,transform" });
  }, [o?.public_id]); // eslint-disable-line react-hooks/exhaustive-deps

  const pie = (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className="text-xs text-neutral-700">{posicion ? `Orden ${posicion} de esta página` : " "}</span>
      {cabeza && <span className="font-mono text-xs text-neutral-700">#{cabeza.numero}</span>}
    </div>
  );

  return (
    <Ficha abierta={abierta} origen={origen} onSalida={onSalida} sobre="Orden" posicion={posicion} onCerrar={onCerrar} onAnterior={onAnterior} onSiguiente={onSiguiente} pie={pie}
      titulo={cabeza?.buyer_name ?? nombre ?? "Orden"}
      chips={cabeza && (
        <>
          {cabeza.refunded_at
            ? <ChipOscuro punto="bg-status-error">{textoDevuelta(cabeza)}</ChipOscuro>
            : <ChipOscuro punto={cabeza.status === "PAID" ? "bg-brand-500" : cabeza.status === "FULFILLED" ? "bg-status-success" : cabeza.status === "FAILED" ? "bg-status-error" : "bg-status-warning"}>{estadoDe(cabeza).texto}</ChipOscuro>}
          <ChipOscuro>{plata(cabeza.total, cabeza.currency)}</ChipOscuro>
          <ChipOscuro>{MEDIO_DE_PAGO[cabeza.payment_method] ?? cabeza.payment_method}</ChipOscuro>
          <ChipOscuro>{cabeza.paid_at ? `Pagó ${hace(cabeza.paid_at)}` : `Creada ${hace(cabeza.created_at)}`}</ChipOscuro>
        </>
      )}>
      <div ref={cuerpo}>
        {!o && (estado.tipo === "cargando" || estado.tipo === "listo") ? (
          <div aria-busy="true" className="grid gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
            <span className="h-64 rounded-[16px] bg-ink-50" />
            <span className="h-64 rounded-[16px] bg-ink-50" />
          </div>
        ) : !o ? (
          <EstadoNoListo estado={estado} recargar={recargar} noEncontrado={{ texto: "No encontramos esa orden.", volver: <button type="button" onClick={onCerrar} className="text-sm font-semibold text-brand-600 underline">Volver a la lista</button> }} />
        ) : (
          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
            <div className="flex min-w-0 flex-col gap-3">
              <AvisosOrden avisos={o.avisos} avisar={avisar}
                onCambio={(nueva) => { if (nueva) setEstado({ tipo: "listo", datos: nueva }); else recargar(); onAvisos(); }} />
              {o.refunded_at && (
                <p data-entra className="rounded-[14px] border border-status-error/35 bg-status-error/10 px-4 py-3 text-sm text-status-error">
                  {o.payment_method === "MANUAL"
                    ? <><b>Venta anulada el {fechaHora(o.refunded_at)}.</b> El motivo está en las notas internas. Sus lugares quedaron libres.</>
                    : <><b>Devuelta el {fechaHora(o.refunded_at)}.</b> {MEDIO_DE_PAGO[o.payment_method] ?? o.payment_method} avisó que la plata volvió al comprador.</>}
                  {" "}{o.status === "FULFILLED" ? TAREA[tareaDe(o)].devueltaDespues : TAREA[tareaDe(o)].devueltaAntes}
                </p>
              )}
              <Cursos o={o} />
              <CompradorFicha o={o} avisar={avisar} />
              <Pago o={o} />
              <OtrasCompras o={o} />
              <HistorialOrden eventos={o.historial} tarea={tareaDe(o)} />
            </div>
            <div className="flex min-w-0 flex-col gap-3 lg:sticky lg:top-0">
              {espera(o) && <DarAcceso key={o.public_id} o={o} enfocar={accion === "acceso"} onHecho={async (nueva) => { setEstado({ tipo: "listo", datos: nueva }); await onCumplida(nueva); }} />}
              {esperaComprobante(o) && (
                <PagoManual key={`p-${o.public_id}`} o={o} onHecho={(nueva, texto) => { setEstado({ tipo: "listo", datos: nueva }); onAvisos(); avisar(texto); }} />
              )}
              {o.status === "FULFILLED" && !o.refunded_at && (
                <p data-entra className="flex items-center gap-3 rounded-[16px] border border-status-success/35 bg-status-success/10 px-4 py-3 text-sm text-ink-900">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-status-success/20"><Ic nombre="tilde" /></span>
                  <span className="min-w-0">
                    <span className="block"><b>{pegar(TAREA[tareaDe(o)].hecho)}</b> {`el\u00A0${fechaHora(o.fulfilled_at)}.`}</span>
                    {tareaDe(o) !== "aula" && <span className="mt-0.5 block text-pretty">{despuesDelVivo(o)}</span>}
                  </span>
                </p>
              )}
              {o.recordatorio && (
                <Recordatorio key={`r-${o.public_id}`} o={o} r={o.recordatorio}
                  onHecho={(nueva) => { setEstado({ tipo: "listo", datos: nueva }); avisar(`Le mandamos el recordatorio a ${nueva.buyer_name}.`); }} />
              )}
              <Escribirle key={`e-${o.public_id}`} o={o} enfocar={accion === "escribir"} />
              {o.payment_method === "MANUAL" && !o.refunded_at && (o.status === "PAID" || o.status === "FULFILLED") && (
                <AnularVenta key={`a-${o.public_id}`} o={o} onHecho={(nueva) => { setEstado({ tipo: "listo", datos: nueva }); onAnulada(nueva); }} />
              )}
              {/* Confirmar, cancelar o anular suman una línea a la nota en el servidor: con el estado cambia la clave y se vuelve a leer. */}
              <Notas key={`n-${o.public_id}-${o.status}-${o.refunded_at ?? ""}`} o={o} onGuardada={(nueva) => { setEstado({ tipo: "listo", datos: nueva }); avisar("Nota guardada."); }} />
            </div>
          </div>
        )}
      </div>
    </Ficha>
  );
}

function Cursos({ o }: { o: OrdenDetalle }) {
  return (
    <section data-entra aria-label="Cursos" className="rounded-[16px] border border-ink-200 bg-ink-50 p-4">
      <Rotulo>{o.items.length === 1 ? "Curso" : "Cursos"}</Rotulo>
      {o.items.length === 0 && <p className="mt-1 text-sm text-neutral-700">Esta orden no tiene cursos cargados.</p>}
      <ul className="mt-1 flex flex-col divide-y divide-ink-100">
        {o.items.map((i, n) => (
          <li key={n} className="flex flex-col gap-1.5 py-2.5 first:pt-1 last:pb-0">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
              <p className="min-w-0 text-pretty font-display text-base font-semibold text-ink-900">{sinViuda(i.title_snapshot)}</p>
              <p className="font-sub text-sm font-semibold tabular-nums text-ink-900">{plata(i.total, o.currency)}</p>
            </div>
            <p className="text-xs text-neutral-700">
              {i.fecha ? `${fechaHora(i.fecha)} · ` : ""}{i.quantity} {i.quantity === 1 ? "lugar" : "lugares"} × {plata(i.unit_price, o.currency)}
            </p>
            {i.participantes.length > 0 && (
              <div className="mt-0.5 rounded-[12px] bg-neutral-0 p-2.5 ring-1 ring-ink-100">
                <p className="mb-1 font-sub text-[11px] font-semibold text-ink-500">Participantes</p>
                <ul className="flex flex-col gap-1">
                  {i.participantes.map((p, k) => (
                    <li key={k} className="flex flex-wrap items-baseline gap-x-2 text-sm">
                      <span className="font-semibold text-ink-900">{p.nombre || "Sin nombre"}</span>
                      {p.correo && <span className="text-neutral-700 [overflow-wrap:anywhere]">{p.correo}</span>}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </li>
        ))}
      </ul>
      <dl className="mt-3 flex flex-col gap-1 border-t border-ink-100 pt-3 text-sm">
        {o.discount_total !== "0.00" && (
          <div className="flex justify-between gap-3 text-neutral-700">
            <dt>Descuento{o.discount_label ? ` (${o.discount_label})` : ""}</dt>
            <dd className="tabular-nums">− {plata(o.discount_total, o.currency)}</dd>
          </div>
        )}
        <div className="flex justify-between gap-3 font-semibold text-ink-900">
          <dt>Total</dt>
          <dd className={`tabular-nums ${o.refunded_at ? "line-through" : ""}`}>{plata(o.total, o.currency)}</dd>
        </div>
      </dl>
    </section>
  );
}

function CompradorFicha({ o, avisar }: { o: OrdenDetalle; avisar: (t: string) => void }) {
  const [dni, setDni] = useState<string | null>(null);
  const [cuit, setCuit] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [viendo, setViendo] = useState(false);
  const errorDeAccion = useErrorDeAccion();
  useEffect(() => { setDni(null); setCuit(null); }, [o.public_id]);

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(o.buyer_email);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 1800);
    } catch {
      /* sin permiso para copiar: el correo queda a la vista */
    }
  };
  const verDni = async () => {
    setViendo(true);
    try {
      setDni((await panel.verDni(o.public_id)).dni);
      avisar("Queda registrado que viste el DNI.");
    } catch (e) {
      const m = errorDeAccion(e);
      if (m) avisar(m);
    } finally {
      setViendo(false);
    }
  };
  const verCuit = async () => {
    setViendo(true);
    try {
      setCuit((await panel.verCuit(o.public_id)).cuit);
      avisar("Queda registrado que viste el CUIT.");
    } catch (e) {
      const m = errorDeAccion(e);
      if (m) avisar(m);
    } finally {
      setViendo(false);
    }
  };
  const conGuiones = (c: string) => (/^\d{11}$/.test(c) ? `${c.slice(0, 2)}-${c.slice(2, 10)}-${c.slice(10)}` : c);
  const boton = "min-h-[36px] rounded-[10px] border border-ink-100 px-3 text-xs font-semibold text-ink-900 outline-none focus-visible:ring-2 focus-visible:ring-brand-500 disabled:opacity-50 [@media(hover:hover)]:hover:border-ink-900";

  return (
    <div data-entra className="flex flex-col gap-3">
      <DatoFicha icono={<Ic nombre="sobre" tam={24} />} etiqueta="Correo del comprador"
        accion={<button type="button" onClick={() => void copiar()} className={boton}>{copiado ? "Copiado" : "Copiar"}</button>}>
        <span className="[overflow-wrap:anywhere]">{o.buyer_email}</span>
      </DatoFicha>
      <div className="grid gap-3 sm:grid-cols-2">
        {o.buyer_phone && <DatoFicha icono={<Ic nombre="whatsapp" tam={24} />} etiqueta="Teléfono">{o.buyer_phone}</DatoFicha>}
        {o.buyer_company && <DatoFicha icono={<Ic nombre="empresa" tam={24} />} etiqueta="Laboratorio o empresa">{o.buyer_company}</DatoFicha>}
        {o.dni_enmascarado && (
          <DatoFicha icono={<Ic nombre="tarjeta" tam={24} />} etiqueta="DNI"
            accion={!dni ? <button type="button" disabled={viendo} onClick={() => void verDni()} className={boton}>{viendo ? "…" : "Mostrar"}</button> : undefined}>
            <span className="font-mono">{dni ?? o.dni_enmascarado}</span>
          </DatoFicha>
        )}
        {o.pidio_factura && (
          <div className="sm:col-span-2">
            <DatoFicha icono={<Ic nombre="ordenes" tam={24} />} etiqueta="Pidió factura"
              accion={o.cuit_enmascarado && !cuit ? <button type="button" disabled={viendo} onClick={() => void verCuit()} className={boton}>{viendo ? "…" : "Mostrar"}</button> : undefined}>
              {o.cuit_enmascarado ? <span className="whitespace-nowrap">CUIT <span className="font-mono">{cuit ? conGuiones(cuit) : o.cuit_enmascarado}</span></span> : "Sin CUIT"}
            </DatoFicha>
          </div>
        )}
      </div>
    </div>
  );
}

function Pago({ o }: { o: OrdenDetalle }) {
  const stripe = o.payment_method === "STRIPE";
  const mano = o.payment_method === "MANUAL";
  const id = stripe ? o.stripe_payment_intent_id : o.mp_payment_id;
  const comprobante: [string, ReactNode] = ["Comprobante", o.comprobante ? <span className="font-mono [overflow-wrap:anywhere]">{o.comprobante}</span> : "—"];
  const deMano: [string, ReactNode][] = [
    ["Cómo pagó", FORMA_MANUAL[o.forma_manual] ?? "—"],
    comprobante,
    ["Cargada por", o.cargada_por ?? "—"],
    ...(o.motivo_precio ? [["Por qué ese total", o.motivo_precio] as [string, ReactNode]] : []),
  ];
  const delSitio: [string, ReactNode][] = [
    [stripe ? "Pago en Stripe" : "Pago en Mercado Pago", id ? <span className="font-mono [overflow-wrap:anywhere]">{id}</span> : "—"],
    ...(!stripe && o.mp_status ? [["Estado en Mercado Pago", o.mp_status] as [string, ReactNode]] : []),
  ];
  const filas: [string, ReactNode][] = [
    ["Medio", MEDIO_DE_PAGO[o.payment_method] ?? o.payment_method],
    ...(mano ? deMano : MEDIOS_MANUALES.includes(o.payment_method) ? [comprobante] : delSitio),
    [mano ? "Cargada" : "Creada", fechaHora(o.created_at)],
    [mano ? "Cobrada" : "Pagada", o.paid_at ? fechaHora(o.paid_at) : "—"],
    ...(o.fulfilled_at ? [["Cumplida", fechaHora(o.fulfilled_at)] as [string, ReactNode]] : []),
  ];
  return (
    <section data-entra aria-label="Pago" className="rounded-[16px] border border-ink-100 p-4">
      <Rotulo>Pago</Rotulo>
      <dl className="mt-1.5 grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2">
        {filas.map(([k, val]) => (
          <div key={k} className="min-w-0">
            <dt className="text-xs text-neutral-700">{k}</dt>
            <dd className="text-sm font-semibold text-ink-900">{val}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** Dar acceso: Laura crea el usuario en el aula, manda el enlace del curso en vivo o las dos cosas, y después la
 *  marca. En vivo se marca al mandar el enlace (Mateo, 2026-12-23). Pide confirmar porque no se deshace. */
function DarAcceso({ o, enfocar, onHecho }: { o: OrdenDetalle; enfocar: boolean; onHecho: (o: OrdenDetalle) => Promise<void> }) {
  const [confirmando, setConfirmando] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const caja = useRef<HTMLElement>(null);
  const errorDeAccion = useErrorDeAccion();
  const lugares = o.items.reduce((a, i) => a + i.quantity, 0);
  const tarea = tareaDe(o);
  const t = TAREA[tarea];
  const quien = lugares === 1 ? "la persona" : "cada participante";
  const pasos = [
    ...(tarea !== "vivo" ? [`Creá el usuario en el aula virtual para ${quien}.`] : []),
    ...(tarea !== "aula" ? [`${lugares === 1 ? "Mandale" : "Mandale a cada participante"} por mail el enlace del curso en vivo, antes del encuentro.`] : []),
    "Marcá la orden: pasa a cumplida y queda en el historial.",
  ];

  useEffect(() => {
    if (!enfocar || !caja.current) return;
    caja.current.scrollIntoView({ block: "nearest" });
    caja.current.querySelector<HTMLButtonElement>("button")?.focus({ preventScroll: true });
  }, [enfocar]);

  const marcar = async () => {
    setOcupado(true);
    setError(null);
    try {
      await onHecho(await panel.marcarCumplida(o.public_id));
    } catch (e) {
      setError(errorDeAccion(e));
      setConfirmando(false);
    } finally {
      setOcupado(false);
    }
  };

  return (
    <section ref={caja} data-entra data-escribe aria-labelledby="acceso-titulo" className="flex flex-col gap-3 rounded-[18px] border-2 border-ink-900 bg-neutral-0 p-4">
      <header className="flex items-center gap-3">
        <CuadroIcono nombre="llave" tono="marca" />
        <div className="min-w-0">
          <h3 id="acceso-titulo" className="font-display text-lg font-semibold leading-tight text-ink-900">{pegar(t.titulo)}</h3>
          <p className="text-xs text-neutral-700">{lugares === 1 ? "1 lugar" : `${lugares} lugares`} · pagó {o.paid_at ? hace(o.paid_at) : ""}</p>
        </div>
      </header>
      <ol className="flex flex-col gap-1.5 text-sm text-ink-900">
        {pasos.map((paso, n) => (
          <li key={paso} className="flex gap-2"><span className="font-sub font-bold text-brand-600">{n + 1}</span><span className="min-w-0 text-pretty">{pegar(paso)}</span></li>
        ))}
      </ol>
      {tarea !== "aula" && <p className="text-pretty text-sm text-neutral-700">{despuesDelVivo(o)}</p>}
      {error && <p role="alert" className="rounded-[10px] bg-status-error/10 px-3 py-2 text-sm text-status-error">{error}</p>}
      {confirmando ? (
        <div className="flex flex-col gap-2 rounded-[14px] bg-ink-900 p-3 text-neutral-0" role="alertdialog" aria-label="Confirmar el acceso">
          <div className="text-sm">
            <p className="text-pretty">{pegar(t.pregunta)}</p>
            <p className="text-pretty">{pegar("La orden pasa a cumplida y no se puede deshacer desde el panel.")}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <BotonFicha variante="principalSobreAzul" onClick={() => void marcar()} deshabilitado={ocupado}>{ocupado ? "Marcando…" : t.si}</BotonFicha>
            <BotonFicha variante="claro" onClick={() => setConfirmando(false)} deshabilitado={ocupado}>Volver</BotonFicha>
          </div>
        </div>
      ) : (
        <BotonFicha onClick={() => setConfirmando(true)} icono="tilde">{t.boton}</BotonFicha>
      )}
    </section>
  );
}

/** «1.234,50», «1234.50» o «90.000» → número; NaN si no se entiende. */
function aMonto(t: string): number {
  const s = t.replace(/[\s$]|US/g, "");
  if (s.includes(",")) return Number(s.replace(/\./g, "").replace(",", "."));
  if (/^\d+\.\d{1,2}$/.test(s)) return Number(s);
  return Number(s.replace(/\./g, ""));
}
const montoInicial = (total: string) => (Number(total) % 1 === 0 ? String(Math.round(Number(total))) : Number(total).toFixed(2).replace(".", ","));
const campo = "min-h-[44px] w-full rounded-[12px] border border-ink-100 bg-ink-50/60 px-3 text-base text-ink-900 outline-none focus:border-ink-900 focus:bg-neutral-0 sm:text-sm";

/** Transferencia o Western Union que espera el comprobante (D-020). Confirmar ocupa los lugares, la pasa a pagada y le
 *  manda al comprador el mail de compra; si el monto no coincide pide una nota y deja el aviso «Pagó otro monto».
 *  Cancelar es para la que nunca se pagó: no le escribe a nadie (Mateo, 2026-12-18). Ninguna de las dos se deshace. */
function PagoManual({ o, onHecho }: { o: OrdenDetalle; onHecho: (o: OrdenDetalle, texto: string) => void }) {
  const [monto, setMonto] = useState(() => montoInicial(o.total));
  const [referencia, setReferencia] = useState("");
  const [nota, setNota] = useState("");
  const [confirmando, setConfirmando] = useState<"pago" | "cancelar" | null>(null);
  const [cancelando, setCancelando] = useState(false);
  const [notaCancelar, setNotaCancelar] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const errorDeAccion = useErrorDeAccion();
  const lugares = o.items.reduce((a, i) => a + i.quantity, 0);
  const valor = aMonto(monto);
  const valido = Number.isFinite(valor) && valor > 0;
  const distinto = valido && Math.abs(valor - Number(o.total)) >= 0.005;
  const listo = valido && (!distinto || nota.trim().length >= 3);
  const medio = MEDIO_DE_PAGO[o.payment_method] ?? o.payment_method;

  const hacer = async (que: "pago" | "cancelar") => {
    setOcupado(true);
    setError(null);
    try {
      if (que === "pago") {
        const nueva = await panel.confirmarPago(o.public_id, { monto: valor.toFixed(2), referencia: referencia.trim(), nota: distinto ? nota.trim() : "" });
        onHecho(nueva, `#${nueva.numero} de ${nueva.buyer_name}: pago confirmado. Ya le llegó el mail de compra.`);
      } else {
        const nueva = await panel.cancelarOrden(o.public_id, notaCancelar.trim());
        onHecho(nueva, `#${nueva.numero} de ${nueva.buyer_name}: orden cancelada.`);
      }
    } catch (e) {
      setError(errorDeAccion(e));
      setConfirmando(null);
    } finally {
      setOcupado(false);
    }
  };

  return (
    <section data-entra data-escribe aria-labelledby="comprobante-titulo" className="flex flex-col gap-3 rounded-[18px] border-2 border-ink-900 bg-neutral-0 p-4">
      <header className="flex items-center gap-3">
        <CuadroIcono nombre="espera" tono="marca" />
        <div className="min-w-0">
          <h3 id="comprobante-titulo" className="font-display text-lg font-semibold leading-tight text-ink-900">Esperando el comprobante</h3>
          <p className="text-xs text-neutral-700">{medio} · {plata(o.total, o.currency)} · creada {hace(o.created_at)}</p>
        </div>
      </header>
      <p className="text-sm text-ink-900">{pegar(`Cuando llegue el comprobante a info@, fijate el monto y confirmá el pago: se ocupan ${lugares === 1 ? "el lugar" : `los ${lugares}\u00A0lugares`} y le llega el mail de compra.`)}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1">
          <span className="font-sub text-xs font-semibold text-ink-900">Monto recibido ({o.currency === "USD" ? "dólares" : "pesos"})</span>
          <input value={monto} onChange={(e) => { setMonto(e.target.value); setConfirmando(null); }} inputMode="decimal" autoComplete="off" className={campo} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-sub text-xs font-semibold text-ink-900">Referencia (opcional)</span>
          <input value={referencia} onChange={(e) => setReferencia(e.target.value)} maxLength={100} autoComplete="off" className={campo} />
        </label>
      </div>
      {!valido && monto.trim() !== "" && <p className="text-sm text-status-error">Escribí el monto con números, por ejemplo {montoInicial(o.total)}.</p>}
      {distinto && (
        <div className="flex flex-col gap-1 rounded-[12px] bg-status-warning/15 p-3">
          <p className="text-sm text-ink-900"><b>No coincide con el total de {plata(o.total, o.currency)}.</b> Se puede confirmar igual, con una nota, y queda el aviso «Pagó otro monto».</p>
          <label htmlFor={`nota-pago-${o.public_id}`} className="font-sub text-xs font-semibold text-ink-900">Por qué se confirma con otro monto</label>
          <textarea id={`nota-pago-${o.public_id}`} value={nota} onChange={(e) => { setNota(e.target.value); setConfirmando(null); }} maxLength={500} rows={2}
            className="min-h-[64px] resize-y rounded-[12px] border border-ink-100 bg-neutral-0 p-3 text-base leading-relaxed text-ink-900 outline-none focus:border-ink-900 sm:text-sm" />
        </div>
      )}
      {error && <p role="alert" className="rounded-[10px] bg-status-error/10 px-3 py-2 text-sm text-status-error">{error}</p>}
      {confirmando === "pago" ? (
        <div className="flex flex-col gap-2 rounded-[14px] bg-ink-900 p-3 text-neutral-0" role="alertdialog" aria-label="Confirmar el pago">
          <p className="text-sm">¿Confirmás {valido ? plata(valor.toFixed(2), o.currency) : ""} por {medio.toLowerCase()}? La orden pasa a pagada y le llega el mail de compra. No se puede deshacer desde el panel.</p>
          <div className="flex flex-wrap gap-2">
            <BotonFicha variante="principalSobreAzul" onClick={() => void hacer("pago")} deshabilitado={ocupado}>{ocupado ? "Confirmando…" : "Sí, confirmar el pago"}</BotonFicha>
            <BotonFicha variante="claro" onClick={() => setConfirmando(null)} deshabilitado={ocupado}>Volver</BotonFicha>
          </div>
        </div>
      ) : (
        <BotonFicha onClick={() => setConfirmando("pago")} icono="tilde" deshabilitado={!listo}>Confirmar el pago</BotonFicha>
      )}
      <div className="border-t border-ink-100 pt-3">
        {!cancelando ? (
          <button type="button" onClick={() => setCancelando(true)}
            className="min-h-[36px] rounded-[8px] text-sm font-semibold text-status-error underline decoration-status-error/40 underline-offset-2 outline-none focus-visible:ring-2 focus-visible:ring-brand-500 [@media(hover:hover)]:hover:decoration-status-error">
            No pagó: cancelar la orden
          </button>
        ) : (
          <div className="flex flex-col gap-2">
            <label htmlFor={`cancelar-${o.public_id}`} className="font-sub text-xs font-semibold text-ink-900">Por qué se cancela</label>
            <textarea id={`cancelar-${o.public_id}`} value={notaCancelar} onChange={(e) => { setNotaCancelar(e.target.value); setConfirmando(null); }} maxLength={500} rows={2}
              className="min-h-[64px] resize-y rounded-[12px] border border-ink-100 bg-ink-50/60 p-3 text-base leading-relaxed text-ink-900 outline-none focus:border-ink-900 focus:bg-neutral-0 sm:text-sm" />
            {confirmando === "cancelar" ? (
              <div className="flex flex-col gap-2 rounded-[14px] bg-ink-900 p-3 text-neutral-0" role="alertdialog" aria-label="Confirmar la cancelación">
                <p className="text-sm">La orden queda cancelada. No se le escribe al comprador: si hace falta, desde «Escribirle». No se puede deshacer desde el panel.</p>
                <div className="flex flex-wrap gap-2">
                  <BotonFicha variante="peligro" onClick={() => void hacer("cancelar")} deshabilitado={ocupado}>{ocupado ? "Cancelando…" : "Sí, cancelarla"}</BotonFicha>
                  <BotonFicha variante="claro" onClick={() => setConfirmando(null)} deshabilitado={ocupado}>Volver</BotonFicha>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap justify-end gap-2">
                <BotonFicha variante="contorno" onClick={() => { setCancelando(false); setNotaCancelar(""); }}>No cancelar</BotonFicha>
                <BotonFicha variante="peligro" onClick={() => setConfirmando("cancelar")} deshabilitado={notaCancelar.trim().length < 3}>Cancelar la orden</BotonFicha>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

/** Anular una venta cargada a mano (2026-11-27): queda marcada anulada, libera sus lugares y la nota va a las notas
 *  internas. Pide nota y confirmar, porque no se deshace desde el panel. */
function AnularVenta({ o, onHecho }: { o: OrdenDetalle; onHecho: (o: OrdenDetalle) => void }) {
  const [abierto, setAbierto] = useState(false);
  const [nota, setNota] = useState("");
  const [confirmando, setConfirmando] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const errorDeAccion = useErrorDeAccion();
  const anular = async () => {
    setOcupado(true);
    setError(null);
    try {
      onHecho(await panel.anularVenta(o.public_id, nota.trim()));
    } catch (e) {
      setError(errorDeAccion(e));
      setConfirmando(false);
    } finally {
      setOcupado(false);
    }
  };
  return (
    <section data-entra data-escribe aria-labelledby="anular-titulo" className="flex flex-col gap-3 rounded-[16px] border border-ink-100 p-4">
      <header className="flex items-center gap-3">
        <CuadroIcono nombre="devuelta" />
        <div className="min-w-0">
          <h3 id="anular-titulo" className="font-display text-lg font-semibold leading-tight text-ink-900">Anular la venta</h3>
          <p className="text-xs text-neutral-700">Si se cargó mal o se devolvió la plata</p>
        </div>
      </header>
      {!abierto ? (
        <BotonFicha variante="peligro" onClick={() => setAbierto(true)} icono="devuelta">Anular esta venta</BotonFicha>
      ) : (
        <>
          <label htmlFor={`anular-${o.public_id}`} className="font-sub text-xs font-semibold text-ink-900">Por qué se anula</label>
          <textarea id={`anular-${o.public_id}`} value={nota} onChange={(e) => { setNota(e.target.value); setConfirmando(false); }} maxLength={500} rows={2}
            className="min-h-[64px] resize-y rounded-[12px] border border-ink-100 bg-ink-50/60 p-3 text-base leading-relaxed text-ink-900 outline-none focus:border-ink-900 focus:bg-neutral-0 sm:text-sm" />
          {error && <p role="alert" className="rounded-[10px] bg-status-error/10 px-3 py-2 text-sm text-status-error">{error}</p>}
          {confirmando ? (
            <div className="flex flex-col gap-2 rounded-[14px] bg-ink-900 p-3 text-neutral-0" role="alertdialog" aria-label="Confirmar la anulación">
              <p className="text-sm">La venta de {plata(o.total, o.currency)} deja de contar como cobrada y se liberan sus lugares. No se puede deshacer desde el panel.</p>
              <div className="flex flex-wrap gap-2">
                <BotonFicha variante="peligro" onClick={() => void anular()} deshabilitado={ocupado}>{ocupado ? "Anulando…" : "Sí, anularla"}</BotonFicha>
                <BotonFicha variante="claro" onClick={() => setConfirmando(false)} deshabilitado={ocupado}>Volver</BotonFicha>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap justify-end gap-2">
              <BotonFicha variante="contorno" onClick={() => { setAbierto(false); setNota(""); }}>Cancelar</BotonFicha>
              <BotonFicha variante="peligro" onClick={() => setConfirmando(true)} deshabilitado={nota.trim().length < 3}>Anular</BotonFicha>
            </div>
          )}
        </>
      )}
    </section>
  );
}

/** Las otras órdenes de la misma persona, por su correo (D-023). Cada una lleva a su tarjeta. */
function OtrasCompras({ o }: { o: OrdenDetalle }) {
  const { cantidad, ordenes } = o.otras_compras;
  if (cantidad === 0) return null;
  return (
    <section data-entra aria-label="Otras compras de esta persona" className="rounded-[16px] border border-ink-100 p-4">
      <Rotulo>{cantidad === 1 ? "Otra compra de esta persona" : `Otras ${cantidad} compras de esta persona`}</Rotulo>
      <ul className="mt-1 flex flex-col divide-y divide-ink-100">
        {ordenes.map((c) => (
          <li key={c.public_id}>
            <Link href={`/admin/ordenes?estado=TODAS&ver=${c.public_id}`} scroll={false}
              className="group -mx-2 flex min-h-[44px] items-center justify-between gap-3 rounded-[8px] px-2 py-2 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-500 active:bg-ink-100 [@media(hover:hover)]:hover:bg-ink-50">
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold text-ink-900 [@media(hover:hover)]:group-hover:underline">
                  {c.cursos[0] ?? "Sin cursos"}{c.cursos.length > 1 ? ` y ${c.cursos.length - 1} más` : ""}
                </span>
                <span className="block text-xs text-neutral-700">{c.refunded_at ? textoDevuelta(c) : estadoDe(c).texto} · {hace(c.created_at)}</span>
              </span>
              <span className={`shrink-0 font-sub text-sm font-semibold tabular-nums text-ink-900 ${c.refunded_at ? "line-through" : ""}`}>{plata(c.total, c.currency)}</span>
            </Link>
          </li>
        ))}
      </ul>
      {cantidad > ordenes.length && <p className="mt-2 text-xs text-neutral-700">Se ven las {ordenes.length} más nuevas.</p>}
    </section>
  );
}

/** El único recordatorio de una compra sin completar (D-023). Lo manda ELEVAR, nunca sale solo. */
function Recordatorio({ o, r, onHecho }: { o: OrdenDetalle; r: NonNullable<OrdenDetalle["recordatorio"]>; onHecho: (o: OrdenDetalle) => void }) {
  const [confirmando, setConfirmando] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const errorDeAccion = useErrorDeAccion();
  const mandar = async () => {
    setOcupado(true);
    setError(null);
    try {
      onHecho(await panel.mandarRecordatorio(o.public_id));
    } catch (e) {
      setError(errorDeAccion(e));
    } finally {
      setConfirmando(false);
      setOcupado(false);
    }
  };
  // Una oración por renglón: juntas cortaban en «por», «es» o «la».
  const uno = "Es uno solo por persona cada 30\u00A0días.";
  const textos = r.motivo === "YA_ENVIADO"
    ? [`Ya le mandamos uno el ${fechaHora(r.enviado_en)}.`, uno]
    : r.motivo === "YA_NO_SE_VENDE"
      ? ["Lo que quiso comprar ya no se vende.", "Por eso no se le manda."]
      : r.motivo === "TEMPRANO"
        ? [`Se puede mandar desde el ${fechaHora(r.desde)}.`, "Antes, el pago puede estar en camino."]
        : ["Le llega un mail para terminar la compra.", uno];
  return (
    <section data-entra data-escribe aria-labelledby="recordatorio-titulo" className="flex flex-col gap-3 rounded-[16px] border border-ink-100 p-4">
      <header className="flex items-center gap-3">
        <CuadroIcono nombre="reloj" tono={r.puede ? "marca" : undefined} />
        <div className="min-w-0">
          <h3 id="recordatorio-titulo" className="font-display text-lg font-semibold leading-tight text-ink-900">Recordarle la compra</h3>
          <p className="text-xs text-neutral-700">No terminó de pagar · {hace(o.created_at)}</p>
        </div>
      </header>
      <div className="text-sm text-ink-900">{textos.map((t) => <p key={t} className="text-pretty">{pegar(t)}</p>)}</div>
      {error && <p role="alert" className="rounded-[10px] bg-status-error/10 px-3 py-2 text-sm text-status-error">{error}</p>}
      {r.puede && (confirmando ? (
        <div className="flex flex-col gap-2 rounded-[14px] bg-ink-900 p-3 text-neutral-0" role="alertdialog" aria-label="Confirmar el recordatorio">
          <div className="text-sm">
            <p>¿Le mandamos el recordatorio?</p>
            <p className="font-semibold [overflow-wrap:anywhere]">{o.buyer_email}</p>
            <p>No se puede deshacer.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <BotonFicha variante="principalSobreAzul" onClick={() => void mandar()} deshabilitado={ocupado}>{ocupado ? "Mandando…" : "Sí, mandarlo"}</BotonFicha>
            <BotonFicha variante="claro" onClick={() => setConfirmando(false)} deshabilitado={ocupado}>Volver</BotonFicha>
          </div>
        </div>
      ) : (
        <BotonFicha onClick={() => setConfirmando(true)} icono="sobre">Mandar el recordatorio</BotonFicha>
      ))}
    </section>
  );
}

/** Escribirle al comprador desde el correo propio o por WhatsApp (Mateo: solo abrir, no enviar desde el panel). */
function Escribirle({ o, enfocar }: { o: OrdenDetalle; enfocar: boolean }) {
  const caja = useRef<HTMLElement>(null);
  const telefono = o.buyer_phone.replace(/\D/g, "");
  const curso = o.items[0]?.title_snapshot ?? "tu curso";
  const asunto = o.status === "PAID" || o.status === "FULFILLED" ? `Tu inscripción a ${curso}` : "Tu compra en ELEVAR";
  const cuerpo = `Hola ${primerNombre(o.buyer_name)},\n\n`;

  useEffect(() => {
    if (!enfocar || !caja.current) return;
    caja.current.scrollIntoView({ block: "nearest" });
    caja.current.querySelector<HTMLAnchorElement>("a")?.focus({ preventScroll: true });
  }, [enfocar]);

  return (
    <section ref={caja} data-entra data-escribe aria-labelledby="escribir-titulo" className="flex flex-col gap-3 rounded-[16px] border border-ink-100 p-4">
      <header className="flex items-center gap-3">
        <CuadroIcono nombre="sobre" />
        <div className="min-w-0">
          <h3 id="escribir-titulo" className="font-display text-lg font-semibold leading-tight text-ink-900">Escribirle</h3>
          <p className="truncate text-xs text-neutral-700">Desde tu correo o por WhatsApp</p>
        </div>
      </header>
      <div className={`grid gap-2 ${telefono ? "sm:grid-cols-2" : ""}`}>
        <BotonFicha variante="contorno" href={`mailto:${o.buyer_email}?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(cuerpo)}`} icono="abrir">Abrir en mi correo</BotonFicha>
        {telefono && <BotonFicha variante="contorno" href={`https://wa.me/${telefono}?text=${encodeURIComponent(cuerpo)}`} externo icono="whatsapp">Mandar por WhatsApp</BotonFicha>}
      </div>
    </section>
  );
}

function Notas({ o, onGuardada }: { o: OrdenDetalle; onGuardada: (o: OrdenDetalle) => void }) {
  const [nota, setNota] = useState(o.admin_notes);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const errorDeAccion = useErrorDeAccion();
  const guardar = async () => {
    setOcupado(true);
    setError(null);
    try {
      onGuardada(await panel.guardarNota(o.public_id, nota));
    } catch (e) {
      setError(errorDeAccion(e));
    } finally {
      setOcupado(false);
    }
  };
  return (
    <section data-entra aria-labelledby="notas-titulo" className="flex flex-col gap-2 rounded-[16px] border border-ink-100 p-4">
      <label htmlFor={`nota-${o.public_id}`} id="notas-titulo" className="flex items-baseline justify-between font-sub text-[11px] font-semibold uppercase tracking-wider text-ink-500">
        Notas internas <span className="font-normal normal-case tracking-normal text-neutral-500">Solo las ve ELEVAR</span>
      </label>
      <textarea id={`nota-${o.public_id}`} value={nota} onChange={(e) => setNota(e.target.value)} maxLength={5000} rows={3}
        className="min-h-[84px] resize-y rounded-[12px] border border-ink-100 bg-ink-50/60 p-3 text-base leading-relaxed text-ink-900 outline-none focus:border-ink-900 focus:bg-neutral-0 sm:text-sm" />
      {error && <p role="alert" className="rounded-[10px] bg-status-error/10 px-3 py-2 text-sm text-status-error">{error}</p>}
      <div className="flex justify-end">
        <BotonFicha variante="contorno" onClick={() => void guardar()} deshabilitado={ocupado || nota === o.admin_notes} icono="nota">{ocupado ? "Guardando…" : "Guardar nota"}</BotonFicha>
      </div>
    </section>
  );
}

const TEXTO_EVENTO: Record<string, string> = {
  "orden.devuelta": "Se devolvió el pago",
  "orden.nota": "Cambió la nota interna",
  "orden.ver_dni": "Vio el DNI",
  "orden.ver_cuit": "Vio el CUIT",
  "orden.pago_confirmado": "Confirmó el pago: llegó el comprobante",
  "orden.cancelada": "Canceló la orden: no pagó",
  "orden.confirmacion_reenviada": "Reenvió el mail de compra confirmada",
  "orden.recordatorio": "Le mandó el recordatorio de la compra",
  "aviso.resuelto": "Resolvió un aviso de cobro",
  "aviso.pospuesto": "Pospuso un aviso de cobro 7 días",
  "venta.cargada": "Cargó la venta fuera del sistema",
  "venta.anulada": "Anuló la venta fuera del sistema",
};

function HistorialOrden({ eventos, tarea }: { eventos: EventoHistorial[]; tarea: Tarea }) {
  if (!eventos.length) return null;
  return (
    <section data-entra aria-label="Historial" className="rounded-[16px] border border-ink-100 p-4">
      <Rotulo>Historial</Rotulo>
      <ol className="mt-2 flex flex-col gap-2.5">
        {eventos.map((e, k) => (
          <li key={k} className="flex gap-3 text-sm">
            <span aria-hidden className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${e.accion === "orden.cumplida" || e.accion === "orden.pago_confirmado" ? "bg-status-success" : e.accion === "orden.devuelta" || e.accion === "venta.anulada" || e.accion === "orden.cancelada" ? "bg-status-error" : "bg-ink-200"}`} />
            <div className="min-w-0 flex-1">
              <p className="text-ink-900">{pegar(e.accion === "orden.cumplida" ? `${TAREA[tarea].historial}: la orden pasó a cumplida` : TEXTO_EVENTO[e.accion] ?? e.accion)}</p>
              <p className="text-xs text-neutral-700">{e.persona} · {fechaHora(e.fecha)}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
