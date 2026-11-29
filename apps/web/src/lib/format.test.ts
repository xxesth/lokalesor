import { describe, expect, it } from "vitest";
import { dayHeading, notificationTime } from "./format";

// Yerel saatle kurulur; testler saat diliminden bağımsız kalsın.
const now = new Date(2026, 10, 29, 10, 0).getTime();
const at = (d: number, h: number, m = 0) => new Date(2026, 10, d, h, m).getTime();

describe("bildirim zamanı", () => {
  it("gün başlığı: Bugün, Dün, tarih", () => {
    expect(dayHeading(at(29, 0, 5), now)).toBe("Bugün");
    expect(dayHeading(at(28, 23, 10), now)).toBe("Dün");
    expect(dayHeading(at(27, 18, 40), now)).toBe("27 Kasım");
  });
  it("satır zamanı: bugün göreli, dün saatli", () => {
    expect(notificationTime(now - 20 * 60_000, now)).toBe("20 dk önce");
    expect(notificationTime(at(28, 23, 10), now)).toBe("Dün 23:10");
    expect(notificationTime(at(27, 18, 40), now)).toBe("27 Kas 18:40");
  });
});
