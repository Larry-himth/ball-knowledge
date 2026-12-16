import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/security";

export async function GET(request: NextRequest) {
  const session = await getSession(request, "admin");
  if (session?.role !== "admin") {
    return NextResponse.json({ error: "Please sign in as the admin." }, { status: 401 });
  }
  return NextResponse.json({ authenticated: true });
}
