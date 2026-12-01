"use client";
import { ROLES, type Role, type Session } from "@lokale/contracts";
import { CITIES } from "@lokale/domain";
import { useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { ErrorNote, FieldLabel, Select } from "@/components/ui/misc";
import { useSession } from "./session-provider";

const roleLabels = { tourist: "Turist", local: "Lokal" };

export function DemoSessionPanel({ session }: { session: Session }) {
  const { role, setCity, setRole, signOut } = useSession();
  const action = useMutation({ mutationFn: (run: () => Promise<void>) => run() });

  return (
    <main id="icerik" tabIndex={-1} className="mx-auto flex w-full max-w-xl flex-col gap-6 px-4 py-10 focus:outline-none lg:px-6">
      <div>
        <h1 className="text-h1-m font-extrabold tracking-heading lg:text-h1-l">{session.user.name}</h1>
        <p className="mt-2 text-ink-2" role="status">Oturum açık · Rolün {roleLabels[role]}</p>
      </div>
      <ErrorNote error={action.error} />
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <FieldLabel htmlFor="session-city">Bulunduğun şehir</FieldLabel>
          <Select
            id="session-city"
            value={session.currentCity}
            disabled={action.isPending}
            onChange={(event) => {
              const city = event.currentTarget.value;
              action.mutate(() => setCity(city));
            }}
          >
            {!CITIES.some(({ id }) => id === session.currentCity) && (
              <option value={session.currentCity}>{session.currentCity}</option>
            )}
            {CITIES.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </Select>
        </div>
        <div className="flex flex-col gap-2">
          <FieldLabel htmlFor="session-role">Rol seçimi</FieldLabel>
          <Select
            id="session-role"
            value={session.roleOverride ?? ""}
            disabled={action.isPending}
            onChange={(event) => {
              const override = (event.currentTarget.value || null) as Role | null;
              action.mutate(() => setRole(override));
            }}
          >
            <option value="">Otomatik</option>
            {ROLES.map((option) => <option key={option} value={option}>{roleLabels[option]}</option>)}
          </Select>
        </div>
      </div>
      <Button variant="secondary" className="self-start" disabled={action.isPending} onClick={() => action.mutate(signOut)}>
        Çıkış yap
      </Button>
    </main>
  );
}
