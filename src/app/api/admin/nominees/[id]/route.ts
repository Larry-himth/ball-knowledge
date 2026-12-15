import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { apiError, parseJson, protectWrite, requireSession } from "@/lib/http";
import { db } from "@/lib/db";

const schema = z.object({
  name: z.string().trim().min(1).max(60),
  photoUrl: z.union([z.string().url().max(500), z.literal("")]),
  citation: z.string().trim().max(140),
}).refine((value) => !value.photoUrl || ["https:", "http:"].includes(new URL(value.photoUrl).protocol));
type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, context: Context) {
  const blocked = await protectWrite(request, "admin-nominee");
  if (blocked) return blocked;
  const auth = await requireSession(request, "admin");
  if ("response" in auth) return auth.response;
  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) return apiError("Nominee was not found.", 404);
  const input = await parseJson(request, schema);
  if (!input) return apiError("Nominee details are invalid.");
  const { error } = await db.from("nominees").update({
    name: input.name,
    photo_url: input.photoUrl || null,
    citation: input.citation,
  }).eq("id", id);
  if (error) return apiError("Nominee could not be updated.", 500);
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: NextRequest, context: Context) {
  const blocked = await protectWrite(request, "admin-nominee-delete");
  if (blocked) return blocked;
  const auth = await requireSession(request, "admin");
  if ("response" in auth) return auth.response;
  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) return apiError("Nominee was not found.", 404);
  const { count, error: countError } = await db.from("votes").select("id", { count: "exact", head: true }).eq("nominee_id", id);
  if (countError) return apiError("Nominee vote status could not be checked.", 500);
  if ((count ?? 0) > 0) return apiError("This nominee already has votes and cannot be deleted.", 409);
  const { error } = await db.from("nominees").delete().eq("id", id);
  if (error) return apiError("Nominee could not be deleted.", 500);
  return NextResponse.json({ ok: true });
}
