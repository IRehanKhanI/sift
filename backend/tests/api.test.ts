import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Server } from "node:http";
import type { AppConfig } from "../src/config";
import type { AppRepositories } from "../src/repositories/interfaces";
import { createSqliteRepositories } from "../src/repositories/sqlite/connection";
import { createApp } from "../src/server";
import type { WhatsAppManager, WhatsAppStatusSnapshot } from "../src/services/baileysService";
import {
  GeminiSlipParser,
  type SlipParseRequest,
  type SlipParser
} from "../src/services/geminiSlipParser";
import type { SlipParseResult } from "../src/types/models";

class MockSlipParser implements SlipParser {
  public calls: SlipParseRequest[] = [];
  public handler: (request: SlipParseRequest) => SlipParseResult = () => ({ slips: [] });

  async parse(request: SlipParseRequest): Promise<SlipParseResult> {
    this.calls.push(request);
    return this.handler(request);
  }
}

class MockWhatsAppManager implements WhatsAppManager {
  public loggedOut = false;
  public lastPairedPhone: string | null = null;
  public shouldRateLimit = false;
  public status: WhatsAppStatusSnapshot = {
    status: "qr_ready",
    pairingCode: null,
    qrCode: "sample-qr-string",
    qr_data_url: "data:image/png;base64,iVBORw0KGgo=",
    linkedPhone: null,
    last_error: null
  };

  getStatus(): WhatsAppStatusSnapshot {
    return this.status;
  }

  async requestPairingCode(phoneNumber: string): Promise<string> {
    if (this.shouldRateLimit) {
      throw new Error("rate-overlimit: Too many pairing code requests.");
    }
    this.lastPairedPhone = phoneNumber;
    this.status = {
      ...this.status,
      status: "awaiting_pairing_code",
      pairingCode: "ABCD1234"
    };
    return "ABCD1234";
  }

  async resyncContacts(): Promise<number> {
    return 0;
  }

  async start(): Promise<void> {}

  async logout(): Promise<void> {
    this.loggedOut = true;
    this.status = {
      status: "disconnected",
      pairingCode: null,
      qrCode: null,
      qr_data_url: null,
      linkedPhone: null,
      last_error: null
    };
  }

  stop(): void {}
}

