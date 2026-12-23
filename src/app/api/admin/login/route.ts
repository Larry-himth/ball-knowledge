import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { apiError, parseJson, protectWrite } from "@/lib/http";
import { constantTimeEqual, createSessionToken, setSessionCookie } from "@/lib/security";

const schema = z.object({ password: z.string().min(1).max(256) });

export async function POST(request: NextRequest) {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected) {
    return apiError("Admin sign-in is not configured. Set ADMIN_PASSWORD in the hosting environment and redeploy.", 503);
  }
  if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32) {
    return apiError("Admin sign-in is not configured. Set SESSION_SECRET to at least 32 characters and redeploy.", 503);
  }

  const blocked = await protectWrite(request, "admin-login", 5);
  if (blocked) return blocked;
  const input = await parseJson(request, schema);
  if (!input) return apiError("Enter the admin password.");
  if (!constantTimeEqual(input.password, expected)) {
    return apiError("Admin password is incorrect. Check the ADMIN_PASSWORD configured for this deployment.", 401);
  }

  const response = NextResponse.json({ ok: true });
  setSessionCookie(response, await createSessionToken({ role: "admin" }), "admin");
  return response;
}
