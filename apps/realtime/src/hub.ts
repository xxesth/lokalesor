// Bellek içi kanal → bağlantı haritası. Her realtime kopyası kendi bağlantılarını tutar;
// Redis'teki her olay bütün kopyalara gelir, her kopya sadece kendi abonelerine yazar.
import type { Channel, ChannelEvent } from "@lokale/contracts";

export interface Connection {
  readonly userId: string;
  readonly channels: readonly Channel[];
  /** false dönerse istemci yavaş: tampon dolu */
  write(chunk: string): boolean;
  /** yazılmayı bekleyen bayt */
  pending(): number;
  close(): void;
}

/** Yavaş istemcinin tamponu bunu aşarsa bağlantı kapatılır; istemci yeniden bağlanıp veriyi tazeler. */
const MAX_PENDING_BYTES = 64 * 1024;

export const formatEvent = (e: ChannelEvent) => `event: changed\ndata: ${JSON.stringify(e)}\n\n`;

export class Hub {
  private readonly byChannel = new Map<Channel, Set<Connection>>();
  private readonly all = new Set<Connection>();

  get size(): number {
    return this.all.size;
  }

  add(conn: Connection): void {
    this.all.add(conn);
    for (const ch of conn.channels) {
      let set = this.byChannel.get(ch);
      if (!set) this.byChannel.set(ch, (set = new Set()));
      set.add(conn);
    }
  }

  remove(conn: Connection): void {
    if (!this.all.delete(conn)) return;
    for (const ch of conn.channels) {
      const set = this.byChannel.get(ch);
      set?.delete(conn);
      if (set && !set.size) this.byChannel.delete(ch);
    }
  }

  /** Olayı o kanalı dinleyen bağlantılara yazar; yazılan bağlantı sayısını döner. */
  dispatch(e: ChannelEvent): number {
    const set = this.byChannel.get(e.channel);
    if (!set) return 0;
    const chunk = formatEvent(e);
    let sent = 0;
    for (const conn of [...set]) {
      if (this.send(conn, chunk)) sent++;
    }
    return sent;
  }

  /** Redis bağlantısı koptuysa arada kaçan olaylar bilinemez: herkese "değişti" de, istemciler tazelesin. */
  resyncAll(at: number): void {
    for (const ch of [...this.byChannel.keys()]) this.dispatch({ channel: ch, type: "changed", at });
  }

  /** Yorum satırı: ara katmanların boşta bağlantıyı kesmesini önler. */
  heartbeat(): void {
    for (const conn of [...this.all]) this.send(conn, ": ping\n\n");
  }

  closeAll(): void {
    for (const conn of [...this.all]) {
      this.remove(conn);
      conn.close();
    }
  }

  private send(conn: Connection, chunk: string): boolean {
    if (conn.pending() > MAX_PENDING_BYTES) {
      this.remove(conn);
      conn.close();
      return false;
    }
    conn.write(chunk);
    return true;
  }
}
