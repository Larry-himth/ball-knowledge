import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { apiError, parseJson, protectWrite, requireSession } from "@/lib/http";
import { db } from "@/lib/db";
import { isDirectAudioUrl } from "@/lib/audio";

const schema = z.object({
  title: z.string().trim().min(2).max(80),
  description: z.string().trim().max(180),
  musicUrl: z.string().trim().url().max(1000).nullable(),
}).refine((value) => value.musicUrl === null || isDirectAudioUrl(value.musicUrl), {
  message: "Use a direct HTTPS audio-file link.",
});
type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, context: Context) {
  const blocked = await protectWrite(request, "admin-category");
  if (blocked) return blocked;
  const auth = await requireSession(request, "admin");
  if ("response" in auth) return auth.response;
  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) return apiError("Category was not found.", 404);
  const input = await parseJson(request, schema);
  if (!input) return apiError("Category title or description is invalid.");
  const { error, count } = await db.from("categories").update({
    title: input.title,
    description: input.description,
    music_url: input.musicUrl,
  }, { count: "exact" }).eq("id", id);
  if (error || count === 0) return apiError("Category could not be updated.", 404);
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: NextRequest, context: Context) {
  const blocked = await protectWrite(request, "admin-category-delete");
  if (blocked) return blocked;
  const auth = await requireSession(request, "admin");
  if ("response" in auth) return auth.response;
  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) return apiError("Category was not found.", 404);
  const { count, error: countError } = await db.from("votes").select("id", { count: "exact", head: true }).eq("category_id", id);
  if (countError) return apiError("Category vote status could not be checked.", 500);
  if ((count ?? 0) > 0) return apiError("This category already has votes and cannot be deleted.", 409);
  const { error } = await db.from("categories").delete().eq("id", id);
  if (error) return apiError("Category could not be deleted.", 500);
  return NextResponse.json({ ok: true });
}
