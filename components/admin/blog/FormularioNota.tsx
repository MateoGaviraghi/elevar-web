"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { EstadoNoListo, useDatos } from "@/components/admin/datos";
import { BotonFicha, ChipOscuro, Rotulo } from "@/components/admin/lista/Botones";
import { Ficha } from "@/components/admin/lista/Ficha";
import { IndicadorPasos, PanelesPasos } from "@/components/admin/cursos/Pasos";
import { ApiError, panel } from "@/lib/admin/api";
import type { NotaDatos, NotaDetalle } from "@/lib/admin/tipos";
import { bloquesDe } from "@/lib/blog";
import { formatBlogDate } from "@/lib/blog-date";
import { pegar, sinViuda } from "@/lib/texto";
import { FOTOS_BLOG, rutaFoto } from "./fotos";

/**
 * El alta y la edición de una nota del blog (D-022), con el armado del formulario de cursos (D-006): una tarjeta con
 * pasos Datos · Texto · Revisar. Al editar se llega directo a cualquier paso y «Guardar cambios» está en todos; una
 * nota nueva se crea desde Revisar, sin publicar. Cerrar con cambios sin guardar pregunta antes.
 */

const PASOS = ["Datos", "Texto", "Revisar"] as const;
const REVISAR = PASOS.length - 1;
const PASO_DE: Record<string, number> = {
  title: 0, slug: 0, hook: 0, teaser: 0, fecha: 0, foto: 0, category: 0, is_published: 0, is_pinned: 0, body: 1,
};

const hoy = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date());
const VACIA = (): NotaDatos => ({
  slug: "", title: "", hook: "", teaser: "", category: "Cápsula informativa", body: "", foto: "", fecha: hoy(),
  is_published: false, is_pinned: false,
});

function aSlug(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "").slice(0, 200);
}
const firma = (d: NotaDatos) => JSON.stringify(d);
const palabras = (t: string) => t.split(/\s+/).filter(Boolean).length;

function erroresPropios(d: NotaDatos): Record<string, string> {
  const e: Record<string, string> = {};
  if (!d.title.trim()) e.title = "Escribí el título de la nota.";
  if (!d.slug.trim()) e.slug = "Escribí la dirección (se arma sola con el título).";
  if (!d.hook.trim()) e.hook = "Escribí el gancho: la frase corta que va sobre la foto.";
  if (!d.teaser.trim()) e.teaser = "Escribí la bajada: el texto de la tarjeta en la lista.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.fecha)) e.fecha = "Elegí la fecha de la nota.";
  if (!d.foto) e.foto = "Elegí una foto de la galería.";
  if (!d.body.trim()) e.body = "Escribí el texto de la nota.";
  return e;
}

/** Los errores del servidor pueden venir como lista: se juntan. */
const textoDeError = (v: unknown): string => (Array.isArray(v) ? v.map(textoDeError).filter(Boolean).join(" ") : v ? String(v) : "");

interface Props {
  abierta: boolean;
  /** null: una nota nueva. */
  notaId: number | null;
  origen?: () => DOMRect | null;
  onCerrar: () => void;
  onSalida: () => void;
  onGuardado: (nota: NotaDetalle, nueva: boolean) => void;
}

