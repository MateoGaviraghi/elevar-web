"use client";

import Image from "next/image";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { FormularioNota } from "@/components/admin/blog/FormularioNota";
import { rutaFoto } from "@/components/admin/blog/fotos";
import { EstadoNoListo, useErrorDeAccion, type EstadoDatos } from "@/components/admin/datos";
import { useDatosRecordados } from "@/components/admin/lista/memoria";
import { numero } from "@/components/admin/inicio/graficos";
import { Banda, CifraFiltro } from "@/components/admin/lista/Banda";
import { BarraFiltros, Buscador, Limpiar, Menu, Pastilla, type Opcion } from "@/components/admin/lista/BarraFiltros";
import { BotonAccion, BotonFicha, ChipOscuro, CuadroIcono, Rotulo } from "@/components/admin/lista/Botones";
import { Ficha, useAviso } from "@/components/admin/lista/Ficha";
import { Paginacion, TAMANOS } from "@/components/admin/lista/Paginacion";
import { ChipPunto, Tabla, Vacia, type Columna } from "@/components/admin/lista/Tabla";
import { panel } from "@/lib/admin/api";
import { ACCION, CAMPO_NOTA, fechaHora } from "@/lib/admin/formato";
import type { EventoHistorial, NotaCifras, NotaDetalle, NotaFila } from "@/lib/admin/tipos";
import { bloquesDe } from "@/lib/blog";
import { formatBlogDate } from "@/lib/blog-date";
import { gsap, prefersReducedMotion } from "@/lib/gsap";
import { pegar } from "@/lib/texto";

/**
 * Blog (revisión 2.0, tanda 4, D-022), con el armado de Cursos (D-006): banda con tres cifras que filtran (Publicadas,
 * Borradores, Fijada) y «Nueva nota»; buscador por título o dirección; tabla de a 10. Tocar una fila abre la tarjeta
 * de la nota (crece desde la fila; ↑ ↓ recorren, Esc cierra): publicar o sacar del sitio y fijar o soltar (al toque,
 * con «Deshacer»), lo que dice la nota y el historial. El alta y la edición son una tarjeta con pasos (`FormularioNota`).
 */

const POR_DEFECTO = { estado: "TODAS", q: "", pagina: "1", por: "10", ver: "", editar: "" };
type Clave = keyof typeof POR_DEFECTO;

const ESTADOS: Opcion<string>[] = [
  { valor: "TODAS", texto: "Todas" },
  { valor: "PUBLICADAS", texto: "Publicadas" },
  { valor: "BORRADORES", texto: "Borradores" },
  { valor: "FIJADA", texto: "Fijada" },
];
const fechaCorta = (dia: string) => new Intl.DateTimeFormat("es-AR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" }).format(new Date(`${dia}T12:00:00Z`));
const palabras = (t: string) => t.split(/\s+/).filter(Boolean).length;

