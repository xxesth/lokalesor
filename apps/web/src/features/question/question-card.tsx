import type { PersonColor, Question } from "@lokale/contracts";
import { BUDGET_LABELS, TOPIC_LABELS, districtName } from "@lokale/domain";
import type { ReactNode } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Tag } from "@/components/ui/chip";
import { cn } from "@/lib/cn";

/** Sis zeminli soru kartı + etiketler. */
export function QuestionTags({ q }: { q: Question }) {
  const d = districtName(q.district);
  return (
    <div className="flex flex-wrap gap-1">
      <Tag onMist>{TOPIC_LABELS[q.topic]}</Tag>
      <Tag onMist>{BUDGET_LABELS[q.budget]}</Tag>
      {d && <Tag onMist>{d}</Tag>}
    </div>
  );
}

export function QuestionCard({
  q,
  asker,
  meta,
  right,
  action,
  large,
}: {
  q: Question;
  asker: { name: string; color: PersonColor };
  meta: string;
  right?: ReactNode;
  /** Etiket satırının sağında, kartın içinde (ör. açık havuzda "Cevapla"). */
  action?: ReactNode;
  large?: boolean;
}) {
  return (
    <section className={cn("flex flex-col gap-3 rounded-panel bg-mist p-4", large && "lg:rounded-panel-l lg:p-6")}>
      <div className="flex items-center gap-2 text-meta text-gray">
        <Avatar name={asker.name} color={asker.color} size={22} />
        <span className="font-semibold text-ink">{asker.name}</span>
        <span>· {meta}</span>
        {right && <span className="ml-auto">{right}</span>}
      </div>
      <p className={cn("text-body-l font-semibold", large && "lg:text-question-l lg:font-bold lg:leading-9 lg:tracking-title")}>{q.text}</p>
      {action ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <QuestionTags q={q} />
          {action}
        </div>
      ) : (
        <QuestionTags q={q} />
      )}
    </section>
  );
}