describe("Sift Gemini slip parsing backend", () => {
  let tmpDir: string;
  let repos: AppRepositories;
  let parser: MockSlipParser;
  let waManager: MockWhatsAppManager;
  let server: Server;
  let baseUrl: string;

  beforeEach(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "sift-gemini-test-"));
    const config: AppConfig = {
      port: 0,
      host: "127.0.0.1",
      geminiApiKey: "test-gemini-key",
      geminiModel: "gemini-3.8-flash",
      dbPath: path.join(tmpDir, "app.db"),
      uploadsDir: path.join(tmpDir, "uploads"),
      baileysAuthDir: path.join(tmpDir, "baileys_auth"),
      correlationWindowMs: 45000
    };

    repos = createSqliteRepositories(config.dbPath);
    parser = new MockSlipParser();
    waManager = new MockWhatsAppManager();
    const { app } = createApp(config, repos, parser, waManager);

    await new Promise<void>((resolve) => {
      server = app.listen(0, "127.0.0.1", () => {
        const address = server.address();
        if (address && typeof address === "object") {
          baseUrl = `http://127.0.0.1:${address.port}`;
        }
        resolve();
      });
    });
  });

  afterEach(async () => {
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
    });
    repos.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("seeds the 5 exact slip categories and exposes health + whatsapp endpoints", async () => {
    const catRes = await fetch(`${baseUrl}/api/categories`);
    expect(catRes.status).toBe(200);
    const catJson = (await catRes.json()) as { categories: Array<{ name: string }> };
    expect(catJson.categories.map((c) => c.name)).toEqual([
      "Double Digit",
      "Single Digit",
      "Triple Digit",
      "Triple into Single",
      "Unclear / Needs Review"
    ]);

    const healthRes = await fetch(`${baseUrl}/health`);
    expect(healthRes.status).toBe(200);
    const health = (await healthRes.json()) as {
      status: string;
      active_categories: number;
      model: string;
      whatsapp_state: string;
    };
    expect(health.status).toBe("ok");
    expect(health.active_categories).toBe(5);
    expect(health.model).toBe("gemini-3.8-flash");
    expect(health.whatsapp_state).toBe("qr_ready");

    const logoutRes = await fetch(`${baseUrl}/api/whatsapp/logout`, { method: "POST" });
    expect(logoutRes.status).toBe(200);
    expect(waManager.loggedOut).toBe(true);
  });

  it("supports pairing code linking and selective WhatsApp contact import without auto-allowing", async () => {
    const pairRes = await fetch(`${baseUrl}/api/whatsapp/pair`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phoneNumber: "+91 98765-43210" })
    });
    expect(pairRes.status).toBe(200);
    const pairJson = (await pairRes.json()) as { pairingCode: string };
    expect(pairJson.pairingCode).toBe("ABCD1234");
    expect(waManager.lastPairedPhone).toBe("919876543210");

    const statusRes = await fetch(`${baseUrl}/api/whatsapp/status`);
    const statusJson = (await statusRes.json()) as WhatsAppStatusSnapshot;
    expect(statusJson.status).toBe("awaiting_pairing_code");
    expect(statusJson.pairingCode).toBe("ABCD1234");

    waManager.shouldRateLimit = true;
    const limitedRes = await fetch(`${baseUrl}/api/whatsapp/pair`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phoneNumber: "+91 98765-43210" })
    });
    expect(limitedRes.status).toBe(429);

    repos.whatsappContacts.upsertMany([
      {
        jid: "919811111111@s.whatsapp.net",
        phone_number: "919811111111",
        name: "Booth Alpha",
        notify_name: "Alpha"
      },
      {
        jid: "919822222222@s.whatsapp.net",
        phone_number: "919822222222",
        name: null,
        notify_name: "Personal Friend"
      },
      {
        jid: "120363000000@g.us",
        phone_number: "120363000000",
        name: "Family Group",
        notify_name: null
      }
    ]);

    const allowedBefore = await fetch(`${baseUrl}/api/contacts`);
    expect(((await allowedBefore.json()) as { contacts: unknown[] }).contacts.length).toBe(0);

    const waContactsRes = await fetch(`${baseUrl}/api/whatsapp/contacts`);
    const waContactsJson = (await waContactsRes.json()) as {
      contacts: Array<{ phone_number: string; name: string | null; is_allowed: boolean }>;
    };
    expect(waContactsJson.contacts.length).toBe(2);
    expect(waContactsJson.contacts.every((c) => !c.is_allowed)).toBe(true);

    const searchRes = await fetch(`${baseUrl}/api/whatsapp/contacts?search=alpha`);
    const searchJson = (await searchRes.json()) as {
      contacts: Array<{ phone_number: string }>;
    };
    expect(searchJson.contacts.length).toBe(1);
    expect(searchJson.contacts[0].phone_number).toBe("919811111111");

    const selectRes = await fetch(`${baseUrl}/api/whatsapp/contacts/select`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phoneNumbers: ["+91 98111 11111"] })
    });
    expect(selectRes.status).toBe(201);
    expect(((await selectRes.json()) as { count: number }).count).toBe(1);

    const afterRes = await fetch(`${baseUrl}/api/whatsapp/contacts`);
    const afterJson = (await afterRes.json()) as {
      contacts: Array<{ phone_number: string; is_allowed: boolean }>;
    };
    expect(afterJson.contacts.find((c) => c.phone_number === "919811111111")?.is_allowed).toBe(true);
    expect(afterJson.contacts.find((c) => c.phone_number === "919822222222")?.is_allowed).toBe(false);

    const singleSelectRes = await fetch(`${baseUrl}/api/whatsapp/contacts/select`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phoneNumber: "+91 98333 33333", displayName: "Desk 3" })
    });
    expect(singleSelectRes.status).toBe(201);
  });

  it("extracts multi-slip entries, caches SHA-256 duplicates, flags subtotal mismatch, and aggregates SQL totals", async () => {
    await fetch(`${baseUrl}/api/contacts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        display_name: "Booth A",
        phone_number: "+91 98765-43210"
      })
    });

    parser.handler = () => ({
      slips: [
        {
          slip_ref: "4851",
          slip_date: "20",
          slip_printed_or_circled_total: 350,
          entries: [
            { raw_text: "5x", category: "Single Digit", cost: 100, needs_review: false },
            { raw_text: "57", category: "Double Digit", cost: 100, needs_review: false },
            { raw_text: "449x", category: "Triple Digit", cost: 150, needs_review: false }
          ]
        },
        {
          slip_ref: "4852",
          slip_date: "20",
          slip_printed_or_circled_total: 999,
          entries: [
            { raw_text: "478x6", category: "Triple into Single", cost: 200, needs_review: false },
            { raw_text: "X X - 100", category: "Unclear / Needs Review", cost: 100, needs_review: true }
          ]
        }
      ]
    });

    const imageBytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 5, 6, 7, 8]);
    const sendImage = async (messageId: string, phone: string) => {
      const form = new FormData();
      form.append("sender_phone", phone);
      form.append("whatsapp_message_id", messageId);
      form.append("item_type", "image");
      form.append("received_at", "2026-12-25T10:00:00.000Z");
      form.append("image", new Blob([imageBytes], { type: "image/png" }), "slips.png");
      return fetch(`${baseUrl}/api/ingest`, { method: "POST", body: form });
    };

    const blocked = await sendImage("msg-0", "15550009999");
    expect(blocked.status).toBe(403);

    const first = await sendImage("msg-1", "919876543210");
    expect(first.status).toBe(201);

    const replay = await sendImage("msg-1", "919876543210");
    expect(replay.status).toBe(201);
    expect(((await replay.json()) as { deduplicated?: boolean }).deduplicated).toBe(true);

    const dupSend = await sendImage("msg-2", "919876543210");
    expect(dupSend.status).toBe(201);
    expect(((await dupSend.json()) as { cache_hit: boolean }).cache_hit).toBe(true);
    expect(parser.calls.length).toBe(1);

    const countsRes = await fetch(`${baseUrl}/api/reports/counts?slip_date=2026-12-20`);
    const countsJson = (await countsRes.json()) as {
      counts: Array<{
        category_id: number;
        category_name: string;
        entry_count: number;
        total_cost: number;
        needs_review_count: number;
      }>;
      grand_total: {
        entry_count: number;
        total_cost: number;
        needs_review_count: number;
      };
      available_slip_dates: string[];
    };

    expect(countsJson.available_slip_dates).toEqual(["2026-12-20"]);
    expect(countsJson.grand_total.entry_count).toBe(10);
    expect(countsJson.grand_total.total_cost).toBe(1300);
    expect(countsJson.grand_total.needs_review_count).toBe(4);

    const tripleIntoSingle = countsJson.counts.find(
      (c) => c.category_name === "Triple into Single"
    );
    expect(tripleIntoSingle?.entry_count).toBe(2);
    expect(tripleIntoSingle?.total_cost).toBe(400);
    expect(tripleIntoSingle?.needs_review_count).toBe(2);

    const inAllRes = await fetch(`${baseUrl}/api/reports/in-all-categories`);
    const inAllJson = (await inAllRes.json()) as { count: number; items: Array<{ slip_ref: string }> };
    expect(inAllJson.count).toBe(2);
    expect(inAllJson.items[0].slip_ref).toBe("4851, 4852");

    const singleCat = countsJson.counts.find((c) => c.category_name === "Single Digit")!;
    const detailRes = await fetch(`${baseUrl}/api/categories/${singleCat.category_id}/items`);
    const detailJson = (await detailRes.json()) as {
      count: number;
      total_cost: number;
      items: Array<{ raw_text: string; slip_ref: string; slip_date: string; cost: number }>;
    };
    expect(detailJson.count).toBe(2);
    expect(detailJson.total_cost).toBe(200);
    expect(detailJson.items[0].raw_text).toBe("5x");
    expect(detailJson.items[0].slip_ref).toBe("4851");
    expect(detailJson.items[0].slip_date).toBe("2026-12-20");

    const reviewRes = await fetch(`${baseUrl}/api/reports/counts?needs_review=true`);
    const reviewJson = (await reviewRes.json()) as {
      grand_total: { entry_count: number; total_cost: number };
    };
    expect(reviewJson.grand_total.entry_count).toBe(4);
    expect(reviewJson.grand_total.total_cost).toBe(600);

    const searchRes = await fetch(`${baseUrl}/api/reports/search?q=4852`);
    const searchJson = (await searchRes.json()) as { count: number };
    expect(searchJson.count).toBe(2);

    const unclearCat = countsJson.counts.find((c) => c.category_name === "Unclear / Needs Review")!;
    const doubleCat = countsJson.counts.find((c) => c.category_name === "Double Digit")!;
    const unclearItemsRes = await fetch(`${baseUrl}/api/categories/${unclearCat.category_id}/items`);
    const unclearItemsJson = (await unclearItemsRes.json()) as {
      items: Array<{ id: number; item_id: number }>;
    };
    expect(unclearItemsJson.items.length).toBe(2);

    const targetEntry = unclearItemsJson.items[0];
    const patchRes = await fetch(`${baseUrl}/api/entries/${targetEntry.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        raw_text: "99 - 120",
        category_id: doubleCat.category_id,
        cost: 120,
        needs_review: false
      })
    });
    expect(patchRes.status).toBe(200);
    const patchJson = (await patchRes.json()) as {
      entry: { raw_text: string; category_id: number; cost: number; needs_review: boolean };
    };
    expect(patchJson.entry.raw_text).toBe("99 - 120");
    expect(patchJson.entry.category_id).toBe(doubleCat.category_id);
    expect(patchJson.entry.cost).toBe(120);
    expect(patchJson.entry.needs_review).toBe(false);

    const resolveItemRes = await fetch(`${baseUrl}/api/entries/resolve-item/${targetEntry.item_id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({})
    });
    expect(resolveItemRes.status).toBe(200);
    expect(((await resolveItemRes.json()) as { resolved_count: number }).resolved_count).toBe(1);

    const afterCountsRes = await fetch(`${baseUrl}/api/reports/counts?slip_date=2026-12-20`);
    const afterCountsJson = (await afterCountsRes.json()) as {
      grand_total: { entry_count: number; total_cost: number; needs_review_count: number };
    };
    expect(afterCountsJson.grand_total.entry_count).toBe(10);
    expect(afterCountsJson.grand_total.total_cost).toBe(1320);
    expect(afterCountsJson.grand_total.needs_review_count).toBe(2);

    const afterInAllRes = await fetch(`${baseUrl}/api/reports/in-all-categories`);
    const afterInAllJson = (await afterInAllRes.json()) as { count: number };
    expect(afterInAllJson.count).toBe(1);
  });

  it("retries 429 rate-limit responses and persists Gemini settings", async () => {
    const config: AppConfig = {
      port: 0,
      host: "127.0.0.1",
      geminiApiKey: "env-test-key",
      geminiModel: "gemini-3.8-flash",
      dbPath: path.join(tmpDir, "retry.db"),
      uploadsDir: path.join(tmpDir, "uploads"),
      baileysAuthDir: path.join(tmpDir, "auth"),
      correlationWindowMs: 45000
    };
    const geminiParser = new GeminiSlipParser(config);
    expect(geminiParser.getSettings().model).toBe("gemini-3.8-flash");
    const updated = geminiParser.updateSettings({ model: "gemini-3.5-flash-lite" });
    expect(updated.model).toBe("gemini-3.5-flash-lite");

    const originalFetch = globalThis.fetch;
    let attempts = 0;
    globalThis.fetch = (async () => {
      attempts += 1;
      if (attempts === 1) {
        return new Response("rate limited", {
          status: 429,
          headers: { "retry-after": "0.05" }
        });
      }
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      slips: [
                        {
                          slip_ref: "4855",
                          slip_date: "20",
                          slip_printed_or_circled_total: 100,
                          entries: [
                            { raw_text: "57", category: "Double Digit", cost: 100, needs_review: false }
                          ]
                        }
                      ]
                    })
                  }
                ]
              }
            }
          ]
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as unknown as typeof fetch;

    try {
      const result = await geminiParser.parse({
        textContent: "57 - 100",
        correlatedTexts: [],
        imagePath: null,
        activeCategories: repos.categories.listActive()
      });
      expect(attempts).toBe(2);
      expect(result.slips[0].slip_ref).toBe("4855");
      expect(result.slips[0].entries[0].cost).toBe(100);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
