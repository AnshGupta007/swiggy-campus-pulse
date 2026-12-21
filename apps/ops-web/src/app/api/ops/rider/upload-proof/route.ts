import { stat } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { z } from "zod";
import { toIstIsoString } from "@campus-pulse/contracts";
import { getDefaultDropProofUrl } from "@/lib/env";
import { attachDropProofToWave } from "@/lib/ops-store";

export const dynamic = "force-dynamic";

const MAX_PROOF_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

const MockCaptureBodySchema = z.object({
  mode: z.literal("mock-camera"),
  waveId: z.string().min(1).optional(),
  cubbyId: z.string().min(1).optional(),
});

function validateMagicBytes(mimeType: string, bytes: Uint8Array): boolean {
  if (mimeType === "image/jpeg") {
    return (
      bytes.length >= 3 &&
      bytes[0] === 0xff &&
      bytes[1] === 0xd8 &&
      bytes[2] === 0xff
    );
  }
  if (mimeType === "image/png") {
    return (
      bytes.length >= 4 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47
    );
  }
  if (mimeType === "image/webp") {
    if (bytes.length < 12) return false;
    const riff =
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46;
    const webp =
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50;
    return riff && webp;
  }
  return false;
}

export async function POST(request: Request) {
  const contentType = request.headers.get("content-type") ?? "";
  const capturedAt = toIstIsoString(new Date());
  const remoteDropPhotoUrl = getDefaultDropProofUrl();

  if (contentType.includes("multipart/form-data")) {
    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      return NextResponse.json(
        {
          error: {
            code: "INVALID_FORM_DATA",
            message: "Unable to parse multipart/form-data upload",
          },
        },
        { status: 400 }
      );
    }

    const fileEntry = formData.get("file");
    const waveIdEntry = formData.get("waveId");
    const waveId = typeof waveIdEntry === "string" && waveIdEntry.length > 0 ? waveIdEntry : undefined;

    if (!(fileEntry instanceof Blob)) {
      return NextResponse.json(
        {
          error: {
            code: "MISSING_PROOF_FILE",
            message: "No tamper-seal proof image file was provided",
          },
        },
        { status: 400 }
      );
    }

    const mimeType = fileEntry.type.toLowerCase();
    if (!ALLOWED_MIME_TYPES.has(mimeType)) {
      return NextResponse.json(
        {
          error: {
            code: "UNSUPPORTED_MEDIA_TYPE",
            message: `Unsupported file type '${mimeType || "unknown"}'. Upload JPEG, PNG, or WebP.`,
          },
        },
        { status: 400 }
      );
    }

    if (fileEntry.size === 0) {
      return NextResponse.json(
        {
          error: {
            code: "EMPTY_PROOF_FILE",
            message: "Uploaded proof image is empty (0 bytes)",
          },
        },
        { status: 400 }
      );
    }

    if (fileEntry.size > MAX_PROOF_BYTES) {
      return NextResponse.json(
        {
          error: {
            code: "FILE_TOO_LARGE",
            message: `Proof image exceeds 5 MB limit (${fileEntry.size} bytes)`,
          },
        },
        { status: 413 }
      );
    }

    const bytes = new Uint8Array(await fileEntry.arrayBuffer());

    if (!validateMagicBytes(mimeType, bytes)) {
      return NextResponse.json(
        {
          error: {
            code: "INVALID_IMAGE_MAGIC_BYTES",
            message: `File contents do not match valid ${mimeType} binary signature`,
          },
        },
        { status: 400 }
      );
    }

    const base64 = Buffer.from(bytes).toString("base64");
    const previewUrl = `data:${mimeType};base64,${base64}`;
    if (waveId) {
      const attached = attachDropProofToWave(waveId, previewUrl, remoteDropPhotoUrl);
      if (!attached) {
        return NextResponse.json(
          {
            error: {
              code: "WAVE_NOT_FOUND",
              message: `Wave '${waveId}' was not found for proof attachment.`,
            },
          },
          { status: 404 }
        );
      }
    }

    return NextResponse.json(
      {
        mode: "upload",
        previewUrl,
        remoteDropPhotoUrl,
        mimeType,
        sizeBytes: bytes.byteLength,
        capturedAt,
      },
      { status: 200 }
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      {
        error: {
          code: "INVALID_JSON",
          message: "Expected multipart/form-data or JSON mock-camera payload",
        },
      },
      { status: 400 }
    );
  }

  const parsed = MockCaptureBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid mock-camera proof payload",
          details: parsed.error.flatten(),
        },
      },
      { status: 400 }
    );
  }

  let sizeBytes = 32768;
  try {
    const proofPath = path.join(process.cwd(), "public", "images", "seal-proof-4b.jpg");
    const info = await stat(proofPath);
    sizeBytes = info.size;
  } catch {
    // Fallback size if run from monorepo root
  }

  const previewUrl = "/images/seal-proof-4b.jpg";
  if (parsed.data.waveId) {
    attachDropProofToWave(parsed.data.waveId, previewUrl, remoteDropPhotoUrl);
  }

  return NextResponse.json(
    {
      mode: "mock-camera",
      previewUrl,
      remoteDropPhotoUrl,
      mimeType: "image/jpeg",
      sizeBytes,
      cubbyId: parsed.data.cubbyId ?? null,
      capturedAt,
    },
    { status: 200 }
  );
}
