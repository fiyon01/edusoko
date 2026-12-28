import { NextResponse } from "next/server";

export const runtime = "nodejs";

// New connection-fee payments are handled through Paystack M-Pesa.
// The legacy callback remains available temporarily for STK requests already in flight.
export async function POST() {
  return NextResponse.json({
    error: "This M-Pesa payment route has been replaced. Refresh EduSoko and use Paystack M-Pesa."
  }, { status: 410 });
}
