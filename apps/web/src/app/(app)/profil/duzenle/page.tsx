import type { Metadata } from "next";
import { ProfileEditPage } from "@/features/profile";

export const metadata: Metadata = { title: "Profili düzenle" };

export default function Page() {
  return <ProfileEditPage />;
}