export function FormularioNota({ abierta, notaId, origen, onCerrar, onSalida, onGuardado }: Props) {
  const nueva = notaId === null;
  const detalle = useDatos(() => (notaId === null ? Promise.resolve(null) : panel.nota(String(notaId))), [notaId]);
  const [d, setD] = useState<NotaDatos | null>(nueva ? VACIA() : null);
  const inicial = useRef<string>(nueva ? firma(d ?? VACIA()) : "");
  const [paso, setPaso] = useState(0);
  const [alcanzado, setAlcanzado] = useState(nueva ? 0 : PASOS.length);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [general, setGeneral] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [slugTocado, setSlugTocado] = useState(!nueva);
  const [preguntaSalir, setPreguntaSalir] = useState(false);
  const cuerpo = useRef<HTMLDivElement>(null);
  const primerPaso = useRef(true);

  // Al llegar la nota a editar, el borrador arranca con sus datos.
  useEffect(() => {
    if (d || detalle.estado.tipo !== "listo" || !detalle.estado.datos) return;
    const { id: _i, created_at: _c, updated_at: _u, historial: _h, ...datos } = detalle.estado.datos;
    inicial.current = firma(datos);
    setD(datos);
  }, [detalle.estado, d]);

  // Al cambiar de paso, el foco va al primer campo del paso nuevo (no al abrir: lo deja la tarjeta).
  useEffect(() => {
    if (primerPaso.current) return void (primerPaso.current = false);
    const panelActivo = cuerpo.current?.querySelector<HTMLElement>("[data-activo]");
    panelActivo?.querySelector<HTMLElement>("input, select, textarea, button")?.focus({ preventScroll: true });
    cuerpo.current?.closest("[class*='overflow']")?.scrollTo?.({ top: 0 });
  }, [paso]);

  const cambiado = d !== null && firma(d) !== inicial.current;
  const pedirCierre = () => {
    if (guardando) return;
    if (cambiado && !preguntaSalir) return setPreguntaSalir(true);
    onCerrar();
  };
  const poner = <K extends keyof NotaDatos>(k: K, v: NotaDatos[K]) => {
    setD((x) => (x ? { ...x, [k]: v } : x));
    setErrores(({ [k]: _fuera, ...resto }) => resto);
    setPreguntaSalir(false);
  };
  const alSalir = (campo: string) => {
    if (!d) return;
    const e = erroresPropios(d)[campo];
    if (e) setErrores((x) => ({ ...x, [campo]: e }));
  };
  const mostrarError = (todos: Record<string, string>) => {
    const primero = Object.keys(todos).sort((x, y) => (PASO_DE[x] ?? 9) - (PASO_DE[y] ?? 9))[0];
    if (!primero) return;
    const n = PASO_DE[primero] ?? 0;
    setPaso(n);
    setAlcanzado((a) => Math.max(a, n));
    requestAnimationFrame(() => requestAnimationFrame(() => document.getElementById(`nota-${primero}`)?.focus()));
  };
  const siguiente = () => {
    if (!d) return;
    const propios = Object.fromEntries(Object.entries(erroresPropios(d)).filter(([k]) => PASO_DE[k] === paso));
    if (Object.keys(propios).length) {
      setErrores((x) => ({ ...x, ...propios }));
      return mostrarError(propios);
    }
    setPaso(paso + 1);
    setAlcanzado((a) => Math.max(a, paso + 1));
  };

  const guardar = async () => {
    if (!d || guardando) return;
    const propios = erroresPropios(d);
    if (Object.keys(propios).length) {
      setErrores(propios);
      return mostrarError(propios);
    }
    setGuardando(true);
    setGeneral(null);
    const enviar: NotaDatos = { ...d, title: d.title.trim(), hook: d.hook.trim(), teaser: d.teaser.trim(), body: d.body.trim() };
    try {
      const nota = notaId === null ? await panel.crearNota(enviar) : await panel.editarNota(notaId, enviar);
      inicial.current = firma(d);
      onGuardado(nota, nueva);
    } catch (e) {
      if (e instanceof ApiError && Object.keys(e.fieldErrors).length) {
        const delServidor = Object.fromEntries(Object.entries(e.fieldErrors).map(([k, v]) => [k, textoDeError(v)]));
        setErrores(delServidor);
        mostrarError(delServidor);
      } else if (e instanceof ApiError && e.sinSesion) {
        setGeneral("La sesión venció. Ingresá de nuevo: lo que escribiste se pierde si cerrás esta pestaña.");
      } else {
        setGeneral(e instanceof ApiError && e.message ? e.message : "No se pudo guardar. Revisá la conexión y probá de nuevo.");
      }
    } finally {
      setGuardando(false);
    }
  };

  const listo = d !== null;
  const pie = !listo ? null : preguntaSalir ? (
    <div role="alertdialog" aria-label="Cambios sin guardar" className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-sm font-semibold text-ink-900">Tenés cambios sin guardar. ¿Los descartás?</p>
      <div className="flex gap-2">
        <BotonFicha variante="contorno" onClick={() => setPreguntaSalir(false)}>Seguir editando</BotonFicha>
        <BotonFicha variante="peligro" onClick={onCerrar}>Descartar</BotonFicha>
      </div>
    </div>
  ) : (
    <div className="flex flex-col gap-2">
      {general && <p role="alert" className="rounded-[12px] border border-status-error/35 bg-status-error/10 px-3 py-2 text-sm text-status-error">{general}</p>}
      <div className="flex items-center justify-between gap-2">
        <span className="hidden text-xs text-neutral-700 sm:block">Paso {paso + 1} de {PASOS.length}{cambiado ? " · con cambios sin guardar" : ""}</span>
        <div className="grid flex-1 grid-cols-2 gap-2 sm:flex sm:flex-none sm:justify-end [&>*]:grid">
          {paso > 0 ? <span><BotonFicha variante="contorno" onClick={() => setPaso(paso - 1)} deshabilitado={guardando}>Anterior</BotonFicha></span>
            : <span><BotonFicha variante="contorno" onClick={pedirCierre} deshabilitado={guardando}>Cancelar</BotonFicha></span>}
          {!nueva && paso < REVISAR && <span><BotonFicha variante="contorno" onClick={siguiente} deshabilitado={guardando}>Siguiente</BotonFicha></span>}
          {!nueva || paso === REVISAR ? (
            <span className={!nueva && paso < REVISAR ? "col-span-2" : ""}>
              <BotonFicha onClick={() => void guardar()} deshabilitado={guardando || (!nueva && !cambiado)} icono="tilde">
                {guardando ? "Guardando…" : nueva ? "Crear nota" : "Guardar cambios"}
              </BotonFicha>
            </span>
          ) : <span><BotonFicha onClick={siguiente}>Siguiente</BotonFicha></span>}
        </div>
      </div>
    </div>
  );

  return (
    <Ficha abierta={abierta} origen={origen} onSalida={onSalida} onCerrar={pedirCierre} pie={pie}
      sobre={nueva ? "Blog · Nueva nota" : "Blog · Editar nota"}
      titulo={<span className="line-clamp-2 sm:line-clamp-none">{d?.title.trim() || (nueva ? "Nota nueva" : "Nota")}</span>}
      chips={d && (
        <>
          <ChipOscuro punto={d.is_published ? "bg-status-success" : "bg-neutral-0/50"}>{d.is_published ? "Publicada" : "Borrador"}</ChipOscuro>
          {d.is_pinned && <ChipOscuro punto="bg-brand-400">Fijada</ChipOscuro>}
        </>
      )}>
      <div ref={cuerpo} className="flex flex-col gap-4">
        {!listo ? (
          detalle.estado.tipo === "cargando" || detalle.estado.tipo === "listo" ? (
            <div aria-busy="true" className="flex flex-col gap-4">
              <span className="h-12 rounded-[14px] bg-ink-50" />
              <span className="h-64 rounded-[16px] bg-ink-50" />
            </div>
          ) : (
            <EstadoNoListo estado={detalle.estado} recargar={detalle.recargar} noEncontrado={{ texto: "No encontramos esa nota.", volver: <button type="button" onClick={onCerrar} className="text-sm font-semibold text-brand-600 underline">Volver a la lista</button> }} />
          )
        ) : (
          <>
            <div data-cascada><IndicadorPasos pasos={PASOS} actual={paso} alcanzado={alcanzado} alIr={setPaso} etiqueta="Pasos de la nota" /></div>
            <form data-cascada noValidate onSubmit={(e) => { e.preventDefault(); if (nueva && paso < REVISAR) siguiente(); else void guardar(); }}>
              <PanelesPasos actual={paso} nombres={PASOS}>
                <PasoDatos d={d!} errores={errores} poner={poner} alSalir={alSalir} slugTocado={slugTocado} tocarSlug={() => setSlugTocado(true)} />
                <PasoTexto d={d!} errores={errores} poner={poner} alSalir={alSalir} />
                <PasoRevisar d={d!} nueva={nueva} alIr={setPaso} />
              </PanelesPasos>
              <button type="submit" hidden aria-hidden tabIndex={-1} />
            </form>
          </>
        )}
      </div>
    </Ficha>
  );
}

