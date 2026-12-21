import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NotaCapsula } from "@/components/blog/nota";
import { datosNota } from "@/components/blog/nota-datos";
import { getNotas } from "@/lib/blog";

// Las notas vienen del backend (D-022): se vuelven a pedir cada 5 minutos, y una nota nueva
// se arma la primera vez que alguien la abre.
export const revalidate = 300;

export async function generateStaticParams() {
  return (await getNotas()).map((p) => ({ slug: p.slug }));
}

export async function generateMetadata(
  props: {
    params: Promise<{ slug: string }>;
  }
): Promise<Metadata> {
  const params = await props.params;
  const post = (await getNotas()).find((p) => p.slug === params.slug);
  if (!post) return { title: "Nota no encontrada — Elevar" };
  return { title: `${post.title} — Blog Elevar`, description: post.teaser };
}

export default async function BlogPostPage(props: { params: Promise<{ slug: string }> }) {
  const params = await props.params;
  const datos = await datosNota(params.slug);
  if (!datos) notFound();
  return <NotaCapsula {...datos} />;
}
