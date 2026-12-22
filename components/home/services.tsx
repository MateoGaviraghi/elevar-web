import { SERVICIOS } from "@/lib/servicios";
import { Apiladas, type ServicioInicio } from "@/components/home/servicios/apiladas";

/* «Nuestros servicios» (inicio): datos de la sección. Nombre, frase y pictograma son los de Laura, de
 * `lib/servicios.ts`; el diseño está en components/home/servicios/apiladas.tsx. */

/** Fotos de muestra hasta tener las reales {{CONFIRMAR}}. Implementación no usa la de su página
 * (`m4`): es la de la franja que viene justo abajo. */
const FOTO: Record<string, { foto: string; foco: string }> = {
  "implementacion-y-gestion": { foto: "implementacion", foco: "50% 30%" },
  "acreditacion-iso-17025": { foto: "acreditacion", foco: "78% 60%" },
  "asistencia-tecnica": { foto: "asistencia", foco: "72% 60%" },
  "metrologia-legal": { foto: "metrologia", foco: "50% 45%" },
  "auditorias-internas": { foto: "auditorias", foco: "30% 50%" },
};

export function ServicesSection() {
  const items: ServicioInicio[] = SERVICIOS.map((s) => ({
    id: s.id,
    nombre: s.nombre,
    frase: s.frase,
    logo: s.pictogram,
    // El de metrología es de muestra y viene sin círculo: se dibuja en blanco sobre uno {{CONFIRMAR}}.
    suelto: s.id === "metrologia-legal",
    ...FOTO[s.id],
  }));
  return <Apiladas items={items} />;
}
