import { NextResponse, type NextRequest } from "next/server";
import { requireSession, apiError } from "@/lib/http";
import { db } from "@/lib/db";

export async function GET(request: NextRequest) {
  const auth = await requireSession(request, "admin");
  if ("response" in auth) return auth.response;
  const [
    { data: users, count: registered, error: userError },
    { data: categories, error: categoryError },
    { data: votes, error: voteError },
  ] = await Promise.all([
    db.from("users").select("id,display_name", { count: "exact" }),
    db.from("categories").select("id,title").order("sort_order"),
    db.from("votes").select("user_id,category_id"),
  ]);
  if (userError || categoryError || voteError) return apiError("Turnout could not be loaded.", 500);

  const submittedByUser = new Map<string, Set<string>>();
  const categoryCounts = new Map<string, Set<string>>();
  for (const vote of votes ?? []) {
    const userCategories = submittedByUser.get(vote.user_id) ?? new Set<string>();
    userCategories.add(vote.category_id);
    submittedByUser.set(vote.user_id, userCategories);
    const categoryUsers = categoryCounts.get(vote.category_id) ?? new Set<string>();
    categoryUsers.add(vote.user_id);
    categoryCounts.set(vote.category_id, categoryUsers);
  }
  const categoryIds = new Set((categories ?? []).map((category) => category.id));
  const unfinished = (users ?? [])
    .filter((user) => (submittedByUser.get(user.id)?.size ?? 0) < categoryIds.size)
    .map((user) => user.display_name);
  return NextResponse.json({
    registered: registered ?? 0,
    categories: (categories ?? []).map((category) => ({
      id: category.id,
      title: category.title,
      voted: categoryCounts.get(category.id)?.size ?? 0,
    })),
    unfinished,
  });
}
