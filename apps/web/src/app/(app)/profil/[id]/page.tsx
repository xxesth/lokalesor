import type { Metadata } from "next";
import { ProfilePage } from "@/features/profile";

export const metadata: Metadata = { title: "Profil" };

export default async function Page({ params, searchParams }: PageProps<"/profil/[id]">) {
  const { id } = await params;
  const { rozetler } = await searchParams;
  return <ProfilePage id={id} showBadges={rozetler === "1"} />;
}
