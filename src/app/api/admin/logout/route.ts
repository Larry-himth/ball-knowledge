import { NextResponse, type NextRequest } from "next/server";
import { clearSessionCookie, hasValidOrigin } from "@/lib/security";

export async function POST(request: NextRequest) {
  if (!hasValidOrigin(request)) {
    return NextResponse.json({ error: "Request origin could not be verified." }, { status: 403 });
  }
  const response = NextResponse.json({ ok: true });
  clearSessionCookie(response, "admin");
  return response;
}