// --- Los campos -----------------------------------------------------------------------------------------------

const CAMPO = "min-h-[44px] w-full rounded-[10px] border bg-neutral-0 px-3 text-base text-ink-900 outline-none transition-colors duration-150 placeholder:text-neutral-500 focus:border-ink-900 focus:ring-2 focus:ring-ink-900/10 sm:text-sm";
const conError = (e?: string) => `${CAMPO} ${e ? "border-status-error" : "border-ink-200"}`;
const describe = (id: string, error?: string, ayuda?: unknown) => (error ? `nota-${id}-error` : ayuda ? `nota-${id}-ayuda` : undefined);

function Campo({ id, etiqueta, ayuda, error, children, ancho = false }: { id: string; etiqueta: string; ayuda?: ReactNode; error?: string; children: ReactNode; ancho?: boolean }) {
  return (
    <div className={`flex min-w-0 flex-col gap-1.5 ${ancho ? "sm:col-span-2" : ""}`}>
      <label htmlFor={`nota-${id}`} className="font-sub text-xs font-semibold text-ink-900">{etiqueta}</label>
      {children}
      {error ? <p id={`nota-${id}-error`} role="alert" className="text-sm text-status-error">{error}</p>
        : ayuda ? <p id={`nota-${id}-ayuda`} className="text-xs text-neutral-700">{ayuda}</p> : null}
    </div>
  );
}

