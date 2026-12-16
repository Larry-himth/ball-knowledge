import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { apiError, parseJson, protectWrite } from "@/lib/http";
import { constantTimeEqual, createSessionToken, setSessionCookie } from "@/lib/security";

const schema = z.object({ password: z.string().min(1).max(256) });

export async function POST(request: NextRequest) {
  const blocked = await protectWrite(request, "admin-login", 5);
  if (blocked) return blocked;
  const input = await parseJson(request, schema);
  if (!input) return apiError("Enter the admin password.");
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected || !constantTimeEqual(input.password, expected)) return apiError("Admin password is incorrect.", 401);

  const response = NextResponse.json({ ok: true });
  setSessionCookie(response, await createSessionToken({ role: "admin" }), "admin");
  return response;
}
