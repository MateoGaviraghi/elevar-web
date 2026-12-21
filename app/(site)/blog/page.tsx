import type { Metadata } from "next";
import { BlogLista } from "@/components/blog/lista";
import { getCapsulas } from "@/components/blog/datos";

export const metadata: Metadata = {
  title: "Blog — Elevar",
  description:
    "Cápsulas informativas sobre calidad de laboratorios, ISO/IEC 17025, incertidumbre, auditorías y no conformidades.",
};

// Las notas vienen del backend (D-022) y se vuelven a pedir cada 5 minutos.
export const revalidate = 300;

export default async function BlogPage() {
  // La lista no usa el texto de cada nota: no viaja al navegador.
  const capsulas = (await getCapsulas()).map((c) => ({ ...c, bloques: [] }));
  return <BlogLista capsulas={capsulas} />;
}
