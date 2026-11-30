"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useRef, useState, type FormEvent } from "react";
import {
  AYUDA_ACCESO,
  AvisoError,
  BotonEnvio,
  BotonTexto,
  CampoCodigo,
  CampoIngreso,
  IngresoMarco,
  esperar,
  useIngreso,
} from "@/components/admin/ingreso";
import { ApiError, enviarCodigo, rutaDeIngreso, rutaDeVuelta } from "@/lib/admin/api";
import { textoDeError } from "@/lib/admin/formato";
import { pegar, sinViuda } from "@/lib/texto";

function FormularioCodigo() {
  const router = useRouter();
  const volver = rutaDeVuelta(useSearchParams().get("volver"));
  const [respaldo, setRespaldo] = useState(false);
  const [codigo, setCodigo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sacudir, setSacudir] = useState(0);
  const [correcto, setCorrecto] = useState(false);
  // «Mantener la sesión en este equipo» (2026-11-30, Mateo: «3 meses»). Va antes del código: el de la app se
  // envía solo al sexto dígito. Destildada por defecto: en una compu compartida no se tilda.
  const [recordar, setRecordar] = useState(false);
  const recordarAhora = useRef(false);
  const { salir } = useIngreso();
  // Guardia sin esperar a React: el envío automático y el botón no pueden mandar dos veces.
  const enviandoAhora = useRef(false);

  async function enviarCon(valor: string) {
    if (enviandoAhora.current) return;
    enviandoAhora.current = true;
    setEnviando(true);
    setError(null);
    try {
      await enviarCodigo(valor, recordarAhora.current);
      // Código aceptado: las casillas se ponen verdes, el botón también, y después la salida.
      setEnviando(false);
      setCorrecto(true);
      await esperar(1050);
      await salir();
      router.replace(volver);
      router.refresh();
    } catch (e) {
      if (e instanceof ApiError && e.sinSesion) {
        // Pasaron más de 5 minutos desde la contraseña: se empieza de nuevo.
        router.replace(rutaDeIngreso(volver));
        return;
      }
      const code = e instanceof ApiError ? e.code : undefined;
      setError(code === "VALIDATION_ERROR" ? textoDeError("CODIGO_INCORRECTO") : textoDeError(code));
      // Con el código de la app se borra para escribir el próximo; el de respaldo se deja para corregirlo.
      if (!respaldo) setCodigo("");
      setSacudir((n) => n + 1);
      setEnviando(false);
      enviandoAhora.current = false;
    }
  }

  /** Con el código de la app, al completar los 6 dígitos se envía solo (pedido de Mateo,
   * 2026-11-18): sin apretar Enter ni «Ingresar». El de respaldo se confirma con el botón. */
  function cambiarCodigoApp(valor: string) {
    setCodigo(valor);
    if (valor.length === 6) void enviarCon(valor);
  }

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    void enviarCon(codigo);
  }

  return (
    <form onSubmit={enviar} className="flex flex-col gap-5" noValidate>
      <AvisoError mensaje={error} />
      <label htmlFor="recordar" className="flex min-h-[44px] cursor-pointer items-start gap-3 rounded-[12px] border border-ink-100 px-3.5 py-3 transition-colors duration-150 focus-within:ring-2 focus-within:ring-brand-500 [@media(hover:hover)]:hover:border-ink-300">
        <input id="recordar" type="checkbox" checked={recordar} disabled={enviando || correcto}
          onChange={(e) => { setRecordar(e.target.checked); recordarAhora.current = e.target.checked; }}
          className="mt-0.5 h-5 w-5 shrink-0 accent-brand-600" />
        <span className="min-w-0">
          <span className="block font-sub text-sm font-semibold text-ink-900">{pegar("Mantener la sesión en este equipo")}</span>
          {/* Una oración por renglón: partidas a la mitad quedaba «No la / tildes». */}
          <span className="block text-xs text-neutral-700">{sinViuda("No te vuelve a pedir el ingreso por 3 meses.")}</span>
          <span className="block text-xs text-neutral-700">{sinViuda("No la tildes en una compu compartida.")}</span>
        </span>
      </label>
      {respaldo ? (
        <CampoIngreso
          key="respaldo"
          etiqueta="Código de respaldo"
          id="codigo"
          type="text"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          required
          value={codigo}
          onChange={(e) => setCodigo(e.target.value)}
        />
      ) : (
        <CampoCodigo
          key="app"
          etiqueta="Código"
          id="codigo"
          valor={codigo}
          alCambiar={cambiarCodigoApp}
          deshabilitado={enviando || correcto}
          sacudir={sacudir}
          correcto={correcto}
        />
      )}
      <BotonEnvio enviando={enviando} texto="Ingresar" textoEnviando="Verificando…" exito={correcto} textoExito="Código correcto" />
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <BotonTexto
          onClick={() => {
            setRespaldo((v) => !v);
            setCodigo("");
            setError(null);
          }}
        >
          {respaldo ? "Usar el código de la app" : "Usar un código de respaldo"}
        </BotonTexto>
        <BotonTexto onClick={() => router.replace(rutaDeIngreso(volver))}>Volver a empezar</BotonTexto>
      </div>
    </form>
  );
}

export default function CodigoPage() {
  return (
    <IngresoMarco
      titulo="Segundo paso"
      bajada="Escribí el código de 6 dígitos que muestra tu app autenticadora. Cambia cada 30 segundos."
      pie={AYUDA_ACCESO}
    >
      <Suspense>
        <FormularioCodigo />
      </Suspense>
    </IngresoMarco>
  );
}