function Blog() {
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
    if (Object.keys(cambios).some((k) => !["pagina", "por", "ver", "editar"].includes(k))) nuevos.delete("pagina");
    for (const [k, val] of Object.entries(cambios) as [Clave, string][]) {
      if (val === POR_DEFECTO[k]) nuevos.delete(k);
      else nuevos.set(k, val);
    }
    const texto = nuevos.toString();
    return texto ? `${pathname}?${texto}` : pathname;
  }, [params, pathname]);
  // La dirección cambia sin pedirle nada al servidor (15-MEMORY 2026-11-25: router.replace se sentía «tildado»).
  const ir = useCallback((cambios: Partial<Record<Clave, string>>) => window.history.replaceState(null, "", enlace(cambios)), [enlace]);

  const claveLista = [v.estado, v.q, pagina, por].join("|");
  const lista = useDatosRecordados(() => panel.notas({ estado: v.estado, q: v.q, page: pagina, page_size: por }), [claveLista]);
  const cifras = useDatosRecordados(() => panel.notaCifras(), []);
  const { aviso, avisar } = useAviso();
  const refrescar = useCallback(() => {
    lista.recargar();
    cifras.recargar();
  }, [lista, cifras]);

  const filas = lista.estado.tipo === "listo" ? lista.estado.datos.results : [];
  const total = lista.estado.tipo === "listo" ? lista.estado.datos.count : 0;
  const hayFiltros = v.estado !== "TODAS" || v.q !== "";

  const ver = Number.parseInt(v.ver, 10) || 0;
  const idx = filas.findIndex((f) => f.id === ver);
  const [mostrada, setMostrada] = useState(ver);
  if (ver && ver !== mostrada) setMostrada(ver);
  const editar = v.editar === "nueva" ? "nueva" : Number.parseInt(v.editar, 10) || 0;
  const [formulario, setFormulario] = useState<number | "nueva" | 0>(editar);
  if (editar && editar !== formulario) setFormulario(editar);
  const volverA = useRef(0);
  const origenNueva = useRef<HTMLElement | null>(null);

  const filaDe = useCallback((id: number) => () => {
    const el = [...document.querySelectorAll<HTMLElement>(`[data-fila="${id}"]`)].find((f) => f.offsetParent !== null);
    return el?.getBoundingClientRect() ?? null;
  }, []);
  const alSalirFicha = useCallback(() => {
    const id = mostrada;
    setMostrada(0);
    if (!new URLSearchParams(window.location.search).get("editar"))
      [...document.querySelectorAll<HTMLElement>(`[data-fila="${id}"] [data-accion], [data-fila="${id}"]`)].find((b) => b.offsetParent !== null)?.focus();
  }, [mostrada]);
  const abrirFormulario = (id: number | "nueva", desdeTarjeta = false) => {
    volverA.current = desdeTarjeta && id !== "nueva" ? id : 0;
    ir({ ver: "", editar: String(id) });
  };

  const columnas: Columna<NotaFila>[] = [
    { titulo: "Nota", celda: (n) => <Nota n={n} />, flexible: true },
    { titulo: "Fecha", celda: (n) => <span className="whitespace-nowrap font-sub text-sm font-semibold tabular-nums text-ink-900">{fechaCorta(n.fecha)}</span>, centro: true, ocultar: "hidden md:table-cell" },
    { titulo: "Estado", celda: (n) => <Estado n={n} />, centro: true },
    { titulo: "Acciones", centro: true, celda: (n) => <BotonAccion icono="editar" onClick={() => abrirFormulario(n.id)} etiqueta={`Editar ${n.title}`}>Editar</BotonAccion> },
  ];

  const pastillas: ReactNode[] = [];
  if (v.estado !== "TODAS") pastillas.push(<Pastilla key="e" texto={ESTADOS.find((o) => o.valor === v.estado)?.texto ?? v.estado} onQuitar={() => ir({ estado: "TODAS" })} />);
  if (v.q) pastillas.push(<Pastilla key="q" texto={`«${v.q}»`} onQuitar={() => ir({ q: "" })} />);
  const limpiar = () => ir({ estado: "TODAS", q: "" });

  return (
    <div className="mx-auto flex w-full max-w-[1480px] flex-col gap-3 xl:h-[calc(100dvh-4rem)]">
      <Banda sobre="Catálogo" titulo="Blog"
        contador={cifras.estado.tipo === "listo" ? `${numero(cifras.estado.datos.publicadas)} ${cifras.estado.datos.publicadas === 1 ? "publicada" : "publicadas"}` : undefined}
        derecha={
          <span ref={(el) => void (origenNueva.current = el)} className="inline-block">
            <BotonFicha onClick={() => abrirFormulario("nueva")} icono="mas">Nueva nota</BotonFicha>
          </span>
        }>
        <Cifras estado={cifras.estado} v={v} enlace={enlace} />
      </Banda>

      <div className="flex min-h-0 flex-1 flex-col gap-3">
        <BarraFiltros pastillas={pastillas.length ? <>{pastillas}<Limpiar onLimpiar={limpiar} /></> : undefined}>
          <Buscador etiqueta="Buscar por título o dirección" valor={v.q} onCambiar={(q) => ir({ q })} />
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:flex">
            <Menu etiqueta="Cuáles" valor={v.estado} opciones={ESTADOS} porDefecto="TODAS" onCambiar={(estado) => ir({ estado })} />
          </div>
        </BarraFiltros>

        {lista.estado.tipo !== "listo" && lista.estado.tipo !== "cargando" ? (
          <div className="min-h-0 flex-1 overflow-auto rounded-[18px] border border-ink-100 bg-neutral-0 p-4">
            <EstadoNoListo estado={lista.estado} recargar={lista.recargar} />
          </div>
        ) : (
          <Tabla etiqueta="Notas del blog" filas={filas} columnas={columnas} clave={(n) => n.id} activa={ver || null}
            alAbrir={(n) => ir({ ver: String(n.id) })} movil={(n) => <FilaMovil n={n} />} cargando={lista.estado.tipo === "cargando"}
            vacio={hayFiltros
              ? <Vacia titulo="No hay notas con estos filtros." texto={pegar("Probá con otra búsqueda o mirá todas.")} accion={<Limpiar onLimpiar={limpiar} />} />
              : <Vacia titulo="Todavía no hay notas cargadas." texto={pegar("Cargá la primera con «Nueva nota».")} accion={<BotonFicha onClick={() => abrirFormulario("nueva")} icono="mas">Nueva nota</BotonFicha>} />}
            pie={total > 0 ? <Paginacion total={total} pagina={pagina} porPagina={por} onPagina={(n) => ir({ pagina: String(n) })} onPorPagina={(n) => ir({ por: String(n), pagina: "1" })} /> : undefined} />
        )}
      </div>

      {mostrada > 0 && (
        <FichaNota id={mostrada} abierta={!!ver} fila={filas.find((f) => f.id === mostrada)} origen={filaDe(mostrada)} onSalida={alSalirFicha}
          onCerrar={() => ir({ ver: "" })} avisar={avisar} onCambio={refrescar} onEditar={() => abrirFormulario(mostrada, true)}
          posicion={idx >= 0 ? `${idx + 1} de ${filas.length}` : undefined}
          onAnterior={idx > 0 ? () => ir({ ver: String(filas[idx - 1]!.id) }) : undefined}
          onSiguiente={idx >= 0 && idx < filas.length - 1 ? () => ir({ ver: String(filas[idx + 1]!.id) }) : undefined} />
      )}
      {formulario !== 0 && (
        <FormularioNota key={String(formulario)} abierta={!!editar} notaId={formulario === "nueva" ? null : formulario}
          origen={formulario === "nueva" ? () => origenNueva.current?.getBoundingClientRect() ?? null : filaDe(formulario)}
          onCerrar={() => ir({ editar: "", ver: volverA.current ? String(volverA.current) : "" })}
          onSalida={() => setFormulario(0)}
          onGuardado={(nota, nueva) => {
            refrescar();
            avisar(nueva ? "Nota creada. Revisala y publicala cuando esté lista." : "Cambios guardados. En el sitio se ven en unos 10 minutos.");
            ir({ editar: "", ver: String(nota.id) });
          }} />
      )}
      {aviso}
    </div>
  );
}

