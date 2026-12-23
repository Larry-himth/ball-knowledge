import { type NextRequest } from "next/server";
import { z } from "zod";
import { apiError, protectWrite, requireSession } from "@/lib/http";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, context: Context) {
  const blocked = await protectWrite(request, "admin-nominee");
  if (blocked) return blocked;
  const auth = await requireSession(request, "admin");
  if ("response" in auth) return auth.response;
  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) return apiError("Person was not found.", 404);
  return apiError("People are shared across categories. Manage them in the People section.", 410);
}

export async function DELETE(request: NextRequest, context: Context) {
  const blocked = await protectWrite(request, "admin-nominee-delete");
  if (blocked) return blocked;
  const auth = await requireSession(request, "admin");
  if ("response" in auth) return auth.response;
  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) return apiError("Person was not found.", 404);
  return apiError("People are shared across categories. Manage them in the People section.", 410);
}
