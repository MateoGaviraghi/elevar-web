"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { EstadoNoListo, useDatos } from "@/components/admin/datos";
import { IndicadorPasos, PanelesPasos } from "@/components/admin/cursos/Pasos";
import { BotonFicha, ChipOscuro, Rotulo } from "@/components/admin/lista/Botones";
import { Ficha } from "@/components/admin/lista/Ficha";
import { ApiError, panel } from "@/lib/admin/api";
import { FORMA_MANUAL, MODALIDAD, fechaHora, plata } from "@/lib/admin/formato";
import type { FormaManual, OrdenDetalle, VentaOpciones } from "@/lib/admin/tipos";

/**
 * Cargar una venta a mano (2026-11-27, D-011): transferencias, facturas a empresa y efectivo, que se cobran
 * fuera del sitio. Tarjeta al centro con cuatro pasos, como el formulario de Cursos. Al guardar se crea una
 * orden pagada y se reserva el lugar; el servidor vuelve a controlar el precio, el lugar y la fecha de cobro.
 * Cada vez que se abre lleva una clave nueva: si el pedido se repite (doble clic, reintento) no se duplica.
 */

const PASOS = ["Comprador", "Curso", "Cobro", "Revisar"] as const;
const REVISAR = PASOS.length - 1;
const PASO_DE: Record<string, number> = {
  nombre: 0, correo: 0, empresa: 0, telefono: 0, dni: 0,
  curso: 1, fecha: 1, cantidad: 1, participantes: 1,
  moneda: 2, total: 2, motivo: 2, forma: 2, comprobante: 2, fecha_cobro: 2,
};
const FORMAS: { valor: FormaManual; texto: string }[] = (["TRANSFERENCIA", "FACTURA", "EFECTIVO", "OTRO"] as const).map((v) => ({ valor: v, texto: FORMA_MANUAL[v]! }));
const MONEDAS: { valor: "ARS" | "USD"; texto: string }[] = [{ valor: "ARS", texto: "Pesos" }, { valor: "USD", texto: "Dólares" }];
const PLATA = /^\d{1,10}([.,]\d{1,2})?$/;
const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ZONA = "America/Argentina/Cordoba";

interface Borrador {
  nombre: string;
  correo: string;
  empresa: string;
  telefono: string;
  dni: string;
  curso: string;
  fecha: string;
  cantidad: string;
  participantes: { nombre: string; correo: string }[];
  moneda: "ARS" | "USD";
  total: string;
  totalTocado: boolean;
  motivo: string;
  forma: FormaManual;
  comprobante: string;
  fechaCobro: string;
  confirmar: boolean;
}

function diaArgentina(atras = 0): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: ZONA }).format(new Date(Date.now() - atras * 86_400_000));
}

const VACIO = (): Borrador => ({
  nombre: "", correo: "", empresa: "", telefono: "", dni: "", curso: "", fecha: "", cantidad: "1", participantes: [],
  moneda: "ARS", total: "", totalTocado: false, motivo: "", forma: "TRANSFERENCIA", comprobante: "", fechaCobro: diaArgentina(), confirmar: true,
});

/** «1500», «1.500,50» o «1500.5» → «1500.50». null si no es un monto. */
function plataTexto(valor: string): string | null {
  const limpio = valor.trim().replace(/\s/g, "").replace(/\.(?=\d{3}(\D|$))/g, "");
  if (!PLATA.test(limpio)) return null;
  const [e, d = ""] = limpio.replace(",", ".").split(".");
  return `${Number(e)}.${d.padEnd(2, "0")}`;
}
const centavos = (t: string) => Math.round(Number(t) * 100);
const deCentavos = (c: number) => `${Math.floor(c / 100)}.${String(c % 100).padStart(2, "0")}`;

type Curso = VentaOpciones["cursos"][number];

/** Lo que cobraría el sitio: precio de lista × lugares, menos la promoción de grupo. null sin precio en esa moneda. */
function sugerido(curso: Curso | undefined, moneda: "ARS" | "USD", cantidad: number, promo: VentaOpciones["promo"] | undefined) {
  const precio = !curso ? null : moneda === "USD" ? curso.precio_usd : curso.precio;
  if (!precio || !promo || cantidad < 1) return null;
  const subtotal = centavos(precio) * cantidad;
  const descuento = cantidad >= promo.desde ? Math.round((subtotal * Number(promo.porcentaje)) / 100) : 0;
  return { subtotal: deCentavos(subtotal), descuento: deCentavos(descuento), total: deCentavos(subtotal - descuento), promo: descuento ? promo.nombre : "" };
}

