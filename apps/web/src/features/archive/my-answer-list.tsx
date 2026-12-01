"use client";
import { answerPatch, type ArchivedAnswer } from "@lokale/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ErrorNote, FieldLabel, Textarea } from "@/components/ui/misc";
import { getRepository } from "@/data";
import { qk } from "@/data/query-keys";
import { ArchiveItem } from "./archive-item";

const textShape = answerPatch.shape.text.unwrap();
const linkClass = "-mt-1 mb-3 inline-flex min-h-11 items-center self-start text-small font-bold underline underline-offset-4";

/**
 * Lokalin kendi cevapları: düzenle, arşive ekle/kaldır. Cevaplarım ve Soru arşivim ortak kullanır.
 * `linkToQuestion`: soru başlığı soru detayına gider.
 */
export function MyAnswerList({ items, headingLevel = 2, linkToQuestion = false }: { items: ArchivedAnswer[]; headingLevel?: 2 | 3; linkToQuestion?: boolean }) {
  const qc = useQueryClient();
  const [editingId, setEditingId] = useState<string | null>(null);
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: qk.myArchive() });
    // Düzenlenen metin soru detayında ve profildeki son cevaplarda da görünür.
    void qc.invalidateQueries({ queryKey: [...qk.all, "thread"] });
    void qc.invalidateQueries({ queryKey: [...qk.all, "profile"] });
  };
  const toggle = useMutation({
    mutationFn: (v: { id: string; archived: boolean }) => getRepository().updateAnswer(v.id, { archived: v.archived }),
    onSuccess: refresh,
  });
  return (
    <>
      <ErrorNote error={toggle.error} />
      <div className="divide-y divide-line">
        {items.map((a) => (
          <div key={a.answer.id} className="flex flex-col">
            {editingId === a.answer.id ? (
              <EditAnswer
                item={a}
                onClose={() => setEditingId(null)}
                onSaved={() => {
                  setEditingId(null);
                  refresh();
                }}
              />
            ) : (
              <>
                <ArchiveItem item={a} showLocal={false} headingLevel={headingLevel} href={linkToQuestion ? `/soru/${a.questionId}` : undefined} />
                <div className="flex flex-wrap gap-x-6">
                  {linkToQuestion && (
                    <Link href={`/soru/${a.questionId}`} aria-label={`Soruyu gör: ${a.questionText}`} className={linkClass}>
                      Soruyu gör
                    </Link>
                  )}
                  <button type="button" onClick={() => setEditingId(a.answer.id)} aria-label={`Cevabı düzenle: ${a.questionText}`} className={linkClass}>
                    Düzenle
                  </button>
                  <button
                    type="button"
                    onClick={() => toggle.mutate({ id: a.answer.id, archived: !a.answer.archived })}
                    aria-label={`${a.answer.archived ? "Arşivden kaldır" : "Arşive ekle"}: ${a.questionText}`}
                    className={linkClass}
                  >
                    {a.answer.archived ? "Arşivden kaldır" : "Arşive ekle"}
                  </button>
                </div>
              </>
            )}
          </div>
        ))}
      </div>
    </>
  );
}

function EditAnswer({ item, onClose, onSaved }: { item: ArchivedAnswer; onClose: () => void; onSaved: () => void }) {
  const [text, setText] = useState(item.answer.text);
  const trimmed = text.trim();
  const save = useMutation({
    mutationFn: () => getRepository().updateAnswer(item.answer.id, { text: trimmed }),
    onSuccess: onSaved,
  });
  const id = `edit-${item.answer.id}`;
  const unchanged = trimmed === item.answer.text;
  return (
    <div className="flex flex-col gap-3 py-5">
      <p className="text-caption font-semibold text-gray">Soru</p>
      <p className="text-body leading-5.5 font-bold">{item.questionText}</p>
      <div className="flex flex-col gap-2">
        <FieldLabel htmlFor={id} hint="Turist cevabın düzenlendiğini görür.">
          Cevabın
        </FieldLabel>
        <Textarea id={id} rows={4} autoFocus maxLength={textShape.maxLength ?? undefined} value={text} onChange={(e) => setText(e.target.value)} className="border-ink" />
      </div>
      <ErrorNote error={save.error} />
      <div className="flex items-center gap-4">
        <Button size="md" disabled={trimmed.length < (textShape.minLength ?? 5) || unchanged || save.isPending} onClick={() => save.mutate()}>
          Kaydet
        </Button>
        <button type="button" onClick={onClose} className="min-h-11 text-ui font-semibold text-gray hover:text-ink">
          Vazgeç
        </button>
      </div>
    </div>
  );
}
