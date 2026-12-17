import { NextResponse } from "next/server";

// Disabled 2026-12-17: Paynow poll for verification fee is no longer used.
// The manual EcoCash flow has no polling — admin confirms via /admin/fee-payments.
export async function GET() {
  return NextResponse.json(
    { error: "This endpoint has been replaced. Use the manual EcoCash verification fee flow." },
    { status: 410 },
  );
}