function errores(b: Borrador, cursos: Curso[], promo: VentaOpciones["promo"] | undefined, diasAtras: number): Record<string, string> {
  const e: Record<string, string> = {};
  if (!b.nombre.trim()) e.nombre = "Escribí el nombre del comprador o de la empresa.";
  if (!CORREO.test(b.correo.trim())) e.correo = "Escribí un correo válido: ahí le llega la confirmación.";
  const curso = cursos.find((c) => String(c.id) === b.curso);
  if (!curso) e.curso = "Elegí el curso.";
  const cantidad = Number(b.cantidad);
  if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > 50) e.cantidad = "Entre 1 y 50 lugares.";
  const conFecha = curso && (curso.modalidad === "LIVE" || curso.modalidad === "WEBINAR");
  if (conFecha && !b.fecha) e.fecha = "Elegí la fecha del curso.";
  const fecha = curso?.fechas.find((f) => String(f.id) === b.fecha);
  if (fecha && fecha.libres !== null && cantidad > fecha.libres) e.cantidad = `En esa fecha quedan ${fecha.libres} lugares.`;
  if (curso && curso.libres !== null && cantidad > curso.libres) e.cantidad = curso.libres === 0 ? "El curso llegó a su tope: no quedan lugares." : `El curso llegó casi a su tope: quedan ${curso.libres} lugares.`;
  b.participantes.slice(0, cantidad).forEach((p, i) => {
    if (p.correo.trim() && !CORREO.test(p.correo.trim())) e.participantes = `El correo del participante ${i + 1} no es válido.`;
  });
  const total = plataTexto(b.total);
  if (!total || Number(total) <= 0) e.total = "Escribí el total cobrado, por ejemplo 48000 o 48000,50.";
  const s = sugerido(curso, b.moneda, cantidad, promo);
  if (total && (!s || total !== s.total) && b.motivo.trim().length < 5) e.motivo = "El total no es el del catálogo: escribí por qué.";
  if (b.fechaCobro > diaArgentina()) e.fecha_cobro = "No puede ser una fecha futura.";
  else if (!b.fechaCobro || b.fechaCobro < diaArgentina(diasAtras)) e.fecha_cobro = `Puede ser de hasta ${diasAtras} días atrás.`;
  return e;
}

interface Props {
  abierta: boolean;
  origen?: () => DOMRect | null;
  onCerrar: () => void;
  onSalida?: () => void;
  onCargada: (o: OrdenDetalle) => void;
}

