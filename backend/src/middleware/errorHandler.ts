import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { ContactNotWhitelistedError } from "../services/ingestionService";

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof ContactNotWhitelistedError) {
    res.status(403).json({
      error: "contact_not_whitelisted",
      message: err.message
    });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      error: "validation_error",
      message: "Invalid request payload.",
      details: err.flatten()
    });
    return;
  }

  if (err && typeof err === "object" && "code" in err) {
    const sqliteErr = err as { code?: string; message?: string };
    if (sqliteErr.code === "SQLITE_CONSTRAINT_UNIQUE" || sqliteErr.message?.includes("UNIQUE constraint")) {
      res.status(409).json({
        error: "duplicate_entry",
        message: "A record with that unique value already exists."
      });
      return;
    }
  }

  const message = err instanceof Error ? err.message : "Internal server error.";
  res.status(500).json({
    error: "internal_error",
    message
  });
}
