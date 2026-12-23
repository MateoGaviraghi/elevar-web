/**
 * PDF de la ficha del curso (revisión 2.0, tanda 6; Mateo, 2026-12-23), con el diseño de las fichas modelo de Laura:
 * franja con el logo y «Compartimos lo que aprendimos a hacer», las tres tarjetas, objetivo y temario; «Información
 * de cursada»; «Formas de pago e inscripción». Mismo contenido que la hoja en pantalla (`lib/ficha-curso.ts`).
 * Se arma en el navegador con @react-pdf/renderer (como el comprobante) y se carga recién al tocar el botón.
 * Letra: Titillium Web, la de ELEVAR (`public/fonts/pdf`).
 */
import { Document, Font, Image, Link, Page, Path, StyleSheet, Svg, Text, View, pdf } from "@react-pdf/renderer";
import type { ReactNode } from "react";
import { armarFicha, ICONOS, tieneCursada, type DatosFicha, type FichaCurso, type IconoFicha } from "@/lib/ficha-curso";

Font.register({
  family: "Titillium",
  fonts: [
    { src: "/fonts/pdf/titillium-400.woff", fontWeight: 400 },
    { src: "/fonts/pdf/titillium-600.woff", fontWeight: 600 },
    { src: "/fonts/pdf/titillium-700.woff", fontWeight: 700 },
  ],
});
// Sin cortar palabras con guion.
Font.registerHyphenationCallback((palabra) => [palabra]);

const INK = "#0B1E33";
const TEXTO = "#333333";
const GRIS = "#706F6F";
const NARANJA = "#E94E1B";
/** El naranja de la letra chica: el de la marca no llega al contraste sobre blanco. */
const NARANJA_TEXTO = "#C43E12";
const FONDO = "#F8F4F3";

const MARGEN = 52;

const s = StyleSheet.create({
  // Los márgenes de la hoja dejan lugar a la franja y al pie, que se repiten en cada hoja.
  page: { paddingTop: 104, paddingBottom: 62, paddingHorizontal: MARGEN, fontFamily: "Titillium", fontSize: 9.5, color: TEXTO },
  // El interlineado va en el cuerpo y no en la hoja: con él, react-pdf no dibuja el texto que se calcula al armar (el número de hoja).
  cuerpo: { fontSize: 9.5, lineHeight: 1.4 },
  franja: { position: "absolute", top: 0, left: 0, right: 0, height: 72, backgroundColor: FONDO },
  franjaDibujo: { position: "absolute", top: 0, right: 0, width: 304, height: 72 },
  logo: { position: "absolute", left: MARGEN, top: 21, width: 90, height: 30 },
  lema: { position: "absolute", left: 447, top: 17, fontWeight: 700, fontSize: 14, lineHeight: 1.2, color: "#FFFFFF" },
  pie: { position: "absolute", bottom: 0, left: 0, right: 0, height: 36, paddingHorizontal: MARGEN, backgroundColor: FONDO, flexDirection: "row", alignItems: "center", justifyContent: "space-between", fontSize: 8.5 },
  hoja: { position: "absolute", bottom: 12, right: MARGEN, width: 60, textAlign: "right", fontSize: 8.5 },
  tipo: { fontSize: 15, lineHeight: 1.3, color: NARANJA_TEXTO },
  titulo: { fontWeight: 700, fontSize: 21, lineHeight: 1.18, color: INK, marginTop: 6 },
  bajada: { fontWeight: 600, fontSize: 11.5, color: GRIS, marginTop: 8 },
  tarjeta: { flex: 1, backgroundColor: FONDO, borderTopWidth: 4, borderTopColor: NARANJA, paddingTop: 10, paddingBottom: 12, paddingHorizontal: 10 },
  etiqueta: { fontWeight: 600, fontSize: 8, letterSpacing: 0.3, textTransform: "uppercase", color: INK },
  valor: { fontWeight: 700, fontSize: 13, lineHeight: 1.2, color: NARANJA_TEXTO, marginTop: 8 },
  detalle: { fontSize: 8.5, lineHeight: 1.35, marginTop: 4 },
  seccion: { fontWeight: 600, fontSize: 21, lineHeight: 1.2, color: GRIS },
  rotulo: { fontWeight: 700, fontSize: 10, letterSpacing: 0.2, textTransform: "uppercase", color: NARANJA_TEXTO, marginBottom: 6 },
  bloque: { marginTop: 20 },
  fila: { flexDirection: "row", marginTop: 5 },
  punto: { width: 4, height: 4, borderRadius: 2, backgroundColor: NARANJA, marginTop: 5, marginRight: 9 },
  numero: { width: 20, fontWeight: 700, color: NARANJA_TEXTO },
  fuerte: { fontWeight: 700, color: INK },
  incluye: { width: "49%", backgroundColor: FONDO, flexDirection: "row", alignItems: "center", paddingVertical: 7, paddingHorizontal: 9, marginTop: 5 },
  aviso: { backgroundColor: FONDO, paddingVertical: 10, paddingHorizontal: 11, marginTop: 20 },
  // Curso con mucho texto: un poco más junto, para que no quede una hoja con un solo renglón.
  junta: { paddingTop: 94 },
  cuerpoJunto: { fontSize: 9, lineHeight: 1.3 },
  bloqueJunto: { marginTop: 13 },
  enlace: { color: NARANJA_TEXTO, textDecoration: "none" },
});