export function FormularioVenta({ abierta, origen, onCerrar, onSalida, onCargada }: Props) {
  const opciones = useDatos(() => panel.ventaOpciones(), []);
  const datos = opciones.estado.tipo === "listo" ? opciones.estado.datos : null;
  const cursos = useMemo(() => datos?.cursos ?? [], [datos]);
  const [b, setB] = useState<Borrador>(VACIO);
  const [clave] = useState(() => crypto.randomUUID());
  const [paso, setPaso] = useState(0);
  const [alcanzado, setAlcanzado] = useState(0);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [general, setGeneral] = useState<string | null>(null);
  const [confirmando, setConfirmando] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [preguntaSalir, setPreguntaSalir] = useState(false);
  const cuerpo = useRef<HTMLDivElement>(null);
  const primerPaso = useRef(true);

  const curso = cursos.find((c) => String(c.id) === b.curso);
  const cantidad = Math.max(1, Number(b.cantidad) || 1);
  const s = sugerido(curso, b.moneda, cantidad, datos?.promo);
  const conFecha = !!curso && (curso.modalidad === "LIVE" || curso.modalidad === "WEBINAR");
  const total = plataTexto(b.total);
  const acordado = !!total && (!s || total !== s.total);
  const cambiado = JSON.stringify({ ...b, fechaCobro: "" }) !== JSON.stringify({ ...VACIO(), fechaCobro: "" });

  // Mientras no se toque el total, sigue al que cobraría el sitio.
  useEffect(() => {
    if (b.totalTocado) return;
    setB((x) => ({ ...x, total: s ? s.total.replace(".", ",").replace(",00", "") : "" }));
  }, [s?.total, b.totalTocado]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (primerPaso.current) return void (primerPaso.current = false);
    cuerpo.current?.querySelector<HTMLElement>("[data-activo]")?.querySelector<HTMLElement>("input, select, textarea, button")?.focus({ preventScroll: true });
  }, [paso]);

  const poner = <K extends keyof Borrador>(k: K, v: Borrador[K], campo: string = k) => {
    setB((x) => ({ ...x, [k]: v }));
    setErrs(({ [campo]: _fuera, ...resto }) => resto);
    setPreguntaSalir(false);
    setConfirmando(false);
  };
  const alSalir = (campo: string) => {
    const e = errores(b, cursos, datos?.promo, datos?.dias_atras ?? 60)[campo];
    if (e) setErrs((x) => ({ ...x, [campo]: e }));
  };
  const mostrarError = (todos: Record<string, string>) => {
    const primero = Object.keys(todos).sort((x, y) => (PASO_DE[x] ?? 9) - (PASO_DE[y] ?? 9))[0];
    if (!primero) return;
    const n = PASO_DE[primero] ?? 0;
    setPaso(n);
    setAlcanzado((a) => Math.max(a, n));
    requestAnimationFrame(() => requestAnimationFrame(() => document.getElementById(`venta-${primero}`)?.focus()));
  };
  const siguiente = () => {
    const propios = Object.fromEntries(Object.entries(errores(b, cursos, datos?.promo, datos?.dias_atras ?? 60)).filter(([k]) => PASO_DE[k] === paso));
    if (Object.keys(propios).length) {
      setErrs((x) => ({ ...x, ...propios }));
      return mostrarError(propios);
    }
    setPaso(paso + 1);
    setAlcanzado((a) => Math.max(a, paso + 1));
  };
  const pedirCierre = () => {
    if (guardando) return;
    if (cambiado && !preguntaSalir) return setPreguntaSalir(true);
    onCerrar();
  };

  const guardar = async () => {
    if (guardando) return;
    const todos = errores(b, cursos, datos?.promo, datos?.dias_atras ?? 60);
    if (Object.keys(todos).length) {
      setErrs(todos);
      setConfirmando(false);
      return mostrarError(todos);
    }
    setGuardando(true);
    setGeneral(null);
    try {
      const orden = await panel.cargarVenta({
        nombre: b.nombre.trim(), correo: b.correo.trim(), telefono: b.telefono.trim(), empresa: b.empresa.trim(), dni: b.dni.trim(),
        curso: Number(b.curso), fecha: conFecha ? Number(b.fecha) : null, cantidad, moneda: b.moneda, total: total!,
        forma: b.forma, comprobante: b.comprobante.trim(), fecha_cobro: b.fechaCobro, motivo: acordado ? b.motivo.trim() : "",
        participantes: b.participantes.slice(0, cantidad).filter((p) => p.nombre.trim() || p.correo.trim()),
        clave, confirmar: b.confirmar,
      });
      onCargada(orden);
    } catch (e) {
      setConfirmando(false);
      if (e instanceof ApiError && Object.keys(e.fieldErrors).length) {
        const delServidor = Object.fromEntries(Object.entries(e.fieldErrors).map(([k, v]) => [k, Array.isArray(v) ? v.join(" ") : String(v)]));
        setErrs(delServidor);
        mostrarError(delServidor);
      } else if (e instanceof ApiError && e.code === "NO_SEATS_AVAILABLE") {
        setErrs({ cantidad: e.message });
        mostrarError({ cantidad: e.message });
        void opciones.recargar();
      } else if (e instanceof ApiError && e.sinSesion) {
        setGeneral("La sesión venció. Ingresá de nuevo: lo que escribiste se pierde si cerrás esta pestaña.");
      } else {
        setGeneral(e instanceof ApiError && e.message ? e.message : "No se pudo cargar. Revisá la conexión y probá de nuevo: no se va a cargar dos veces.");
      }
    } finally {
      setGuardando(false);
    }
  };

  const pie = !datos ? null : preguntaSalir ? (
    <div role="alertdialog" aria-label="Cambios sin guardar" className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-sm font-semibold text-ink-900">Tenés datos sin cargar. ¿Los descartás?</p>
      <div className="flex gap-2">
        <BotonFicha variante="contorno" onClick={() => setPreguntaSalir(false)}>Seguir cargando</BotonFicha>
        <BotonFicha variante="peligro" onClick={onCerrar}>Descartar</BotonFicha>
      </div>
    </div>
  ) : confirmando ? (
    <div role="alertdialog" aria-label="Confirmar la venta" className="flex flex-col gap-2 rounded-[14px] bg-ink-900 p-3 text-neutral-0 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-sm">
        Se crea una orden pagada de <b className="tabular-nums">{total ? plata(total, b.moneda) : ""}</b>
        {conFecha ? ` y se reservan ${cantidad === 1 ? "1 lugar" : `${cantidad} lugares`}` : ""}.{b.confirmar ? " Al comprador le llega la confirmación." : ""}
      </p>
      <div className="flex shrink-0 gap-2">
        <BotonFicha variante="principalSobreAzul" onClick={() => void guardar()} deshabilitado={guardando} icono="tilde">{guardando ? "Cargando…" : "Sí, cargarla"}</BotonFicha>
        <BotonFicha variante="claro" onClick={() => setConfirmando(false)} deshabilitado={guardando}>Volver</BotonFicha>
      </div>
    </div>
  ) : (
    <div className="flex flex-col gap-2">
      {general && <p role="alert" className="rounded-[12px] border border-status-error/35 bg-status-error/10 px-3 py-2 text-sm text-status-error">{general}</p>}
      <div className="flex items-center justify-between gap-2">
        <span className="hidden text-xs text-neutral-700 sm:block">Paso {paso + 1} de {PASOS.length}</span>
        <div className="grid flex-1 grid-cols-2 gap-2 sm:flex sm:flex-none sm:justify-end [&>*]:grid">
          {paso > 0 ? <span><BotonFicha variante="contorno" onClick={() => setPaso(paso - 1)}>Anterior</BotonFicha></span>
            : <span><BotonFicha variante="contorno" onClick={pedirCierre}>Cancelar</BotonFicha></span>}
          {paso === REVISAR
            ? <span><BotonFicha onClick={() => setConfirmando(true)} icono="tilde">Cargar la venta</BotonFicha></span>
            : <span><BotonFicha onClick={siguiente}>Siguiente</BotonFicha></span>}
        </div>
      </div>
    </div>
  );

  return (
    <Ficha abierta={abierta} origen={origen} onSalida={onSalida} onCerrar={pedirCierre} pie={pie}
      sobre="Cobros · Venta fuera del sistema"
      titulo={<span className="line-clamp-2 sm:line-clamp-none">{b.nombre.trim() || "Venta nueva"}</span>}
      chips={
        <>
          {curso && <ChipOscuro>{curso.codigo}</ChipOscuro>}
          {total && <ChipOscuro>{plata(total, b.moneda)}</ChipOscuro>}
          <ChipOscuro>{FORMA_MANUAL[b.forma]}</ChipOscuro>
        </>
      }>
      <div ref={cuerpo} className="flex flex-col gap-4">
        {!datos ? (
          opciones.estado.tipo === "cargando" ? (
            <div aria-busy="true" className="flex flex-col gap-4">
              <span className="h-12 rounded-[14px] bg-ink-50" />
              <span className="h-64 rounded-[16px] bg-ink-50" />
            </div>
          ) : <EstadoNoListo estado={opciones.estado} recargar={opciones.recargar} />
        ) : (
          <>
            <div data-cascada><IndicadorPasos pasos={PASOS} actual={paso} alcanzado={alcanzado} alIr={setPaso} etiqueta="Pasos de la venta" /></div>
            <form data-cascada noValidate onSubmit={(e) => { e.preventDefault(); if (paso < REVISAR) siguiente(); else setConfirmando(true); }}>
              <PanelesPasos actual={paso} nombres={PASOS}>
                <PasoComprador b={b} errs={errs} poner={poner} alSalir={alSalir} />
                <PasoCurso b={b} errs={errs} poner={poner} alSalir={alSalir} cursos={cursos} curso={curso} conFecha={conFecha} cantidad={cantidad} />
                <PasoCobro b={b} errs={errs} poner={poner} alSalir={alSalir} s={s} acordado={acordado} curso={curso} diasAtras={datos.dias_atras} />
                <PasoRevisar b={b} curso={curso} cantidad={cantidad} total={total} acordado={acordado} s={s} alIr={setPaso} />
              </PanelesPasos>
              <button type="submit" hidden aria-hidden tabIndex={-1} />
            </form>
          </>
        )}
      </div>
    </Ficha>
  );
}

