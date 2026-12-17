import { NextResponse } from "next/server";

// Disabled 2026-12-17: verification fee moved to manual EcoCash flow.
// Players now use GET /api/v1/verification/fee/request (Laravel) to get
// a GRS reference code and POST /api/v1/verification/fee/submit to record
// their transaction ID. Admin confirms via /admin/fee-payments.
export async function POST() {
  return NextResponse.json(
    { error: "This endpoint has been replaced. Use the manual EcoCash verification fee flow." },
    { status: 410 },
  );
}
