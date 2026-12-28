import crypto from "node:crypto";

export interface RecentContactMessage {
  text: string | null;
  receivedAtMs: number;
  groupId: string;
}

export interface CorrelationContext {
  groupId: string;
  recentTexts: string[];
}

export class CorrelationBuffer {
  private readonly store = new Map<number, RecentContactMessage[]>();

  constructor(private readonly windowMs: number) {}

  getOrCreateContext(contactId: number, receivedAtIso: string): CorrelationContext {
    const receivedAtMs = Date.parse(receivedAtIso);
    const timestamp = Number.isFinite(receivedAtMs) ? receivedAtMs : Date.now();
    this.prune(contactId, timestamp);

    const entries = this.store.get(contactId) ?? [];
    const latestGroupId = entries.length > 0 ? entries[entries.length - 1].groupId : crypto.randomUUID();
    const recentTexts = entries
      .map((entry) => entry.text)
      .filter((text): text is string => Boolean(text && text.trim()));

    return {
      groupId: latestGroupId,
      recentTexts
    };
  }

  recordMessage(contactId: number, groupId: string, text: string | null, receivedAtIso: string): void {
    if (this.windowMs <= 0) {
      return;
    }

    const receivedAtMs = Date.parse(receivedAtIso);
    const timestamp = Number.isFinite(receivedAtMs) ? receivedAtMs : Date.now();
    this.prune(contactId, timestamp);

    const entries = this.store.get(contactId) ?? [];
    entries.push({
      text: text?.trim() ? text.trim() : null,
      receivedAtMs: timestamp,
      groupId
    });
    this.store.set(contactId, entries.slice(-6));
  }

  private prune(contactId: number, referenceMs: number): void {
    const entries = this.store.get(contactId);
    if (!entries) {
      return;
    }

    const cutoff = referenceMs - this.windowMs;
    const filtered = entries.filter(
      (entry) => entry.receivedAtMs >= cutoff && entry.receivedAtMs <= referenceMs + 5000
    );
    if (filtered.length === 0) {
      this.store.delete(contactId);
    } else {
      this.store.set(contactId, filtered);
    }
  }
}