// --- Los campos -------------------------------------------------------------------------------------------------------

const CAMPO = "min-h-[44px] w-full rounded-[10px] border bg-neutral-0 px-3 text-base text-ink-900 outline-none transition-colors duration-150 placeholder:text-neutral-500 focus:border-ink-900 focus:ring-2 focus:ring-ink-900/10 sm:text-sm";
const conError = (e?: string) => `${CAMPO} ${e ? "border-status-error" : "border-ink-200"}`;
const describe = (id: string, error?: string, ayuda?: unknown) => (error ? `venta-${id}-error` : ayuda ? `venta-${id}-ayuda` : undefined);
const grilla = "grid grid-cols-1 gap-4 pt-1 sm:grid-cols-2";

type Poner = <K extends keyof Borrador>(k: K, v: Borrador[K], campo?: string) => void;
interface PasoProps { b: Borrador; errs: Record<string, string>; poner: Poner; alSalir: (c: string) => void }

function Campo({ id, etiqueta, ayuda, error, children, ancho = false }: { id: string; etiqueta: string; ayuda?: ReactNode; error?: string; children: ReactNode; ancho?: boolean }) {
  return (
    <div className={`flex min-w-0 flex-col gap-1.5 ${ancho ? "sm:col-span-2" : ""}`}>
      <label htmlFor={`venta-${id}`} className="font-sub text-xs font-semibold text-ink-900">{etiqueta}</label>
      {children}
      {error ? <p id={`venta-${id}-error`} role="alert" className="text-sm text-status-error">{error}</p>
        : ayuda ? <p id={`venta-${id}-ayuda`} className="text-xs text-neutral-700">{ayuda}</p> : null}
    </div>
  );
}

