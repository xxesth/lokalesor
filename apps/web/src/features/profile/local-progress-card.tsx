import { LOCAL_BADGES, type LocalProgress } from "@lokale/contracts";
import { LOCAL_BADGE_LABELS } from "@lokale/domain";
import Image from "next/image";

export function LocalProgressCard({ progress, own }: { progress: LocalProgress; own: boolean }) {
  const badges = own ? LOCAL_BADGES : progress.badges;
  return (
    <section id="rozetler" tabIndex={-1} aria-labelledby="local-progress" className="flex flex-col gap-4 border-b border-line pb-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="local-progress" className="text-lead font-bold lg:text-body-l">Seviye {progress.level}</h2>
        <span className="text-small font-semibold tabular">{progress.xp} XP</span>
      </div>
      {own && (
        <div className="flex flex-col gap-1.5">
          <progress
            className="h-2 w-full appearance-none overflow-hidden rounded-control bg-mist [&::-moz-progress-bar]:bg-ink [&::-webkit-progress-bar]:bg-mist [&::-webkit-progress-value]:bg-ink"
            value={progress.levelXp} max={progress.xpPerLevel} aria-label="Sonraki seviyeye doğru ilerleme"
          />
          <p className="text-small text-gray">
            {progress.level + 1}. seviyeye {progress.xpPerLevel - progress.levelXp} XP kaldı.
          </p>
        </div>
      )}
      <h3 className="text-ui font-bold">Rozetler</h3>
      {badges.length === 0 ? <p className="text-small text-gray">Henüz kazanılmış rozet yok.</p> : (
        <ul className="divide-y divide-line">
          {badges.map((badge) => {
            const earned = progress.badges.includes(badge);
            const { name, requirement } = LOCAL_BADGE_LABELS[badge];
            return (
              <li key={badge} className="flex items-center gap-3 py-2">
                <Image src={`/badges/${badge}.webp`} width={40} height={40} alt="" unoptimized
                  className={earned ? "shrink-0" : "shrink-0 opacity-35"} />
                <div className="flex min-w-0 flex-col">
                  <span className="text-ui font-bold">{name}</span>
                  <span className="text-small text-gray">{requirement}</span>
                  {own && <span className="text-caption font-semibold">{earned ? "Kazanıldı" : "Henüz kazanılmadı"}</span>}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
