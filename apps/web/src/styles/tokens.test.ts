// Kural 8: renk, yazı, boşluk ve köşe sadece token'larla verilir.
// Tailwind'in varsayılan yazı boyutları globals.css'te kapalı (`--text-*: initial`); `text-sm` yazılırsa
// sessizce hiçbir stil uygulanmaz. Bu test o hatayı ve piksel/hex sabitlerini yakalar.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(__dirname, "..");

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(join(dir, e.name)) : /\.tsx?$/.test(e.name) && !e.name.endsWith(".test.ts") ? [join(dir, e.name)] : [],
  );
}

const RULES: [string, RegExp][] = [
  ["sabit yazı boyutu (text-[Npx]) yerine token: text-ui, text-meta…", /(?<![\w-])text-\[\d+(\.\d+)?(px|rem)\]/],
  ["Tailwind varsayılan yazı boyutu kapalı, token kullan", /(?<![\w-])(?:\w+:)?text-(xs|sm|base|lg|xl|[2-9]xl)(?![\w-])/],
  ["sabit satır yüksekliği (leading-[Npx]); token'ın satır yüksekliği yeterli", /(?<![\w-])leading-\[[^\]]+\]/],
  ["sabit harf aralığı (tracking-[…]) yerine tracking-display, -heading, -title, -snug, -hero", /(?<![\w-])tracking-\[[^\]]+\]/],
  ["hex renk yerine renk token'ı", /(["'\s(])#[0-9a-fA-F]{3,8}\b/],
];

describe("tasarım token'ları (kural 8)", () => {
  it("bileşenlerde sabit yazı/renk değeri yok", () => {
    const hits: string[] = [];
    for (const f of files(SRC)) {
      readFileSync(f, "utf8")
        .split("\n")
        .forEach((line, i) => {
          if (line.includes("tokens.test.ts istisnası")) return;
          for (const [why, re] of RULES) if (re.test(line)) hits.push(`${f.slice(SRC.length + 1)}:${i + 1} ${why}`);
        });
    }
    expect(hits).toEqual([]);
  });
});