function Texto({ b, errs, poner, alSalir, id, etiqueta, ayuda, ancho, tipo = "text", modo }: PasoProps & { id: "nombre" | "correo" | "empresa" | "telefono" | "dni" | "comprobante"; etiqueta: string; ayuda?: string; ancho?: boolean; tipo?: string; modo?: "email" | "tel" | "numeric" }) {
  return (
    <Campo id={id} etiqueta={etiqueta} ayuda={ayuda} error={errs[id]} ancho={ancho}>
      <input id={`venta-${id}`} type={tipo} inputMode={modo} value={b[id]} onChange={(e) => poner(id, e.target.value)} onBlur={() => alSalir(id)}
        aria-invalid={!!errs[id]} aria-describedby={describe(id, errs[id], ayuda)} className={conError(errs[id])} autoComplete="off" />
    </Campo>
  );
}

function Opciones<V extends string>({ id, etiqueta, valor, opciones, onCambiar, ayuda }: { id: string; etiqueta: string; valor: V; opciones: { valor: V; texto: string }[]; onCambiar: (v: V) => void; ayuda?: string }) {
  return (
    <fieldset className="flex min-w-0 flex-col gap-1.5" aria-describedby={ayuda ? `venta-${id}-ayuda` : undefined}>
      <legend className="mb-1.5 font-sub text-xs font-semibold text-ink-900">{etiqueta}</legend>
      <div className="flex flex-wrap gap-1.5">
        {opciones.map((o, i) => (
          <label key={o.valor} className={`relative inline-flex min-h-[40px] cursor-pointer items-center rounded-full px-3.5 font-sub text-sm font-semibold transition-[background-color,color,box-shadow] duration-150 focus-within:ring-2 focus-within:ring-brand-500 ${
            o.valor === valor ? "bg-ink-900 text-neutral-0" : "bg-neutral-0 text-ink-900 ring-1 ring-ink-200 [@media(hover:hover)]:hover:ring-ink-900"
          }`}>
            <input type="radio" name={id} id={i === 0 ? `venta-${id}` : undefined} value={o.valor} checked={o.valor === valor} onChange={() => onCambiar(o.valor)} className="sr-only" />
            {o.texto}
          </label>
        ))}
      </div>
      {ayuda && <p id={`venta-${id}-ayuda`} className="text-xs text-neutral-700">{ayuda}</p>}
    </fieldset>
  );
}