// --- La banda --------------------------------------------------------------------------------------------

function Cifras({ estado, v, enlace }: { estado: EstadoDatos<NotaCifras>; v: typeof POR_DEFECTO; enlace: (c: Partial<Record<Clave, string>>) => string }) {
  if (estado.tipo !== "listo") {
    return <>{[0, 1, 2].map((k) => <span key={k} aria-hidden className="h-16 rounded-[16px] bg-neutral-0/[0.06] ring-1 ring-neutral-0/10" />)}</>;
  }
  const d = estado.datos;
  const base = { pagina: "1", ver: "", editar: "", q: "" };
  const elegida = (e: string) => !v.q && v.estado === e;
  const href = (e: string) => enlace({ ...base, estado: elegida(e) ? "TODAS" : e });
  return (
    <>
      <CifraFiltro href={href("PUBLICADAS")} icono="ojo" nombre="Publicadas" detalle="Se ven en /blog" valor={d.publicadas} elegida={elegida("PUBLICADAS")} />
      <CifraFiltro href={href("BORRADORES")} icono="editar" nombre="Borradores" detalle="Cargadas, sin publicar" valor={d.borradores} elegida={elegida("BORRADORES")} />
      <CifraFiltro href={href("FIJADA")} icono="nota" nombre="Fijada" detalle={d.fijada ? "Arriba de todo en /blog" : "Arriba va la más nueva"} valor={d.fijada ? 1 : 0} elegida={elegida("FIJADA")} />
    </>
  );
}

