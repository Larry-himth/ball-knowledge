import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { apiError, parseJson, protectWrite, requireSession } from "@/lib/http";
import { db } from "@/lib/db";

const schema = z.object({
  categoryId: z.string().uuid(),
  name: z.string().trim().min(1).max(60),
  photoUrl: z.union([z.string().url().max(500), z.literal("")]).optional().default(""),
  citation: z.string().trim().max(140).default(""),
}).refine((value) => !value.photoUrl || ["https:", "http:"].includes(new URL(value.photoUrl).protocol));

export async function POST(request: NextRequest) {
  const blocked = await protectWrite(request, "admin-nominees");
  if (blocked) return blocked;
  const auth = await requireSession(request, "admin");
  if ("response" in auth) return auth.response;
  const input = await parseJson(request, schema);
  if (!input) return apiError("Nominee details are invalid.");
  const { data, error } = await db.from("nominees").insert({
    category_id: input.categoryId,
    name: input.name,
    photo_url: input.photoUrl || null,
    citation: input.citation,
  }).select("id,name,photo_url,citation").single();
  if (error || !data) return apiError("Nominee could not be added.", 500);
  return NextResponse.json({ nominee: data }, { status: 201 });
}
