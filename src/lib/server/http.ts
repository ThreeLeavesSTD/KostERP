import crypto from "node:crypto";
import { NextResponse } from "next/server";

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, message: string, code = "BAD_REQUEST") {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function isValidUuid(value?: string | null): value is string {
  if (!value || typeof value !== "string") return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value.trim());
}

export function jsonOk<T>(data: T, status = 200, meta?: Record<string, unknown>) {
  return NextResponse.json(
    {
      success: true,
      data,
      ...(meta ? { meta } : {}),
    },
    {
      status,
      headers: { "Cache-Control": "no-store" },
    }
  );
}

export function jsonError(err: unknown) {
  if (err instanceof ApiError) {
    return NextResponse.json(
      {
        success: false,
        error: err.message,
        code: err.code,
      },
      {
        status: err.status,
        headers: { "Cache-Control": "no-store" },
      }
    );
  }

  const pgErr = err as { code?: string; message?: string } | null;
  if (pgErr?.code === "42P01" || pgErr?.code === "42703") {
    return NextResponse.json(
      {
        success: false,
        error:
          "Skema database multi-tenant belum dijalankan. Terapkan migrasi 016 dan 017 ke Supabase terlebih dahulu.",
        code: "MIGRATION_REQUIRED",
      },
      {
        status: 503,
        headers: { "Cache-Control": "no-store" },
      }
    );
  }

  const message =
    err instanceof Error
      ? err.message
      : pgErr?.message || "Terjadi kesalahan pada server.";

  return NextResponse.json(
    {
      success: false,
      error: message,
      code: "SERVER_ERROR",
    },
    {
      status: 500,
      headers: { "Cache-Control": "no-store" },
    }
  );
}

export async function parseJsonBody<T = Record<string, any>>(request: Request): Promise<T> {
  try {
    const body = await request.json();
    if (!body || typeof body !== "object") {
      throw new ApiError(400, "Body JSON harus berupa objek.");
    }
    return body as T;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw new ApiError(400, "Format JSON tidak valid.");
  }
}

export function normalizeInviteCode(raw: string): string {
  return String(raw || "").trim().toUpperCase().replace(/\s+/g, "");
}

export function sha256Hex(input: string): string {
  return crypto.createHash("sha256").update(input, "utf8").digest("hex");
}

export function generateInviteCode(): { code: string; digest: string; hint: string } {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const segment = (len: number) => {
    const bytes = crypto.randomBytes(len);
    let out = "";
    for (let i = 0; i < len; i++) {
      out += alphabet[bytes[i] % alphabet.length];
    }
    return out;
  };
  const part1 = segment(4);
  const part2 = segment(4);
  const code = `KOST-${part1}-${part2}`;
  return {
    code,
    digest: sha256Hex(normalizeInviteCode(code)),
    hint: `KOST-••••-${part2}`,
  };
}

export function generateTempPassword(length = 12): string {
  const alphabet = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789!@#$";
  const bytes = crypto.randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i++) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

export function slugifyName(name: string, withSuffix = true): string {
  const base = String(name || "kost")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48) || "kost";
  if (!withSuffix) return base;
  return `${base}-${crypto.randomBytes(3).toString("hex")}`;
}

export function normalizeIndoPhone(phone: string): string {
  let cleaned = String(phone || "").trim().replace(/[^\d+]/g, "");
  if (cleaned.startsWith("0")) {
    cleaned = "+62" + cleaned.slice(1);
  } else if (cleaned.startsWith("62")) {
    cleaned = "+" + cleaned;
  } else if (!cleaned.startsWith("+") && cleaned.length > 5) {
    cleaned = "+62" + cleaned;
  }
  return cleaned;
}