// --- Las celdas -------------------------------------------------------------------------------------------

function Nota({ n }: { n: NotaFila }) {
  return (
    <span className="flex min-w-0 items-center gap-3">
      <span aria-hidden className="relative h-9 w-12 shrink-0 overflow-hidden rounded-[8px] bg-ink-50 ring-1 ring-ink-100">
        <Image src={rutaFoto(n.foto)} alt="" fill sizes="48px" className="object-cover" />
      </span>
      <span className="min-w-0">
        <span className="block truncate font-semibold text-ink-900" title={n.title}>{n.title}</span>
        <span className="block truncate text-xs text-neutral-700" title={n.teaser}>{n.teaser}</span>
      </span>
    </span>
  );
}

function Estado({ n }: { n: NotaFila }) {
  return (
    <span className="inline-flex flex-col items-center gap-1">
      <ChipPunto texto={n.is_published ? "Publicada" : "Borrador"} tono={n.is_published ? "ok" : "neutro"} />
      {n.is_pinned && <span className="font-sub text-[11px] font-semibold uppercase tracking-wider text-brand-600">Fijada</span>}
    </span>
  );
}

function FilaMovil({ n }: { n: NotaFila }) {
  return (
    <span className="flex flex-col gap-1.5">
      <Nota n={n} />
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1 pl-[3.75rem] text-xs text-neutral-700">
        <span className="tabular-nums">{fechaCorta(n.fecha)}</span>
        <ChipPunto texto={n.is_published ? "Publicada" : "Borrador"} tono={n.is_published ? "ok" : "neutro"} />
        {n.is_pinned && <span className="font-sub font-semibold uppercase tracking-wider text-brand-600">Fijada</span>}
      </span>
    </span>
  );
}

// --- La tarjeta de la nota ----------------------------------------------------------------------------------

interface FichaNotaProps {
  id: number;
  abierta: boolean;
  fila?: NotaFila;
  origen: () => DOMRect | null;
  onSalida: () => void;
  posicion?: string;
  onCerrar: () => void;
  onAnterior?: () => void;
  onSiguiente?: () => void;
  onEditar: () => void;
  onCambio: () => void;
  avisar: (texto: string, deshacer?: () => void) => void;
}

