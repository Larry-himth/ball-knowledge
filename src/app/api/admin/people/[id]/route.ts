import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { apiError, parseJson, protectWrite, requireSession } from "@/lib/http";
import { db } from "@/lib/db";

const schema = z.object({
  name: z.string().trim().min(1).max(60),
  photoUrl: z.union([z.string().url().max(500), z.literal("")]),
}).refine((value) => !value.photoUrl || ["https:", "http:"].includes(new URL(value.photoUrl).protocol));
type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, context: Context) {
  const blocked = await protectWrite(request, "admin-person");
  if (blocked) return blocked;
  const auth = await requireSession(request, "admin");
  if ("response" in auth) return auth.response;
  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) return apiError("Person was not found.", 404);
  const input = await parseJson(request, schema);
  if (!input) return apiError("Person details are invalid.");
  const { data, error } = await db.from("people").update({
    name: input.name,
    photo_url: input.photoUrl || null,
  }).eq("id", id).select("id").maybeSingle();
  if (error?.code === "23505") return apiError("Another person already has that name.", 409);
  if (error) return apiError("Person could not be updated.", 500);
  if (!data) return apiError("Person was not found.", 404);
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: NextRequest, context: Context) {
  const blocked = await protectWrite(request, "admin-person-delete");
  if (blocked) return blocked;
  const auth = await requireSession(request, "admin");
  if ("response" in auth) return auth.response;
  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) return apiError("Person was not found.", 404);

  const { data: nominees, error: nomineeError } = await db.from("nominees").select("id").eq("person_id", id);
  if (nomineeError) return apiError("Person vote status could not be checked.", 500);
  const nomineeIds = (nominees ?? []).map((nominee) => nominee.id);
  if (nomineeIds.length) {
    const { count, error } = await db.from("votes").select("id", { count: "exact", head: true }).in("nominee_id", nomineeIds);
    if (error) return apiError("Person vote status could not be checked.", 500);
    if ((count ?? 0) > 0) return apiError("This person has votes and cannot be removed.", 409);
  }

  const { error } = await db.from("people").delete().eq("id", id);
  if (error) return apiError("Person could not be removed.", 500);
  return NextResponse.json({ ok: true });
}
