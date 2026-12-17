import { CONTACT } from "@/lib/contact";
import { MODALITIES } from "@/lib/formacion-modalities";
import { SERVICIOS as SERVICIOS_DATA, hrefServicio } from "@/lib/servicios";

// Cada servicio tiene su propia página de detalle (nombres y orden de `lib/servicios.ts`).
export const SERVICIOS = SERVICIOS_DATA.map((s) => ({ label: s.nombre, href: hrefServicio(s.id) }));

export const FORMACION = [
  { label: "Todos los cursos", href: "/formacion" },
  { label: "Online en vivo", href: "/formacion/cursos-online-en-vivo" },
  { label: "Asincrónicos", href: "/formacion/cursos-asincronicos" },
  { label: "Webinars gratuitos", href: "/formacion/webinars-gratuitos" },
  { label: "E-Books", href: "/formacion/e-books" },
  { label: "Promociones", href: "/promociones" },
];

/** Tarjeta del menú desplegable: pictograma + título corto + bajada de Laura. */
export interface NavCard {
  label: string;
  href: string;
  pictogram: string;
  desc: string;
}

/** "Formación" en el menú: las 4 modalidades (títulos y bajadas de `formacion-modalities`). */
export const NAV_FORMACION_CARDS: NavCard[] = MODALITIES.map((m) => ({
  label: m.title,
  href: `/formacion/${m.slug}`,
  pictogram: m.img,
  desc: m.desc,
}));

export const PLATAFORMA_URL = "https://aulavirtual.elevar.com.ar";

/** WhatsApp comercial (1 a 1). El número vive en `lib/contact.ts`. */
export const WHATSAPP_URL = CONTACT.whatsappUrl;

/**
 * Comunidad de WhatsApp de Elevar. El enlace de invitación definitivo lo provee
 * Elevar; se configura con NEXT_PUBLIC_WHATSAPP_COMUNIDAD_URL.
 */
export const COMUNIDAD_WHATSAPP_URL =
  process.env.NEXT_PUBLIC_WHATSAPP_COMUNIDAD_URL ?? "https://chat.whatsapp.com/DvRcHiEneWF6y8UbiQ9W3H";
