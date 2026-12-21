import type { Metadata } from "next";
import { CheckoutClient } from "@/components/checkout/checkout-client";

export const metadata: Metadata = {
  title: "Pago — Elevar",
  robots: { index: false, follow: false },
};

export default function CheckoutPage() {
  return (
    <div className="letra-elevar contents">
      <CheckoutClient />
    </div>
  );
}
