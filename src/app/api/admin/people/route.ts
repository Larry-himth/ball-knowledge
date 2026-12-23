import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { apiError, parseJson, protectWrite, requireSession } from "@/lib/http";
import { db } from "@/lib/db";

const schema = z.object({
  name: z.string().trim().min(1).max(60),
  photoUrl: z.union([z.string().url().max(500), z.literal("")]).default(""),
}).refine((value) => !value.photoUrl || ["https:", "http:"].includes(new URL(value.photoUrl).protocol));

export async function GET(request: NextRequest) {
  const auth = await requireSession(request, "admin");
  if ("response" in auth) return auth.response;
  const { data, error } = await db.from("people").select("id,name,photo_url").order("name");
  if (error) return apiError("People could not be loaded.", 500);
  return NextResponse.json({ people: data ?? [] });
}

export async function POST(request: NextRequest) {
  const blocked = await protectWrite(request, "admin-people");
  if (blocked) return blocked;
  const auth = await requireSession(request, "admin");
  if ("response" in auth) return auth.response;
  const input = await parseJson(request, schema);
  if (!input) return apiError("Enter a person's name and a valid photo URL.");
  const { data, error } = await db.from("people").insert({
    name: input.name,
    photo_url: input.photoUrl || null,
  }).select("id,name,photo_url").single();
  if (error?.code === "23505") return apiError("That person is already on the list.", 409);
  if (error || !data) return apiError("Person could not be added.", 500);
  return NextResponse.json({ person: data }, { status: 201 });
}