function PasoComprador(p: PasoProps) {
  return (
    <div className={grilla}>
      <Texto {...p} id="nombre" etiqueta="Nombre del comprador o de la empresa" ancho />
      <Texto {...p} id="correo" etiqueta="Correo" tipo="email" modo="email" ayuda="Ahí le llega la confirmación, si la mandás." />
      <Texto {...p} id="empresa" etiqueta="Laboratorio o empresa (opcional)" />
      <Texto {...p} id="telefono" etiqueta="Teléfono (opcional)" tipo="tel" modo="tel" />
      <Texto {...p} id="dni" etiqueta="DNI o CUIT (opcional)" modo="numeric" ayuda="En el panel se ve tapado, como en las otras órdenes." />
    </div>
  );
}

function PasoCurso({ b, errs, poner, alSalir, cursos, curso, conFecha, cantidad }: PasoProps & { cursos: Curso[]; curso?: Curso; conFecha: boolean; cantidad: number }) {
  const fechas = curso?.fechas ?? [];
  const participantes = Array.from({ length: Math.min(cantidad, 50) }, (_, i) => b.participantes[i] ?? { nombre: "", correo: "" });
  const ponerParticipante = (i: number, campo: "nombre" | "correo", valor: string) => {
    const lista = [...participantes];
    lista[i] = { ...lista[i]!, [campo]: valor };
    poner("participantes", lista);
  };
  return (
    <div className={grilla}>
      <Campo id="curso" etiqueta="Curso" error={errs.curso} ancho
        ayuda={curso ? `${MODALIDAD[curso.modalidad] ?? curso.modalidad}${curso.publicado ? "" : " · sin publicar"} · ${plata(curso.precio)}${curso.precio_usd ? ` o ${plata(curso.precio_usd, "USD")}` : ""} por lugar${curso.libres !== null ? ` · quedan ${curso.libres} del tope` : ""}` : undefined}>
        <select id="venta-curso" value={b.curso} onChange={(e) => { poner("curso", e.target.value); poner("fecha", ""); }} onBlur={() => alSalir("curso")}
          aria-invalid={!!errs.curso} aria-describedby={describe("curso", errs.curso, curso)} className={conError(errs.curso)}>
          <option value="">Elegí uno</option>
          {cursos.map((c) => <option key={c.id} value={c.id}>{c.codigo} · {c.curso}</option>)}
        </select>
      </Campo>
      {conFecha && (
        <Campo id="fecha" etiqueta="Fecha" error={errs.fecha} ancho ayuda={fechas.length ? undefined : "Este curso no tiene fechas programadas: agregá una desde Cursos."}>
          <select id="venta-fecha" value={b.fecha} onChange={(e) => poner("fecha", e.target.value)} onBlur={() => alSalir("fecha")}
            aria-invalid={!!errs.fecha} aria-describedby={describe("fecha", errs.fecha, !fechas.length)} className={conError(errs.fecha)}>
            <option value="">Elegí una</option>
            {fechas.map((f) => (
              <option key={f.id} value={f.id} disabled={f.libres === 0}>
                {fechaHora(f.inicio)} · {f.libres === null ? "sin límite de lugares" : f.libres === 0 ? "llena" : `${f.libres} ${f.libres === 1 ? "lugar libre" : "lugares libres"}`}
              </option>
            ))}
          </select>
        </Campo>
      )}
      <Campo id="cantidad" etiqueta="Lugares" error={errs.cantidad}>
        <input id="venta-cantidad" type="number" min={1} max={50} inputMode="numeric" value={b.cantidad} onChange={(e) => poner("cantidad", e.target.value)} onBlur={() => alSalir("cantidad")}
          aria-invalid={!!errs.cantidad} aria-describedby={describe("cantidad", errs.cantidad)} className={`${conError(errs.cantidad)} tabular-nums`} />
      </Campo>
      <fieldset className="flex min-w-0 flex-col gap-2 sm:col-span-2">
        <legend className="mb-1 font-sub text-xs font-semibold text-ink-900">Participantes (opcional)</legend>
        <p className="-mt-1 text-xs text-neutral-700">Si los cargás ahora, quedan en la orden para darles el acceso al aula.</p>
        {participantes.map((pa, i) => (
          <div key={i} className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <input id={i === 0 ? "venta-participantes" : undefined} aria-label={`Nombre del participante ${i + 1}`} placeholder={`Nombre ${i + 1}`} value={pa.nombre}
              onChange={(e) => ponerParticipante(i, "nombre", e.target.value)} className={conError()} autoComplete="off" />
            <input type="email" inputMode="email" aria-label={`Correo del participante ${i + 1}`} placeholder={`Correo ${i + 1}`} value={pa.correo}
              onChange={(e) => ponerParticipante(i, "correo", e.target.value)} onBlur={() => alSalir("participantes")} className={conError()} autoComplete="off" />
          </div>
        ))}
        {errs.participantes && <p role="alert" className="text-sm text-status-error">{errs.participantes}</p>}
      </fieldset>
    </div>
  );
}

