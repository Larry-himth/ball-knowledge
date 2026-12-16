import { NextResponse, type NextRequest } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { apiError, parseJson, protectWrite } from "@/lib/http";
import { db } from "@/lib/db";
import { createSessionToken, setSessionCookie } from "@/lib/security";

const schema = z.object({ displayName: z.string().trim().min(1).max(32), pin: z.string().regex(/^\d{4}$/) });

export async function POST(request: NextRequest) {
  const blocked = await protectWrite(request, "login", 8);
  if (blocked) return blocked;
  const input = await parseJson(request, schema);
  if (!input) return apiError("Enter your display name and four-digit PIN.");

  const namePattern = input.displayName.trim().replace(/[\\%_]/g, "\\$&");
  const { data } = await db.from("users")
    .select("id,display_name,pin_hash")
    .ilike("display_name", namePattern)
    .maybeSingle();
  if (!data || !(await bcrypt.compare(input.pin, data.pin_hash))) {
    return apiError("Name or PIN is incorrect.", 401);
  }

  const token = await createSessionToken({ role: "voter", userId: data.id, displayName: data.display_name });
  const response = NextResponse.json({ user: { displayName: data.display_name } });
  setSessionCookie(response, token, "voter");
  return response;
}
