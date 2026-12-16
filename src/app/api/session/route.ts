import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/security";

export async function GET(request: NextRequest) {
  const session = await getSession(request, "voter") ?? await getSession(request, "admin");
  if (!session) return NextResponse.json({ user: null });
  return NextResponse.json({
    user: session.role === "voter" ? { role: session.role, displayName: session.displayName } : { role: session.role },
  });
}