function Casilla({ id, titulo, texto, valor, onCambiar }: { id: string; titulo: string; texto: string; valor: boolean; onCambiar: (v: boolean) => void }) {
  return (
    <label htmlFor={`nota-${id}`} className={`flex min-h-[64px] cursor-pointer items-start gap-3 rounded-[14px] border p-3.5 transition-colors duration-150 focus-within:ring-2 focus-within:ring-brand-500 ${valor ? "border-ink-900 bg-ink-50" : "border-ink-200 bg-neutral-0"}`}>
      <input id={`nota-${id}`} type="checkbox" checked={valor} onChange={(e) => onCambiar(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-brand-500" />
      <span className="min-w-0">
        <span className="block font-sub text-sm font-semibold text-ink-900">{titulo}</span>
        <span className="block text-xs text-neutral-700">{texto}</span>
      </span>
    </label>
  );
}

type Poner = <K extends keyof NotaDatos>(k: K, v: NotaDatos[K]) => void;
interface PasoProps { d: NotaDatos; errores: Record<string, string>; poner: Poner; alSalir: (c: string) => void }
const grilla = "grid grid-cols-1 gap-4 pt-1 sm:grid-cols-2";

/** Un renglón: Enter no corta el texto, avanza como en un campo. */
const sinRenglones = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
  if (e.key === "Enter") { e.preventDefault(); e.currentTarget.form?.requestSubmit(); }
};

function PasoDatos({ d, errores, poner, alSalir, slugTocado, tocarSlug }: PasoProps & { slugTocado: boolean; tocarSlug: () => void }) {
  return (
    <div className={grilla}>
      <Campo id="title" etiqueta="Título" error={errores.title} ancho>
        <textarea id="nota-title" rows={2} maxLength={200} value={d.title} onBlur={() => alSalir("title")} onKeyDown={sinRenglones}
          aria-invalid={!!errores.title} aria-describedby={describe("title", errores.title)}
          onChange={(e) => { const t = e.target.value.replace(/\s*\n\s*/g, " "); poner("title", t); if (!slugTocado) poner("slug", aSlug(t)); }}
          className={`${conError(errores.title)} resize-none py-2.5 leading-snug`} />
      </Campo>
      <Campo id="slug" etiqueta="Dirección en el sitio" error={errores.slug} ayuda={<span className="[overflow-wrap:anywhere]">/blog/{d.slug || "…"}</span>} ancho>
        <input id="nota-slug" value={d.slug} onBlur={() => alSalir("slug")} aria-invalid={!!errores.slug} aria-describedby={describe("slug", errores.slug, true)}
          onChange={(e) => { tocarSlug(); poner("slug", aSlug(e.target.value)); }} className={conError(errores.slug)} />
      </Campo>
      <Campo id="hook" etiqueta="Gancho" error={errores.hook} ayuda="La frase corta que va sobre la foto." ancho>
        <input id="nota-hook" maxLength={200} value={d.hook} onChange={(e) => poner("hook", e.target.value)} onBlur={() => alSalir("hook")}
          aria-invalid={!!errores.hook} aria-describedby={describe("hook", errores.hook, true)} className={conError(errores.hook)} />
      </Campo>
      <Campo id="teaser" etiqueta="Bajada" error={errores.teaser} ayuda={`El texto de la tarjeta en la lista. ${d.teaser.length} de 300.`} ancho>
        <textarea id="nota-teaser" rows={2} maxLength={300} value={d.teaser} onKeyDown={sinRenglones} onBlur={() => alSalir("teaser")}
          onChange={(e) => poner("teaser", e.target.value.replace(/\s*\n\s*/g, " "))}
          aria-invalid={!!errores.teaser} aria-describedby={describe("teaser", errores.teaser, true)} className={`${conError(errores.teaser)} resize-none py-2.5 leading-snug`} />
      </Campo>
      <Campo id="fecha" etiqueta="Fecha" error={errores.fecha} ayuda="Ordena la lista: la más nueva va primero.">
        <input id="nota-fecha" type="date" value={d.fecha} onChange={(e) => poner("fecha", e.target.value)} onBlur={() => alSalir("fecha")}
          aria-invalid={!!errores.fecha} aria-describedby={describe("fecha", errores.fecha, true)} className={`${conError(errores.fecha)} tabular-nums`} />
      </Campo>
      <Campo id="category" etiqueta="Categoría" ayuda="Por ahora todas son «Cápsula informativa».">
        <input id="nota-category" maxLength={80} value={d.category} onChange={(e) => poner("category", e.target.value)}
          aria-describedby="nota-category-ayuda" className={conError()} />
      </Campo>
      <Galeria valor={d.foto} error={errores.foto} onCambiar={(f) => poner("foto", f)} />
      <Casilla id="is_published" titulo="Publicada en el sitio" texto="Se ve en /blog y tiene su página." valor={d.is_published} onCambiar={(v) => poner("is_published", v)} />
      <Casilla id="is_pinned" titulo="Fijada arriba de todo" texto="Va primera en /blog en lugar de la más nueva. Suelta la que estaba fijada." valor={d.is_pinned} onCambiar={(v) => poner("is_pinned", v)} />
    </div>
  );
}

/** La foto se elige de la galería del sitio: producción no guarda archivos subidos (D-022). */
function Galeria({ valor, error, onCambiar }: { valor: string; error?: string; onCambiar: (f: string) => void }) {
  return (
    <fieldset className="flex min-w-0 flex-col gap-1.5 sm:col-span-2" aria-describedby={error ? "nota-foto-error" : "nota-foto-ayuda"}>
      <legend className="mb-1.5 font-sub text-xs font-semibold text-ink-900">Foto</legend>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-9">
        {FOTOS_BLOG.map((f, i) => (
          <label key={f} className={`relative block aspect-[4/3] cursor-pointer overflow-hidden rounded-[10px] outline-none transition-[box-shadow] duration-150 focus-within:ring-2 focus-within:ring-brand-500 focus-within:ring-offset-2 ${f === valor ? "ring-[3px] ring-ink-900" : "ring-1 ring-ink-200 [@media(hover:hover)]:hover:ring-ink-900"}`}>
            <input type="radio" name="foto" id={i === 0 ? "nota-foto" : undefined} value={f} checked={f === valor} onChange={() => onCambiar(f)} className="sr-only" aria-label={`Foto ${i + 1}`} />
            <Image src={rutaFoto(f)} alt="" fill sizes="(min-width: 1024px) 110px, 30vw" className="object-cover" />
            {f === valor && <span aria-hidden className="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-ink-900 text-[11px] font-bold text-neutral-0">✓</span>}
          </label>
        ))}
      </div>
      {error ? <p id="nota-foto-error" role="alert" className="text-sm text-status-error">{error}</p>
        : <p id="nota-foto-ayuda" className="text-xs text-neutral-700">{pegar("Para sumar fotos a la galería, pedilas: se agregan con una publicación del sitio.")}</p>}
    </fieldset>
  );
}

function PasoTexto({ d, errores, poner, alSalir }: PasoProps) {
  const bloques = bloquesDe(d.body);
  const subtitulos = bloques.filter((b) => b.type === "h").length;
  const n = palabras(d.body);
  return (
    <div className="flex flex-col gap-3 pt-1">
      <div className="rounded-[12px] bg-ink-50 px-3.5 py-2.5 text-sm text-ink-900 ring-1 ring-ink-100">
        <p className="font-semibold">Cómo se escribe</p>
        <ul className="mt-1 flex flex-col gap-0.5 text-xs text-neutral-700">
          <li>Cada renglón es un párrafo.</li>
          <li><span className="font-mono text-ink-900">## </span>al principio del renglón: un subtítulo. Cada subtítulo abre una parte de la nota.</li>
          <li><span className="font-mono text-ink-900">- </span>al principio del renglón: una viñeta.</li>
        </ul>
      </div>
      <Campo id="body" etiqueta="Texto de la nota" error={errores.body}
        ayuda={`${n} ${n === 1 ? "palabra" : "palabras"} · unos ${Math.max(1, Math.round(n / 200))} min de lectura · ${subtitulos} ${subtitulos === 1 ? "subtítulo" : "subtítulos"}`}>
        <textarea id="nota-body" rows={16} maxLength={30000} value={d.body} onChange={(e) => poner("body", e.target.value)} onBlur={() => alSalir("body")}
          aria-invalid={!!errores.body} aria-describedby={describe("body", errores.body, true)} className={`${conError(errores.body)} py-2.5 leading-relaxed`} />
      </Campo>
    </div>
  );
}

/** Todo lo cargado y la nota como se lee: la tarjeta de la lista y el texto con sus partes. */
function PasoRevisar({ d, nueva, alIr }: { d: NotaDatos; nueva: boolean; alIr: (n: number) => void }) {
  const bloques = bloquesDe(d.body);
  const n = palabras(d.body);
  const fecha = /^\d{4}-\d{2}-\d{2}$/.test(d.fecha) ? formatBlogDate(d.fecha) : "Sin fecha";
  return (
    <div className="flex flex-col gap-3 pt-1">
      {nueva && !d.is_published && (
        <p className="rounded-[12px] bg-ink-50 px-3.5 py-2.5 text-sm text-ink-900 ring-1 ring-ink-100">{pegar("Se crea sin publicar: revisala y publicala desde su tarjeta cuando esté lista.")}</p>
      )}
      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <section aria-label="Así se ve en la lista" className="flex min-w-0 flex-col gap-2 rounded-[16px] border border-ink-100 p-4">
          <div className="flex items-center justify-between gap-2">
            <Rotulo>Así se ve en la lista</Rotulo>
            <button type="button" onClick={() => alIr(0)} className="min-h-[36px] rounded-[8px] px-2 font-sub text-sm font-semibold text-brand-600 outline-none focus-visible:ring-2 focus-visible:ring-brand-500 [@media(hover:hover)]:hover:underline">Cambiar</button>
          </div>
          <div className="relative aspect-[4/3] overflow-hidden rounded-[12px] bg-ink-900">
            {d.foto && <Image src={rutaFoto(d.foto)} alt="" fill sizes="(min-width: 1024px) 360px, 90vw" className="object-cover opacity-80" />}
            <p className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink-900/85 to-ink-900/0 p-4 pt-10 font-display text-lg font-semibold leading-snug text-neutral-0">{pegar(d.hook || "Sin gancho")}</p>
          </div>
          <p className="text-xs text-neutral-700">{d.category} · {fecha} · {Math.max(1, Math.round(n / 200))} min</p>
          <p className="font-display text-lg font-semibold leading-snug text-ink-900 [overflow-wrap:anywhere]">{pegar(d.title || "Sin título")}</p>
          <p className="text-sm text-neutral-700 [overflow-wrap:anywhere]">{pegar(d.teaser || "Sin bajada")}</p>
          <dl className="mt-1 flex flex-col gap-1.5 border-t border-ink-100 pt-2 text-sm">
            <div className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-2"><dt className="text-neutral-700">Dirección</dt><dd className="min-w-0 font-semibold text-ink-900 [overflow-wrap:anywhere]">/blog/{d.slug || "…"}</dd></div>
            <div className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-2"><dt className="text-neutral-700">En el sitio</dt><dd className="font-semibold text-ink-900">{d.is_published ? "Publicada" : "Sin publicar"}{d.is_pinned ? " · fijada arriba" : ""}</dd></div>
          </dl>
        </section>
        <section aria-label="El texto" className="flex min-w-0 flex-col gap-2 rounded-[16px] border border-ink-100 p-4">
          <div className="flex items-center justify-between gap-2">
            <Rotulo>El texto</Rotulo>
            <button type="button" onClick={() => alIr(1)} className="min-h-[36px] rounded-[8px] px-2 font-sub text-sm font-semibold text-brand-600 outline-none focus-visible:ring-2 focus-visible:ring-brand-500 [@media(hover:hover)]:hover:underline">Cambiar</button>
          </div>
          {bloques.length ? <Cuerpo bloques={bloques} /> : <p className="text-sm text-neutral-500">Sin texto.</p>}
          <p className="text-xs text-neutral-700">{pegar("En el sitio cada subtítulo abre una parte de la nota, con su foto.")}</p>
        </section>
      </div>
    </div>
  );
}

function Cuerpo({ bloques }: { bloques: ReturnType<typeof bloquesDe> }) {
  // Las viñetas seguidas van juntas en una lista.
  const grupos: { tipo: "p" | "h" | "li"; textos: string[] }[] = [];
  for (const b of bloques) {
    const ultimo = grupos[grupos.length - 1];
    if (b.type === "li" && ultimo?.tipo === "li") ultimo.textos.push(b.text);
    else grupos.push({ tipo: b.type, textos: [b.text] });
  }
  return (
    <div className="flex max-h-[28rem] flex-col gap-2.5 overflow-y-auto pr-1 text-sm leading-relaxed text-ink-900">
      {grupos.map((g, i) =>
        g.tipo === "h" ? <p key={i} className="mt-1 font-display text-base font-semibold">{pegar(g.textos[0]!)}</p>
          : g.tipo === "li" ? <ul key={i} className="list-disc space-y-1 pl-5">{g.textos.map((t, k) => <li key={k}>{sinViuda(t)}</li>)}</ul>
            : <p key={i}>{sinViuda(g.textos[0]!)}</p>,
      )}
    </div>
  );
}
