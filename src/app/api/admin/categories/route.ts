import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { apiError, parseJson, protectWrite, requireSession } from "@/lib/http";
import { db } from "@/lib/db";

const createSchema = z.object({ title: z.string().trim().min(2).max(80), description: z.string().trim().max(180).default("") });
const reorderSchema = z.object({ ids: z.array(z.string().uuid()).min(1).max(50) });

export async function GET(request: NextRequest) {
  const auth = await requireSession(request, "admin");
  if ("response" in auth) return auth.response;
  const { data, error } = await db.from("categories")
    .select("id,title,description,music_url,sort_order,nominees(id,name,photo_url,citation)")
    .order("sort_order");
  if (error) return apiError("Categories could not be loaded.", 500);
  return NextResponse.json({ categories: data ?? [] });
}

export async function POST(request: NextRequest) {
  const blocked = await protectWrite(request, "admin-categories");
  if (blocked) return blocked;
  const auth = await requireSession(request, "admin");
  if ("response" in auth) return auth.response;
  const input = await parseJson(request, createSchema);
  if (!input) return apiError("Enter a category title and a short description.");
  const { data: last } = await db.from("categories").select("sort_order").order("sort_order", { ascending: false }).limit(1).maybeSingle();
  const { data, error } = await db.from("categories")
    .insert({ ...input, sort_order: (last?.sort_order ?? -1) + 1 })
    .select("id,title,description,sort_order")
    .single();
  if (error || !data) return apiError("Category could not be created.", 500);
  return NextResponse.json({ category: data }, { status: 201 });
}

export async function PATCH(request: NextRequest) {
  const blocked = await protectWrite(request, "admin-category-order");
  if (blocked) return blocked;
  const auth = await requireSession(request, "admin");
  if ("response" in auth) return auth.response;
  const input = await parseJson(request, reorderSchema);
  if (!input) return apiError("Category order is invalid.");
  const { error } = await db.rpc("reorder_categories", { p_ids: input.ids });
  if (error) return apiError("Category order must include every category exactly once.", 400);
  return NextResponse.json({ ok: true });
}
