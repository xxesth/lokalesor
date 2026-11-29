import type { Metadata } from "next";
import { Suspense } from "react";
import { InboxPage } from "@/features/inbox";
import { RoleGate } from "@/features/shell";

export const metadata: Metadata = { title: "Gelen kutusu" };

export default function Page() {
  return (
    <RoleGate role="local">
      {/* InboxPage `?soru=` okur (useSearchParams) */}
      <Suspense>
        <InboxPage />
      </Suspense>
    </RoleGate>
  );
}
