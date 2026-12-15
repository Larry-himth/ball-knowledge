import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import { jwtVerify, SignJWT } from "jose";
import type { NextRequest, NextResponse } from "next/server";

export const SESSION_COOKIE = "rant_awards_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;

export type Session = { role: "admin" } | { role: "voter"; userId: string; displayName: string };

function secretBytes(): Uint8Array {
  const value = process.env.SESSION_SECRET;
  if (!value || value.length < 32) throw new Error("SESSION_SECRET must contain at least 32 characters.");
  return new TextEncoder().encode(value);
}

export async function createSessionToken(session: Session): Promise<string> {
  return new SignJWT(session)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(secretBytes());
}

export async function getSession(request: NextRequest): Promise<Session | null> {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretBytes());
    if (payload.role === "admin") return { role: "admin" };
    if (payload.role === "voter" && typeof payload.sub === "string" && typeof payload.displayName === "string") {
      return { role: "voter", userId: payload.sub, displayName: payload.displayName };
    }
    return null;
  } catch {
    return null;
  }
}

export function setSessionCookie(response: NextResponse, token: string): void {
  response.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export function clearSessionCookie(response: NextResponse): void {
  response.cookies.set(SESSION_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: 0,
  });
}

export function hasValidOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).origin === request.nextUrl.origin;
  } catch {
    return false;
  }
}

export class RateLimitUnavailable extends Error {}

export async function rateLimit(
  request: NextRequest,
  scope: string,
  maxRequests = 12,
  windowSeconds = 60,
): Promise<boolean> {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    || request.headers.get("x-real-ip")
    || "unknown";
  const bucket = createHmac("sha256", secretBytes()).update(`${scope}:${ip}`).digest("hex");
  const { db } = await import("@/lib/db");
  const { data, error } = await db.rpc("consume_rate_limit", {
    p_bucket: bucket,
    p_window_seconds: windowSeconds,
    p_max_requests: maxRequests,
  });
  if (error || typeof data !== "boolean") throw new RateLimitUnavailable();
  return data;
}

export function constantTimeEqual(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}
