import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { apiError, protectWrite, requireSession } from "@/lib/http";
import { db } from "@/lib/db";

export const runtime = "nodejs";

const MAX_FILE_SIZE = 4 * 1024 * 1024;
const BUCKET = "rant-nominee-photos";
const extensions: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

function matchesFileSignature(type: string, bytes: Uint8Array): boolean {
  if (type === "image/jpeg") return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (type === "image/png") return [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((byte, index) => bytes[index] === byte);
  if (type === "image/webp") {
    return String.fromCharCode(...bytes.slice(0, 4)) === "RIFF"
      && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
  }
  return false;
}

export async function POST(request: NextRequest) {
  const blocked = await protectWrite(request, "admin-nominee-photo", 20);
  if (blocked) return blocked;
  const auth = await requireSession(request, "admin");
  if ("response" in auth) return auth.response;

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return apiError("Choose an image file to upload.");
  }
  const file = formData.get("file");
  if (!(file instanceof File)) return apiError("Choose an image file to upload.");
  if (file.size === 0 || file.size > MAX_FILE_SIZE) {
    return apiError("Optimized images must be smaller than 4 MB.");
  }
  if (!(file.type in extensions)) {
    return apiError("Use a JPEG, PNG, or WebP image.");
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!matchesFileSignature(file.type, bytes)) return apiError("The selected file is not a valid image.");

  const path = `${randomUUID()}.${extensions[file.type]}`;
  const { error } = await db.storage.from(BUCKET).upload(path, bytes, {
    contentType: file.type,
    cacheControl: "31536000",
    upsert: false,
  });
  if (error) {
    if (error.message.includes("Bucket not found")) {
      return apiError("Photo storage is not set up yet. Apply the nominee photo storage migration in Supabase.", 503);
    }
    return apiError("The photo could not be uploaded. Please try again.", 502);
  }

  const { data } = db.storage.from(BUCKET).getPublicUrl(path);
  return NextResponse.json({ photoUrl: data.publicUrl }, { status: 201 });
}
