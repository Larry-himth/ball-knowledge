import { NextResponse, type NextRequest } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { apiError, parseJson, protectWrite } from "@/lib/http";
import { db, getSettings } from "@/lib/db";
import { createSessionToken, setSessionCookie } from "@/lib/security";

const schema = z.object({
  displayName: z.string().trim().min(2).max(32),
  pin: z.string().regex(/^\d{4}$/),
  accessCode: z.string().trim().min(1).max(80),
});

export async function POST(request: NextRequest) {
  const blocked = await protectWrite(request, "register", 5);
  if (blocked) return blocked;
  const input = await parseJson(request, schema);
  if (!input) return apiError("Enter a name, four-digit PIN, and group access code.");

  const settings = await getSettings();
  if (!settings.group_access_code_hash || !(await bcrypt.compare(input.accessCode, settings.group_access_code_hash))) {
    return apiError("That group access code is not correct.", 403);
  }

  const { data, error } = await db.from("users")
    .insert({ display_name: input.displayName, pin_hash: await bcrypt.hash(input.pin, 12) })
    .select("id,display_name")
    .single();
  if (error?.code === "23505") return apiError("That display name is already registered. Try another.", 409);
  if (error || !data) return apiError("Registration could not be completed.", 500);

  const token = await createSessionToken({ role: "voter", userId: data.id, displayName: data.display_name });
  const response = NextResponse.json({ user: { displayName: data.display_name } }, { status: 201 });
  setSessionCookie(response, token, "voter");
  return response;
}
