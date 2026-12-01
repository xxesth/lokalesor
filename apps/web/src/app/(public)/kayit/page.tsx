import type { Metadata } from "next";
import { SignupPage } from "@/features/auth";

export const metadata: Metadata = { title: "Kayıt ol" };

export default function KayitPage() {
  return <SignupPage />;
}
