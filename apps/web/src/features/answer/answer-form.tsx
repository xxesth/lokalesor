"use client";
import type { Id, PersonColor, Question } from "@lokale/contracts";
import { ANSWER_TEMPLATES, messages } from "@lokale/domain";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { ErrorNote, FieldLabel, Textarea } from "@/components/ui/misc";
import { getRepository } from "@/data";
import { qk } from "@/data/query-keys";
import { cn } from "@/lib/cn";
import { QuestionTags } from "@/features/question";

export type AnswerFormResult = "answered" | "declined";

/** Ekran okuyucu duyurusu: form kapandığında odak kaybolur, sonucu söyleyelim. */
export function answerResultText(result: AnswerFormResult, touristName: string) {
  return result === "answered" ? `Cevabın ${messages.dative(touristName)} gönderildi.` : "Soru sıradaki lokale geçti.";
}

/**
 * Lokalin eforu minimum: şablona dokun → boşlukları doldur → gönder (hedef 30 sn).
 * `assignmentId` varsa gelen kutusu atamasını cevaplar ("Bilmiyorum" ile sıradakine geçirilebilir);
 * yoksa açık havuzdan gönüllü cevap verir (atama yok, geçme seçeneği de yok).
 */
export function AnswerForm({
  item,
  assignmentId,
  onDone,
}: {
  item: { question: Question; touristName: string; touristColor: PersonColor };
  assignmentId?: Id;
  onDone: (result: AnswerFormResult) => void;
}) {
  const qc = useQueryClient();
  const [text, setText] = useState("");
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [archive, setArchive] = useState(true);

  const done = (result: AnswerFormResult) => {
    void qc.invalidateQueries({ queryKey: qk.inbox() });
    void qc.invalidateQueries({ queryKey: qk.openPool() });
    onDone(result);
  };
  const submit = useMutation({
    mutationFn: () =>
      assignmentId
        ? getRepository().submitAnswer({ assignmentId, text, templateId, archive })
        : getRepository().answerFromPool({ questionId: item.question.id, text, templateId, archive }),
    onSuccess: () => done("answered"),
    // Havuzda başka lokal önce cevapladıysa liste tazelensin.
    onError: () => void qc.invalidateQueries({ queryKey: qk.openPool() }),
  });
  const decline = useMutation({ mutationFn: () => getRepository().declineAssignment(assignmentId!), onSuccess: () => done("declined") });

  function applyTemplate(id: string, t: string) {
    setTemplateId(id);
    setText((cur) => (cur.trim() ? `${cur.trim()} ${t}` : t));
  }

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3 rounded-panel bg-mist p-4 lg:p-5">
        <span className="flex items-center gap-2 text-small">
          <Avatar name={item.touristName} color={item.touristColor} size={28} />
          <b className="font-semibold">{item.touristName}</b> <span className="text-gray">soruyor</span>
        </span>
        <p className="text-body-l leading-6.25 font-semibold lg:text-title lg:leading-7.5 lg:font-bold lg:tracking-title">{item.question.text}</p>
        <QuestionTags q={item.question} />
      </section>

      <section className="flex flex-col gap-2">
        <div>
          <h2 className="text-ui font-bold">Hazır şablonlar</h2>
          <p className="text-small text-gray">Dokun, metin alanına eklensin. Boşlukları doldur.</p>
        </div>
        <div className="flex flex-col gap-2 lg:flex-row lg:flex-wrap">
          {ANSWER_TEMPLATES.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={templateId === t.id}
              onClick={() => applyTemplate(t.id, t.text)}
              className={cn(
                "min-h-11 rounded-control border px-3 py-2.5 text-left text-small",
                templateId === t.id ? "border-ink bg-ink font-semibold text-paper" : "border-line-strong hover:border-ink",
              )}
            >
              {t.text}
            </button>
          ))}
        </div>
      </section>

      <div className="flex flex-col gap-2">
        <FieldLabel htmlFor="answer-text">Cevabın</FieldLabel>
        <Textarea id="answer-text" rows={4} value={text} onChange={(e) => setText(e.target.value)} className="border-ink" placeholder="Bir şablona dokun ya da kendin yaz." />
      </div>

      <ErrorNote error={submit.error ?? decline.error} />
      <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
        <label className="flex min-h-11 items-center gap-3 text-body">
          <input type="checkbox" checked={archive} onChange={(e) => setArchive(e.target.checked)} className="h-6 w-6 accent-[var(--ink)]" />
          Arşive eklensin <span className="text-small text-gray">· başkaları da görsün</span>
        </label>
        <div className="flex flex-col items-center gap-2 lg:flex-row-reverse lg:gap-6">
          <Button className="w-full lg:w-auto lg:px-8" disabled={text.trim().length < 5 || text.includes("…") || submit.isPending} onClick={() => submit.mutate()}>
            Gönder
          </Button>
          {text.includes("…") && <span className="text-meta text-gray">Şablondaki “…” boşluklarını doldur.</span>}
          {assignmentId && (
            <button
              type="button"
              onClick={() => decline.mutate()}
              disabled={decline.isPending}
              className="min-h-11 text-ui font-semibold text-gray hover:text-ink"
            >
              Bilmiyorum, sıradakine geçsin
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
