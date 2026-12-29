import { Router } from "express";
import type { AppRepositories } from "../repositories/interfaces";

function parseOptionalInt(value: unknown): number | undefined {
  if (typeof value !== "string" || !value.trim()) {
    return undefined;
  }
  const num = Number.parseInt(value, 10);
  return Number.isFinite(num) && num > 0 ? num : undefined;
}

function parseOptionalString(value: unknown): string | undefined {
  if (typeof value !== "string" || !value.trim()) {
    return undefined;
  }
  return value.trim();
}

function parseOptionalBoolean(value: unknown): boolean | undefined {
  if (value === "true" || value === "1") return true;
  if (value === "false" || value === "0") return false;
  return undefined;
}

export function createReportsRouter(repos: AppRepositories): Router {
  const router = Router();

  router.get("/counts", (req, res) => {
    const startDate = parseOptionalString(req.query.start_date);
    const endDate = parseOptionalString(req.query.end_date);
    const contactId = parseOptionalInt(req.query.contact_id);
    const slipDate = parseOptionalString(req.query.slip_date);
    const needsReview = parseOptionalBoolean(req.query.needs_review);

    const result = repos.reports.getCategoryCounts({
      start_date: startDate,
      end_date: endDate,
      contact_id: contactId,
      slip_date: slipDate,
      needs_review: needsReview
    });

    res.json({
      active_category_count: repos.reports.getActiveCategoryCount(),
      counts: result.counts,
      grand_total: result.grand_total,
      available_slip_dates: repos.reports.listSlipDates(),
      filters: {
        start_date: startDate ?? null,
        end_date: endDate ?? null,
        contact_id: contactId ?? null,
        slip_date: slipDate ?? null,
        needs_review: needsReview ?? null
      }
    });
  });

  router.get("/in-all-categories", (req, res) => {
    const startDate = parseOptionalString(req.query.start_date);
    const endDate = parseOptionalString(req.query.end_date);
    const contactId = parseOptionalInt(req.query.contact_id);
    const slipDate = parseOptionalString(req.query.slip_date);
    const needsReview = parseOptionalBoolean(req.query.needs_review);

    const items = repos.reports.getItemsInAllCategories({
      start_date: startDate,
      end_date: endDate,
      contact_id: contactId,
      slip_date: slipDate,
      needs_review: needsReview
    });

    res.json({
      active_category_count: repos.reports.getActiveCategoryCount(),
      count: items.length,
      items
    });
  });

  router.get("/items", (req, res) => {
    const startDate = parseOptionalString(req.query.start_date);
    const endDate = parseOptionalString(req.query.end_date);
    const contactId = parseOptionalInt(req.query.contact_id);
    const slipDate = parseOptionalString(req.query.slip_date);
    const needsReview = parseOptionalBoolean(req.query.needs_review);

    const items = repos.reports.listAllItems({
      start_date: startDate,
      end_date: endDate,
      contact_id: contactId,
      slip_date: slipDate,
      needs_review: needsReview
    });

    res.json({
      count: items.length,
      items
    });
  });

  router.get("/search", (req, res) => {
    const q = parseOptionalString(req.query.q) ?? "";
    const startDate = parseOptionalString(req.query.start_date);
    const endDate = parseOptionalString(req.query.end_date);
    const contactId = parseOptionalInt(req.query.contact_id);
    const slipDate = parseOptionalString(req.query.slip_date);
    const needsReview = parseOptionalBoolean(req.query.needs_review);

    const items = repos.reports.searchItems(q, {
      start_date: startDate,
      end_date: endDate,
      contact_id: contactId,
      slip_date: slipDate,
      needs_review: needsReview
    });

    res.json({
      query: q,
      count: items.length,
      items
    });
  });

  return router;
}
