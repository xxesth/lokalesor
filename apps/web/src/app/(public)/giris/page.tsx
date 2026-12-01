import type { Metadata } from "next";
import { LoginPage } from "@/features/auth";

export const metadata: Metadata = { title: "Giriş" };

export default function GirisPage() {
  return <LoginPage />;
}