/** Lo que Titillium no trae (se vería un cuadrado vacío): la letra griega «μ» y los signos «≥» y «≤». */
const legible = (t: string) => t.replace(/μ/g, "µ").replace(/≥/g, ">=").replace(/≤/g, "<=");

function Icono({ nombre, lado = 13 }: { nombre: IconoFicha; lado?: number }) {
  return (
    <Svg viewBox="0 0 24 24" style={{ width: lado, height: lado }}>
      {ICONOS[nombre].map((d) => (
        <Path key={d} d={d} fill="none" stroke={NARANJA} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" />
      ))}
    </Svg>
  );
}

/** Franja de arriba y pie con el número de hoja, en todas las hojas. */
function Marco() {
  return (
    <>
      <View style={s.franja} fixed>
        <Svg viewBox="0 0 304 72" style={s.franjaDibujo}>
          <Path d="M0 72 42 0H83L41 72Z" fill="#FADCD2" />
          <Path d="M47 72 89 0H130L88 72Z" fill="#EF8560" />
          <Path d="M94 72 136 0H304V72Z" fill={NARANJA} />
        </Svg>
        {/* eslint-disable-next-line jsx-a11y/alt-text -- la Image de react-pdf no tiene alt; el título del documento dice ELEVAR */}
        <Image src="/assets/isologotipo-gris.png" style={s.logo} />
        <Text style={s.lema}>Compartimos lo que{"\n"}aprendimos a hacer</Text>
      </View>
      <View style={s.pie} fixed>
        <Link src="https://www.elevar.com.ar" style={[s.fuerte, { textDecoration: "none" }]}>www.elevar.com.ar</Link>
      </View>
      <Text fixed style={s.hoja} render={({ pageNumber, totalPages }) => `${pageNumber}/${totalPages}`} />
    </>
  );
}

const Rotulo = ({ children }: { children: string }) => (
  <Text style={s.rotulo} minPresenceAhead={40}>{children}</Text>
);

function Tarjetas({ items }: { items: { etiqueta: string; valor: string; detalle: string[]; icono?: IconoFicha }[] }) {
  return (
    <View style={{ flexDirection: "row" }} wrap={false}>
      {items.map((t, i) => (
        <View key={t.etiqueta} style={[s.tarjeta, i > 0 ? { marginLeft: 12 } : {}]}>
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            {t.icono && <View style={{ marginRight: 5 }}><Icono nombre={t.icono} lado={12} /></View>}
            <Text style={s.etiqueta}>{t.etiqueta}</Text>
          </View>
          <Text style={s.valor}>{legible(t.valor)}</Text>
          {t.detalle.map((d) => <Text key={d} style={s.detalle}>{legible(d)}</Text>)}
        </View>
      ))}
    </View>
  );
}

const Punto = ({ children }: { children: ReactNode }) => (
  <View style={s.fila} wrap={false}>
    <View style={s.punto} />
    <Text style={{ flex: 1 }}>{children}</Text>
  </View>
);

