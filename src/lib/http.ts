import { NextResponse, type NextRequest } from "next/server";
import { DatabaseConfigurationError } from "@/lib/db";
import { getSession, hasValidOrigin, RateLimitUnavailable, rateLimit, type Session } from "@/lib/security";

export function apiError(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

export async function parseJson<T>(
  request: NextRequest,
  schema: { safeParse: (input: unknown) => { success: true; data: T } | { success: false } },
): Promise<T | null> {
  let value: unknown;
  try {
    value = await request.json();
  } catch {
    return null;
  }
  const result = schema.safeParse(value);
  return result.success ? result.data : null;
}

export function requireSession(
  request: NextRequest,
  role: "voter",
): Promise<{ session: Extract<Session, { role: "voter" }> } | { response: NextResponse }>;
export function requireSession(
  request: NextRequest,
  role: "admin",
): Promise<{ session: Extract<Session, { role: "admin" }> } | { response: NextResponse }>;
export async function requireSession(
  request: NextRequest,
  role: Session["role"],
): Promise<{ session: Session } | { response: NextResponse }> {
  const session = await getSession(request, role);
  if (!session || session.role !== role) {
    return { response: apiError("Please sign in to continue.", 401) };
  }
  return { session };
}

export async function protectWrite(
  request: NextRequest,
  scope: string,
  maxRequests = 12,
): Promise<NextResponse | null> {
  if (!hasValidOrigin(request)) return apiError("Request origin could not be verified.", 403);
  try {
    return await rateLimit(request, scope, maxRequests) ? null : apiError("Too many attempts. Please wait and try again.", 429);
  } catch (error) {
    if (error instanceof RateLimitUnavailable) return apiError("Security service is temporarily unavailable.", 503);
    if (error instanceof DatabaseConfigurationError) return apiError(error.message, 503);
    throw error;
  }
}
