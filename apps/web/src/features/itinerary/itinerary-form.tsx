"use client";
import { itineraryInput, type ItineraryInput } from "@lokale/contracts";
import { useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { ErrorNote, FieldLabel, Input, Textarea } from "@/components/ui/misc";

const MAX_LENGTH = itineraryInput.shape.text.maxLength ?? 3000;

export function ItineraryForm({ initial, onSave, pending, editing }: {
  initial?: ItineraryInput;
  onSave: (input: ItineraryInput) => void;
  pending: boolean;
  editing: boolean;
}) {
  const id = useId();
  const area = useRef<HTMLTextAreaElement>(null);
  const [title, setTitle] = useState(initial?.title ?? "");
  const [text, setText] = useState(initial?.text ?? "");
  const [error, setError] = useState<Error | null>(null);
  const prefix = text.trimEnd();
  const nextStop = Math.max(0, ...Array.from(text.matchAll(/^(\d{1,4})\. /gmu), ([, n]) => Number(n))) + 1;
  const stopStart = `${prefix ? `${prefix}\n\n` : ""}${nextStop}. Mekân: `;
  const template = `${stopStart}\nGeçirilecek süre: \nDetaylar: `;

  function addStop() {
    setText(template);
    area.current?.focus();
    requestAnimationFrame(() => area.current?.setSelectionRange(stopStart.length, stopStart.length));
  }

  function save() {
    const result = itineraryInput.safeParse({ title, text });
    if (!result.success) {
      setError(new Error(result.error.issues[0]?.message ?? "Rota bilgilerini kontrol et."));
      return;
    }
    if (/^(?:\d{1,4}\. Mekân:|Geçirilecek süre:)[^\S\r\n]*\r?$/mu.test(text)) {
      setError(new Error("Şablondaki mekân adını ve süreyi doldur."));
      area.current?.focus();
      return;
    }
    setError(null);
    onSave(result.data);
  }

  return (
    <form className="flex flex-col gap-4" onSubmit={(event) => { event.preventDefault(); save(); }}>
      <div className="flex flex-col gap-2">
        <FieldLabel htmlFor={`${id}-title`}>Rota başlığı</FieldLabel>
        <Input id={`${id}-title`} required maxLength={itineraryInput.shape.title.maxLength ?? undefined}
          placeholder="Kadıköy’de bir öğleden sonra" value={title} onChange={(event) => setTitle(event.target.value)} disabled={pending} />
      </div>
      <div className="flex flex-col gap-2">
        <FieldLabel htmlFor={`${id}-text`}>Rotan</FieldLabel>
        <Button variant="secondary" size="md" className="self-start" disabled={pending || template.length > MAX_LENGTH}
          onClick={addStop}>
          Durak şablonu ekle
        </Button>
        <Textarea id={`${id}-text`} ref={area} rows={8} required maxLength={MAX_LENGTH}
          placeholder="Nereden başlanır, hangi duraklara uğranır?" value={text} onChange={(event) => setText(event.target.value)}
          className="resize-y" disabled={pending} />
      </div>
      <ErrorNote error={error} />
      <Button type="submit" className="self-end" disabled={pending}>
        {editing ? "Değişiklikleri kaydet" : "Rotayı yayımla"}
      </Button>
    </form>
  );
}