function Contacto({ f }: { f: FichaCurso }) {
  return (
    <View style={s.bloque} wrap={false}>
      <Rotulo>Contacto</Rotulo>
      {f.contacto.map((c) => (
        <View key={c.texto} style={[s.fila, { alignItems: "center" }]}>
          <View style={{ marginRight: 8 }}><Icono nombre={c.icono} lado={12} /></View>
          {c.href ? <Link src={c.href} style={{ color: TEXTO, textDecoration: "none" }}>{c.texto}</Link> : <Text>{c.texto}</Text>}
        </View>
      ))}
    </View>
  );
}

function Inscripcion({ f }: { f: FichaCurso }) {
  if (!f.url) return null;
  return (
    <View style={s.bloque} wrap={false}>
      <Rotulo>Inscripción</Rotulo>
      <Text>{f.gratis ? "La inscripción es gratuita. Te anotás en la página del curso:" : "Te inscribís en la página del curso:"}</Text>
      <Link src={f.url} style={[s.enlace, { marginTop: 2 }]}>{f.url.replace(/^https?:\/\//, "")}</Link>
    </View>
  );
}

/** `junta`: la primera hoja (datos, objetivo y temario) con menos aire. `alContar` avisa cuántas hojas salieron. */
function Documento({ f, junta = false, alContar }: { f: FichaCurso; junta?: boolean; alContar?: (hojas: number) => void }) {
  const bloque = junta ? [s.bloque, s.bloqueJunto] : s.bloque;
  const hayCursada = tieneCursada(f);
  return (
    <Document title={`${f.codigo} · ${f.titulo}`} author="ELEVAR" subject="Ficha del curso" language="es">
      <Page size="A4" style={junta ? [s.page, s.junta] : s.page}>
        <Marco />
        <Text fixed style={{ position: "absolute", top: 0, left: 0, fontSize: 1 }} render={({ totalPages }) => { if (totalPages) alContar?.(totalPages); return ""; }} />
        <View style={junta ? [s.cuerpo, s.cuerpoJunto] : s.cuerpo}>
        <Text style={s.tipo}>
          <Text style={{ fontWeight: 700 }}>{f.codigo}</Text>
          {`\u00A0 | \u00A0${f.tipo}`}
        </Text>
        <Text style={s.titulo}>{legible(f.titulo)}</Text>
        {f.bajada && <Text style={s.bajada}>{legible(f.bajada)}</Text>}
        <View style={{ marginTop: junta ? 13 : 20 }}><Tarjetas items={f.tarjetas} /></View>

        {f.encuentros.length > 0 && (
          <View style={bloque}>
            <Rotulo>Encuentros</Rotulo>
            {f.encuentros.map((e) => <Punto key={e}>{e}</Punto>)}
          </View>
        )}
        {f.objetivos.length > 0 && (
          <View style={bloque}>
            <Rotulo>{f.objetivos.length > 1 ? "Objetivos" : "Objetivo"}</Rotulo>
            {f.objetivos.length > 1
              ? f.objetivos.map((o) => <Punto key={o}>{legible(o)}</Punto>)
              : <Text>{legible(f.objetivos[0])}</Text>}
          </View>
        )}
        {f.temario.length > 0 && (
          <View style={bloque}>
            <Rotulo>Temario</Rotulo>
            {f.temario.map((t, i) =>
              t.numero === null ? (
                <View key={i} style={{ marginTop: i ? 12 : 4 }} wrap={false} minPresenceAhead={30}>
                  <Text style={s.fuerte}>{legible(`${t.rotulo}: ${t.titulo}`)}</Text>
                  {t.detalle && <Text>{legible(t.detalle)}</Text>}
                </View>
              ) : (
                <View key={i} style={s.fila} wrap={false}>
                  <Text style={s.numero}>{t.numero}.</Text>
                  <Text style={{ flex: 1 }}>{legible(t.titulo)}</Text>
                </View>
              ),
            )}
          </View>
        )}
        {f.gratis && !hayCursada && (
          <>
            <Inscripcion f={f} />
            <Contacto f={f} />
          </>
        )}
        </View>
      </Page>

      {hayCursada && (
        <Page size="A4" style={s.page}>
          <Marco />
          <View style={s.cuerpo}>
          <Text style={s.seccion}>{f.ebook ? "Información del e-book" : "Información de cursada"}</Text>
          {f.incluye.length > 0 && (
            <View style={s.bloque}>
              <Rotulo>{f.ebook ? "El e-book incluye" : "El curso incluye"}</Rotulo>
              <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between" }}>
                {f.incluye.map((x) => (
                  <View key={x.texto} style={s.incluye} wrap={false}>
                    <View style={{ marginRight: 9 }}><Icono nombre={x.icono} lado={15} /></View>
                    <Text style={{ flex: 1 }}>{legible(x.texto)}</Text>
                  </View>
                ))}
              </View>
            </View>
          )}
          {f.cursada.length > 0 && (
            <View style={s.bloque}>
              <Rotulo>Modalidad y condiciones de cursada</Rotulo>
              {f.cursada.map((p) => (
                <Punto key={p.texto}>
                  {p.rotulo && <Text style={s.fuerte}>{p.rotulo}: </Text>}
                  {p.texto}
                </Punto>
              ))}
            </View>
          )}
          {f.certificado && (
            <View style={s.bloque} wrap={false}>
              <Rotulo>Certificado ELEVAR</Rotulo>
              <Text>{legible(f.certificado.intro)}</Text>
              {f.certificado.tipos.map((t) => (
                <Punto key={t.nombre}>
                  <Text style={s.fuerte}>{legible(t.nombre)}{t.regla ? ": " : ""}</Text>
                  {t.regla ? legible(`${t.regla.replace(/\.$/, "")}.`) : ""}
                </Punto>
              ))}
            </View>
          )}
          {f.costos.length > 0 && (
            <View style={s.bloque} wrap={false}>
              <Rotulo>Costo</Rotulo>
              <Tarjetas items={f.costos.map((c) => ({ ...c, detalle: [c.detalle] }))} />
              {f.fechaPrecios && <Text style={[s.detalle, { color: GRIS, marginTop: 6 }]}>{f.fechaPrecios}</Text>}
            </View>
          )}
          {f.gratis && (
            <>
              <Inscripcion f={f} />
              <Contacto f={f} />
            </>
          )}
          </View>
        </Page>
      )}

      {!f.gratis && (
        <Page size="A4" style={s.page}>
          <Marco />
          <View style={s.cuerpo}>
          <Text style={s.seccion}>Formas de pago e inscripción</Text>
          {f.pagos.map((g) => (
            <View key={g.region} style={s.bloque} wrap={false}>
              <Rotulo>{g.region}</Rotulo>
              {g.opciones.map((o, i) => (
                <Punto key={o.medio}>
                  <Text style={s.fuerte}>{`Opción ${i + 1} | ${legible(o.medio)}`}</Text>
                  {o.detalle ? `: ${o.detalle}` : ""}
                </Punto>
              ))}
            </View>
          ))}
          {f.recordatorio && (
            <View style={s.aviso} wrap={false}>
              <View style={{ flexDirection: "row", alignItems: "center" }}>
                <View style={{ marginRight: 6 }}><Icono nombre="aviso" lado={11} /></View>
                <Text style={[s.etiqueta, { color: NARANJA_TEXTO }]}>Recordatorio</Text>
              </View>
              <Text style={{ marginTop: 4 }}>{f.recordatorio}</Text>
            </View>
          )}
          {f.beneficios.length > 0 && (
            <View style={s.bloque} wrap={false}>
              <Rotulo>Promociones y descuentos</Rotulo>
              <Tarjetas items={f.beneficios.map((b) => ({ ...b, detalle: [b.detalle] }))} />
            </View>
          )}
          <Inscripcion f={f} />
          <Contacto f={f} />
          </View>
        </Page>
      )}
    </Document>
  );
}

/** Arma el PDF y lo descarga como ELEVAR-<código>-ficha.pdf. */
export async function descargarFicha(curso: DatosFicha, url: string): Promise<void> {
  const f = armarFicha(curso, { url });
  const esperadas = 1 + (tieneCursada(f) ? 1 : 0) + (f.gratis ? 0 : 1);
  let hojas = 0;
  let blob = await pdf(<Documento f={f} alContar={(n) => { hojas = n; }} />).toBlob();
  if (hojas > esperadas) {
    // El temario pasó a otra hoja: si con menos aire entra en una, va así; si no, queda la versión cómoda.
    const junto = await pdf(<Documento f={f} junta alContar={(n) => { hojas = n; }} />).toBlob();
    if (hojas === esperadas) blob = junto;
  }
  const href = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = href;
  a.download = f.archivo;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 10_000);
}
