import { NextRequest, NextResponse } from "next/server";
import {
  AuthVerificationError,
  verifyAuthorizedCaller,
} from "@/lib/firebase-admin";
import { validateSafePublicUrl } from "@/lib/extract/ssrf";
import { parseXStatusUrl, extractXPost } from "@/lib/extract/xpost";
import { extractWebArticle } from "@/lib/extract/article";
import type { ExtractResponse } from "@/types/reader";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    await verifyAuthorizedCaller(request.headers.get("authorization"));
  } catch (err) {
    if (err instanceof AuthVerificationError) {
      return NextResponse.json<ExtractResponse>(
        { ok: false, error: err.message },
        { status: err.status }
      );
    }
    return NextResponse.json<ExtractResponse>(
      { ok: false, error: "Authentication check failed." },
      { status: 401 }
    );
  }

  let body: { url?: unknown };
  try {
    body = (await request.json()) as { url?: unknown };
  } catch {
    return NextResponse.json<ExtractResponse>(
      { ok: false, error: "Invalid request payload.", code: "INVALID_URL" },
      { status: 400 }
    );
  }

  if (typeof body.url !== "string" || !body.url.trim()) {
    return NextResponse.json<ExtractResponse>(
      { ok: false, error: "Please drop a valid article or X link.", code: "INVALID_URL" },
      { status: 400 }
    );
  }

  let validatedUrl: URL;
  try {
    validatedUrl = await validateSafePublicUrl(body.url);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Invalid URL.";
    const isBlocked =
      message.toLowerCase().includes("private") ||
      message.toLowerCase().includes("local");
    return NextResponse.json<ExtractResponse>(
      {
        ok: false,
        error: message,
        code: isBlocked ? "BLOCKED_HOST" : "INVALID_URL",
      },
      { status: 400 }
    );
  }

  try {
    const parsedX = parseXStatusUrl(validatedUrl);
    const item = parsedX
      ? await extractXPost(parsedX)
      : await extractWebArticle(validatedUrl);

    return NextResponse.json<ExtractResponse>({ ok: true, item });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Something went wrong while preparing this link.";
    return NextResponse.json<ExtractResponse>(
      { ok: false, error: message, code: "FETCH_FAILED" },
      { status: 422 }
    );
  }
}
