import type { Metadata } from "next";
import { ServiciosListado } from "@/components/servicios/servicios";

export const metadata: Metadata = {
  title: "Servicios — Elevar",
  description:
    "Implementación y gestión de sistemas de calidad, acreditación de laboratorios ISO/IEC 17025, asistencia técnica, metrología legal y auditorías.",
};

export default function ServiciosPage() {
  return <ServiciosListado />;
}
