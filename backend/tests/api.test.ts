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
import type {
  ClassificationRequest,
  ClassificationResult,
  Classifier
} from "../src/services/openaiClassifier";

class MockClassifier implements Classifier {
  public calls: ClassificationRequest[] = [];
  public handler: (request: ClassificationRequest) => ClassificationResult = () => ({
    existingCategories: ["Receipts & Invoices"],
    newCategories: []
  });

  async classify(request: ClassificationRequest): Promise<ClassificationResult> {
    this.calls.push(request);
    return this.handler(request);
  }
}

class MockWhatsAppManager implements WhatsAppManager {
  public loggedOut = false;
  public status: WhatsAppStatusSnapshot = {
    state: "qr_ready",
    phone_number: null,
    qr: "sample-qr-string",
    qr_data_url: "data:image/png;base64,iVBORw0KGgo=",
    last_error: null
  };

  getStatus(): WhatsAppStatusSnapshot {
    return this.status;
  }

  async start(): Promise<void> {}

  async logout(): Promise<void> {
    this.loggedOut = true;
    this.status = {
      state: "disconnected",
      phone_number: null,
      qr: null,
      qr_data_url: null,
      last_error: null
    };
  }

  stop(): void {}
}

describe("Sift Baileys backend API", () => {
  let tmpDir: string;
  let repos: AppRepositories;
  let classifier: MockClassifier;
  let waManager: MockWhatsAppManager;
  let server: Server;
  let baseUrl: string;

  beforeEach(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "sift-baileys-test-"));
    const config: AppConfig = {
      port: 0,
      host: "127.0.0.1",
      openaiApiKey: "test-key",
      openaiModel: "gpt-6-luna",
      openaiBaseUrl: "https://api.openai.com/v1",
      dbPath: path.join(tmpDir, "app.db"),
      uploadsDir: path.join(tmpDir, "uploads"),
      baileysAuthDir: path.join(tmpDir, "baileys_auth"),
      correlationWindowMs: 45000
    };

    repos = createSqliteRepositories(config.dbPath);
    classifier = new MockClassifier();
    waManager = new MockWhatsAppManager();
    const { app } = createApp(config, repos, classifier, waManager);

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

  it("seeds 4 categories and exposes health + whatsapp status + logout", async () => {
    const healthRes = await fetch(`${baseUrl}/health`);
    expect(healthRes.status).toBe(200);
    const health = (await healthRes.json()) as {
      status: string;
      active_categories: number;
      whatsapp_state: string;
    };
    expect(health.status).toBe("ok");
    expect(health.active_categories).toBe(4);
    expect(health.whatsapp_state).toBe("qr_ready");

    const statusRes = await fetch(`${baseUrl}/api/whatsapp/status`);
    expect(statusRes.status).toBe(200);
    const status = (await statusRes.json()) as WhatsAppStatusSnapshot;
    expect(status.state).toBe("qr_ready");
    expect(status.qr).toBe("sample-qr-string");

    const logoutRes = await fetch(`${baseUrl}/api/whatsapp/logout`, { method: "POST" });
    expect(logoutRes.status).toBe(200);
    expect(waManager.loggedOut).toBe(true);
  });

  it("enforces whitelist, deduplicates message IDs, and caches duplicate images", async () => {
    await fetch(`${baseUrl}/api/contacts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        display_name: "Supplier Desk",
        phone_number: "+91 98765-43210"
      })
    });

    classifier.handler = () => ({
      existingCategories: ["Receipts & Invoices", "Orders & Shipments"],
      newCategories: []
    });

    const imageBytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3, 4]);
    const sendImage = async (messageId: string, phone: string) => {
      const form = new FormData();
      form.append("sender_phone", phone);
      form.append("whatsapp_message_id", messageId);
      form.append("item_type", "image");
      form.append("received_at", "2026-12-25T10:00:00.000Z");
      form.append("image", new Blob([imageBytes], { type: "image/png" }), "receipt.png");
      return fetch(`${baseUrl}/api/ingest`, { method: "POST", body: form });
    };

    const blocked = await sendImage("msg-0", "15550009999");
    expect(blocked.status).toBe(403);

    const first = await sendImage("msg-1", "919876543210");
    expect(first.status).toBe(201);

    const replay = await sendImage("msg-1", "919876543210");
    expect(replay.status).toBe(201);
    const replayJson = (await replay.json()) as { deduplicated?: boolean };
    expect(replayJson.deduplicated).toBe(true);

    const duplicateSend = await sendImage("msg-2", "919876543210");
    expect(duplicateSend.status).toBe(201);
    const dupJson = (await duplicateSend.json()) as { cache_hit: boolean };
    expect(dupJson.cache_hit).toBe(true);
    expect(classifier.calls.length).toBe(1);

    const countsRes = await fetch(`${baseUrl}/api/reports/counts`);
    const countsJson = (await countsRes.json()) as {
      counts: Array<{ category_name: string; count: number }>;
    };
    expect(countsJson.counts.find((c) => c.category_name === "Receipts & Invoices")?.count).toBe(2);
    expect(countsJson.counts.find((c) => c.category_name === "Orders & Shipments")?.count).toBe(2);
  });

  it("correlates sequential text + image and detects items in all categories", async () => {
    await fetch(`${baseUrl}/api/contacts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        display_name: "Ops Lead",
        phone_number: "+91 90000 11111"
      })
    });

    classifier.handler = (req) => ({
      existingCategories: req.imagePath
        ? ["Receipts & Invoices", "Orders & Shipments", "Documents & IDs", "Urgent Action"]
        : ["Urgent Action"],
      newCategories: []
    });

    const textForm = new FormData();
    textForm.append("sender_phone", "919000011111");
    textForm.append("whatsapp_message_id", "msg-seq-1");
    textForm.append("item_type", "text");
    textForm.append("text_content", "Urgent signed form next");
    textForm.append("received_at", "2026-12-25T10:00:00.000Z");
    await fetch(`${baseUrl}/api/ingest`, { method: "POST", body: textForm });

    const imgForm = new FormData();
    imgForm.append("sender_phone", "919000011111");
    imgForm.append("whatsapp_message_id", "msg-seq-2");
    imgForm.append("item_type", "image");
    imgForm.append("received_at", "2026-12-25T10:00:20.000Z");
    imgForm.append("image", new Blob([new Uint8Array([1, 2, 3, 4])], { type: "image/jpeg" }), "doc.jpg");
    await fetch(`${baseUrl}/api/ingest`, { method: "POST", body: imgForm });

    expect(classifier.calls[1].correlatedTexts).toEqual(["Urgent signed form next"]);

    const allRes = await fetch(`${baseUrl}/api/reports/in-all-categories`);
    const allJson = (await allRes.json()) as { count: number };
    expect(allJson.count).toBe(1);
  });
});
