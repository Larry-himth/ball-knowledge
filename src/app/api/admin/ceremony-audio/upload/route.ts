import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { apiError, protectWrite, requireSession } from "@/lib/http";
import { db } from "@/lib/db";

export const runtime = "nodejs";

const MAX_FILE_SIZE = 4 * 1024 * 1024;
const BUCKET = "rant-ceremony-audio";
const formats: Record<string, { extension: string; signature: (bytes: Uint8Array) => boolean }> = {
  "audio/mpeg": {
    extension: "mp3",
    signature: (bytes) => String.fromCharCode(...bytes.slice(0, 3)) === "ID3"
      || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0),
  },
  "audio/mp4": { extension: "m4a", signature: (bytes) => String.fromCharCode(...bytes.slice(4, 8)) === "ftyp" },
  "audio/aac": { extension: "aac", signature: (bytes) => bytes[0] === 0xff && (bytes[1] & 0xf6) === 0xf0 },
  "audio/wav": { extension: "wav", signature: (bytes) => String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WAVE" },
  "audio/x-wav": { extension: "wav", signature: (bytes) => String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WAVE" },
  "audio/ogg": { extension: "ogg", signature: (bytes) => String.fromCharCode(...bytes.slice(0, 4)) === "OggS" },
  "audio/webm": { extension: "webm", signature: (bytes) => bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3 },
  "audio/opus": { extension: "opus", signature: (bytes) => String.fromCharCode(...bytes.slice(0, 4)) === "OggS" },
};

export async function POST(request: NextRequest) {
  const blocked = await protectWrite(request, "admin-ceremony-audio", 20);
  if (blocked) return blocked;
  const auth = await requireSession(request, "admin");
  if ("response" in auth) return auth.response;

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return apiError("Choose an audio file to upload.");
  }
  const file = formData.get("file");
  if (!(file instanceof File)) return apiError("Choose an audio file to upload.");
  if (file.size === 0 || file.size > MAX_FILE_SIZE) {
    return apiError("Audio files must be smaller than 4 MB.");
  }
  const format = formats[file.type];
  if (!format) return apiError("Use an MP3, M4A, AAC, WAV, OGG, OPUS, or WebM audio file.");

  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!format.signature(bytes)) return apiError("The selected file is not a valid audio file.");

  const path = `${randomUUID()}.${format.extension}`;
  const { error } = await db.storage.from(BUCKET).upload(path, bytes, {
    contentType: file.type,
    cacheControl: "31536000",
    upsert: false,
  });
  if (error) {
    if (error.message.includes("Bucket not found")) {
      return apiError("Audio storage is not set up yet. Apply the ceremony audio playlist migration in Supabase.", 503);
    }
    return apiError("The audio could not be uploaded. Please try again.", 502);
  }

  const { data } = db.storage.from(BUCKET).getPublicUrl(path);
  return NextResponse.json({ audioUrl: data.publicUrl }, { status: 201 });
}
