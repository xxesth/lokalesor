import type { CityId, Role, Session, User } from "@lokale/contracts";

/** İlk rol ev şehrine göre belirlenir. Oturumdaki rol tercihi önceliklidir. */
export function resolveRole(user: Pick<User, "homeCity">, currentCity: CityId, override: Role | null): Role {
  if (override) return override;
  return user.homeCity === currentCity ? "local" : "tourist";
}

export function keepRoleOnCityChange(user: Pick<User, "homeCity">, currentCity: CityId, override: Role | null, nextCity: CityId): Role | null {
  const currentRole = resolveRole(user, currentCity, override);
  return override ?? (currentRole === resolveRole(user, nextCity, null) ? null : currentRole);
}

export function openPoolCity({ user, currentCity, roleOverride }: Session): CityId {
  return resolveRole(user, currentCity, roleOverride) === "local" ? currentCity : user.homeCity;
}
