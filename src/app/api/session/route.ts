import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/security";

export async function GET(request: NextRequest) {
  const session = await getSession(request);
  if (!session) return NextResponse.json({ user: null });
  return NextResponse.json({
    user: session.role === "voter" ? { role: session.role, displayName: session.displayName } : { role: session.role },
  });
}