function PasoCobro({ b, errs, poner, alSalir, s, acordado, curso, diasAtras }: PasoProps & { s: ReturnType<typeof sugerido>; acordado: boolean; curso?: Curso; diasAtras: number }) {
  const sinPrecio = !!curso && !s;
  return (
    <div className={grilla}>
      <Opciones id="moneda" etiqueta="Moneda" valor={b.moneda} opciones={MONEDAS} onCambiar={(m) => poner("moneda", m)} />
      <Opciones id="forma" etiqueta="Cómo pagó" valor={b.forma} opciones={FORMAS} onCambiar={(f) => poner("forma", f)} />
      <Campo id="total" etiqueta="Total cobrado" error={errs.total}
        ayuda={s ? <>El del catálogo: <b className="tabular-nums">{plata(s.total, b.moneda)}</b>{s.promo ? ` (con ${s.promo.toLowerCase()})` : ""}.</>
          : sinPrecio ? "Este curso no tiene precio en dólares: escribí lo que se cobró." : undefined}>
        <div className="flex gap-2">
          <input id="venta-total" inputMode="decimal" value={b.total} onChange={(e) => { poner("total", e.target.value); poner("totalTocado", true, "total"); }} onBlur={() => alSalir("total")}
            aria-invalid={!!errs.total} aria-describedby={describe("total", errs.total, s || sinPrecio)} className={`${conError(errs.total)} tabular-nums`} />
          {s && acordado && (
            <button type="button" onClick={() => { poner("totalTocado", false); poner("motivo", ""); }}
              className="min-h-[44px] shrink-0 rounded-[10px] px-3 font-sub text-xs font-semibold text-brand-600 outline-none ring-1 ring-ink-200 focus-visible:ring-2 focus-visible:ring-brand-500 [@media(hover:hover)]:hover:ring-ink-900">
              Usar el del catálogo
            </button>
          )}
        </div>
      </Campo>
      <Campo id="fecha_cobro" etiqueta="Fecha de cobro" error={errs.fecha_cobro} ayuda={`Hoy o hasta ${diasAtras} días atrás.`}>
        <input id="venta-fecha_cobro" type="date" value={b.fechaCobro} max={diaArgentina()} min={diaArgentina(diasAtras)} onChange={(e) => poner("fechaCobro", e.target.value, "fecha_cobro")}
          onBlur={() => alSalir("fecha_cobro")} aria-invalid={!!errs.fecha_cobro} aria-describedby={describe("fecha_cobro", errs.fecha_cobro, true)} className={`${conError(errs.fecha_cobro)} tabular-nums`} />
      </Campo>
      {acordado && (
        <Campo id="motivo" etiqueta="Por qué es otro total" error={errs.motivo} ancho ayuda="Por ejemplo: precio acordado con la empresa. Queda en la orden.">
          <input id="venta-motivo" maxLength={300} value={b.motivo} onChange={(e) => poner("motivo", e.target.value)} onBlur={() => alSalir("motivo")}
            aria-invalid={!!errs.motivo} aria-describedby={describe("motivo", errs.motivo, true)} className={conError(errs.motivo)} autoComplete="off" />
        </Campo>
      )}
      <Texto b={b} errs={errs} poner={poner} alSalir={alSalir} id="comprobante" etiqueta="Número de la transferencia o de la factura (opcional)" ancho
        ayuda="Sirve para encontrarla después y para el contador." />
      <label htmlFor="venta-confirmar" className={`flex min-h-[64px] cursor-pointer items-start gap-3 rounded-[14px] border p-3.5 transition-colors duration-150 focus-within:ring-2 focus-within:ring-brand-500 sm:col-span-2 ${b.confirmar ? "border-ink-900 bg-ink-50" : "border-ink-200 bg-neutral-0"}`}>
        <input id="venta-confirmar" type="checkbox" checked={b.confirmar} onChange={(e) => poner("confirmar", e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-brand-500" />
        <span className="min-w-0">
          <span className="block font-sub text-sm font-semibold text-ink-900">Mandarle la confirmación de compra</span>
          <span className="block text-xs text-neutral-700">El mismo mail que reciben los que compran en el sitio, a {b.correo.trim() || "su correo"}.</span>
        </span>
      </label>
    </div>
  );
}

function PasoRevisar({ b, curso, cantidad, total, acordado, s, alIr }: { b: Borrador; curso?: Curso; cantidad: number; total: string | null; acordado: boolean; s: ReturnType<typeof sugerido>; alIr: (n: number) => void }) {
  const fecha = curso?.fechas.find((f) => String(f.id) === b.fecha);
  const vacio = <span className="text-neutral-500">Sin cargar</span>;
  const cargados = b.participantes.slice(0, cantidad).filter((p) => p.nombre.trim() || p.correo.trim()).length;
  const bloques: { paso: number; filas: [string, ReactNode][] }[] = [
    { paso: 0, filas: [["Nombre", b.nombre || vacio], ["Correo", <span key="c" className="[overflow-wrap:anywhere]">{b.correo || "—"}</span>], ["Empresa", b.empresa || vacio], ["Teléfono", b.telefono || vacio]] },
    { paso: 1, filas: [
      ["Curso", curso ? `${curso.codigo} · ${curso.curso}` : vacio], ...(fecha ? [["Fecha", fechaHora(fecha.inicio)] as [string, ReactNode]] : []),
      ["Lugares", String(cantidad)], ["Participantes", cargados ? `${cargados} de ${cantidad}` : "Sin cargar: se completan después"],
    ] },
    { paso: 2, filas: [
      ["Total", total ? <span key="t" className="tabular-nums">{plata(total, b.moneda)}</span> : vacio],
      ...(acordado ? [["Motivo", b.motivo || vacio] as [string, ReactNode]] : s?.promo ? [["Descuento", s.promo] as [string, ReactNode]] : []),
      ["Cómo pagó", `${FORMA_MANUAL[b.forma]}${b.comprobante ? ` · ${b.comprobante}` : ""}`], ["Cobrado el", b.fechaCobro.split("-").reverse().join("/")],
      ["Confirmación", b.confirmar ? "Se le manda" : "No se le manda"],
    ] },
  ];
  return (
    <div className="grid gap-3 pt-1 lg:grid-cols-3">
      {bloques.map((bl) => (
        <section key={bl.paso} aria-label={PASOS[bl.paso]} className="flex min-w-0 flex-col gap-2 rounded-[16px] border border-ink-100 p-4">
          <div className="flex items-center justify-between gap-2">
            <Rotulo>{PASOS[bl.paso]}</Rotulo>
            <button type="button" onClick={() => alIr(bl.paso)} className="min-h-[36px] rounded-[8px] px-2 font-sub text-sm font-semibold text-brand-600 outline-none focus-visible:ring-2 focus-visible:ring-brand-500 [@media(hover:hover)]:hover:underline">
              Cambiar
            </button>
          </div>
          <dl className="flex flex-col gap-1.5">
            {bl.filas.map(([k, v]) => (
              <div key={k} className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-2 text-sm">
                <dt className="text-neutral-700">{k}</dt>
                <dd className="min-w-0 font-semibold text-ink-900">{v}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  );
}