function FichaNota({ id, abierta, fila, origen, onSalida, posicion, onCerrar, onAnterior, onSiguiente, onEditar, onCambio, avisar }: FichaNotaProps) {
  const { estado, recargar, setEstado } = useDatosRecordados(() => panel.nota(String(id)), [id]);
  const cuerpo = useRef<HTMLDivElement>(null);
  const [cambiando, setCambiando] = useState<"publicar" | "fijar" | null>(null);
  const errorDeAccion = useErrorDeAccion();
  const n = estado.tipo === "listo" && estado.datos.id === id ? estado.datos : null;
  const cabeza = n ?? fila ?? null;

  useLayoutEffect(() => {
    const partes = cuerpo.current?.querySelectorAll<HTMLElement>("[data-entra]");
    if (!n || !partes?.length || prefersReducedMotion()) return;
    gsap.fromTo(partes, { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.3, stagger: 0.05, ease: "power3.out", clearProps: "opacity,transform" });
  }, [n?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Publicar o fijar: al toque, con «Deshacer». */
  const cambiar = async (campo: "is_published" | "is_pinned", valor: boolean, deshaciendo = false) => {
    setCambiando(campo === "is_published" ? "publicar" : "fijar");
    try {
      const nueva = await panel.editarNota(id, { [campo]: valor });
      setEstado({ tipo: "listo", datos: nueva });
      onCambio();
      if (!deshaciendo) {
        const texto = campo === "is_published"
          ? valor ? "Publicada: en unos 10 minutos se ve en /blog." : "Sacada del sitio: en unos 10 minutos deja de verse."
          : valor ? "Fijada: en unos 10 minutos va arriba de todo en /blog." : "Soltada: arriba vuelve a ir la más nueva.";
        avisar(texto, () => void cambiar(campo, !valor, true));
      }
    } catch (e) {
      avisar(errorDeAccion(e) ?? "No se pudo cambiar. Probá de nuevo.");
    } finally {
      setCambiando(null);
    }
  };

  const pie = (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className="text-xs text-neutral-700">{posicion ? `Nota ${posicion} de esta página` : " "}</span>
      {n && <span className="text-xs text-neutral-700">Actualizada {fechaHora(n.updated_at)}</span>}
    </div>
  );

  return (
    <Ficha abierta={abierta} origen={origen} onSalida={onSalida} sobre="Catálogo · Blog" posicion={posicion}
      onCerrar={onCerrar} onAnterior={onAnterior} onSiguiente={onSiguiente} pie={pie}
      titulo={<span className="line-clamp-3 sm:line-clamp-none" title={cabeza?.title}>{cabeza ? cabeza.title : "Nota"}</span>}
      chips={cabeza && (
        <>
          <ChipOscuro punto={cabeza.is_published ? "bg-status-success" : "bg-neutral-0/50"}>{cabeza.is_published ? "Publicada" : "Borrador"}</ChipOscuro>
          <ChipOscuro>{fechaCorta(cabeza.fecha)}</ChipOscuro>
          {cabeza.is_pinned && <ChipOscuro punto="bg-brand-400">Fijada</ChipOscuro>}
        </>
      )}>
      <div ref={cuerpo}>
        {!n && (estado.tipo === "cargando" || estado.tipo === "listo") ? (
          <div aria-busy="true" className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            <span className="h-72 rounded-[16px] bg-ink-50" />
            <span className="h-72 rounded-[16px] bg-ink-50" />
          </div>
        ) : !n ? (
          <EstadoNoListo estado={estado} recargar={recargar} noEncontrado={{ texto: "No encontramos esa nota.", volver: <button type="button" onClick={onCerrar} className="text-sm font-semibold text-brand-600 underline">Volver a la lista</button> }} />
        ) : (
          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            <div className="flex min-w-0 flex-col gap-3">
              <LaNota n={n} onEditar={onEditar} />
              <Historial eventos={n.historial} />
            </div>
            <div className="flex min-w-0 flex-col gap-3 lg:sticky lg:top-0">
              <EnElSitio n={n} cambiando={cambiando} onCambiar={(c, val) => void cambiar(c, val)} onEditar={onEditar} />
            </div>
          </div>
        )}
      </div>
    </Ficha>
  );
}

function EnElSitio({ n, cambiando, onCambiar, onEditar }: { n: NotaDetalle; cambiando: "publicar" | "fijar" | null; onCambiar: (c: "is_published" | "is_pinned", v: boolean) => void; onEditar: () => void }) {
  return (
    <section data-entra data-escribe aria-labelledby="sitio-titulo" className="flex flex-col gap-3 rounded-[16px] border border-ink-100 p-4">
      <header className="flex items-center gap-3">
        <CuadroIcono nombre={n.is_published ? "ojo" : "ocultar"} tono={n.is_published ? "exito" : "suave"} />
        <div className="min-w-0">
          <h3 id="sitio-titulo" className="font-display text-lg font-semibold leading-tight text-ink-900">{n.is_published ? "Publicada en el sitio" : "Sin publicar"}</h3>
          <p className="text-xs text-neutral-700">
            {n.is_published
              ? n.is_pinned ? pegar("Va arriba de todo en /blog.") : "Se ve en /blog y tiene su página."
              : "Solo se ve acá, en el panel."}
          </p>
        </div>
      </header>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
        <BotonFicha onClick={onEditar} icono="editar">Editar nota</BotonFicha>
        {n.is_published
          ? <BotonFicha variante="contorno" onClick={() => onCambiar("is_published", false)} deshabilitado={!!cambiando} icono="ocultar">{cambiando === "publicar" ? "Sacando…" : "Sacar del sitio"}</BotonFicha>
          : <BotonFicha variante="contorno" onClick={() => onCambiar("is_published", true)} deshabilitado={!!cambiando} icono="tilde">{cambiando === "publicar" ? "Publicando…" : "Publicar"}</BotonFicha>}
        {n.is_pinned
          ? <BotonFicha variante="contorno" onClick={() => onCambiar("is_pinned", false)} deshabilitado={!!cambiando} icono="quitar">{cambiando === "fijar" ? "Soltando…" : "Soltar"}</BotonFicha>
          : <BotonFicha variante="contorno" onClick={() => onCambiar("is_pinned", true)} deshabilitado={!!cambiando} icono="nota">{cambiando === "fijar" ? "Fijando…" : "Fijar arriba"}</BotonFicha>}
        {n.is_published && <BotonFicha variante="contorno" href={`/blog/${n.slug}`} externo icono="abrir">Ver en el sitio</BotonFicha>}
      </div>
    </section>
  );
}

/** La nota en corto: su tarjeta y su texto. */
function LaNota({ n, onEditar }: { n: NotaDetalle; onEditar: () => void }) {
  const bloques = bloquesDe(n.body);
  const subtitulos = bloques.filter((b) => b.type === "h").length;
  const p = palabras(n.body);
  return (
    <section data-entra aria-labelledby="nota-titulo" className="flex flex-col gap-3 rounded-[16px] border border-ink-100 p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 id="nota-titulo" className="font-display text-lg font-semibold leading-tight text-ink-900">La nota</h3>
        <button type="button" onClick={onEditar} className="min-h-[36px] rounded-[8px] px-2 font-sub text-sm font-semibold text-brand-600 outline-none focus-visible:ring-2 focus-visible:ring-brand-500 [@media(hover:hover)]:hover:underline">Editar</button>
      </div>
      <div className="grid gap-3 sm:grid-cols-[10rem_minmax(0,1fr)]">
        <div className="relative aspect-[4/3] overflow-hidden rounded-[12px] bg-ink-50">
          <Image src={rutaFoto(n.foto)} alt="" fill sizes="160px" className="object-cover" />
        </div>
        <div className="min-w-0">
          <p className="font-sub text-xs font-semibold text-brand-600">{n.category} · {formatBlogDate(n.fecha)}</p>
          <p className="mt-1 text-sm font-semibold text-ink-900 [overflow-wrap:anywhere]">{pegar(n.hook)}</p>
          <p className="mt-1 text-sm text-neutral-700 [overflow-wrap:anywhere]">{pegar(n.teaser)}</p>
        </div>
      </div>
      <dl className="grid gap-2 sm:grid-cols-3">
        <Mini k="Texto" v={`${p} palabras`} />
        <Mini k="Lectura" v={`${Math.max(1, Math.round(p / 200))} min`} />
        <Mini k="Partes" v={subtitulos ? `${subtitulos} subtítulos` : "Sin subtítulos"} />
      </dl>
      <p className="text-xs text-neutral-700 [overflow-wrap:anywhere]">Dirección: /blog/{n.slug}</p>
    </section>
  );
}

function Mini({ k, v }: { k: string; v: string }) {
  return (
    <div className="min-w-0 rounded-[12px] bg-ink-50 px-3 py-2">
      <dt className="font-sub text-[11px] font-semibold uppercase tracking-wider text-ink-500">{k}</dt>
      <dd className="truncate text-sm font-semibold text-ink-900" title={v}>{v}</dd>
    </div>
  );
}

function Historial({ eventos }: { eventos: EventoHistorial[] }) {
  if (!eventos.length) return null;
  return (
    <section data-entra aria-label="Historial" className="rounded-[16px] border border-ink-100 p-4">
      <Rotulo>Historial</Rotulo>
      <ol className="mt-2 flex max-h-64 flex-col gap-2.5 overflow-y-auto">
        {eventos.map((e, k) => {
          const campos = Array.isArray(e.detalle.campos) ? (e.detalle.campos as string[]).map((x) => CAMPO_NOTA[x] ?? x) : [];
          return (
            <li key={k} className="flex gap-3 text-sm">
              <span aria-hidden className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${e.accion.endsWith(".alta") ? "bg-status-success" : "bg-ink-200"}`} />
              <div className="min-w-0 flex-1">
                <p className="text-ink-900">{ACCION[e.accion] ?? e.accion}{campos.length ? `: ${campos.join(", ")}` : ""}</p>
                <p className="text-xs text-neutral-700">{e.persona} · {fechaHora(e.fecha)}</p>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

export default function BlogPage() {
  return (
    <Suspense>
      <Blog />
    </Suspense>
  );
}
