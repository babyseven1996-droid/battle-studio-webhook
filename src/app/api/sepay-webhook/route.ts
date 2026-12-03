import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { generateLicenseKey } from "@/lib/license";
import { getSupabaseAdmin } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface SepayWebhookPayload {
  id?: string | number;
  content?: string;
  description?: string;
  transferAmount?: number | string;
  transferType?: string;
}

interface AppOrderRow {
  order_code: string;
  amount: number;
  machine_id: string;
  status: string;
}

function isAuthorized(headerValue: string | null, expectedApiKey: string): boolean {
  if (!headerValue) {
    return false;
  }

  const expectedHeader = `Apikey ${expectedApiKey}`;
  const actualBuf = Buffer.from(headerValue, "utf8");
  const expectedBuf = Buffer.from(expectedHeader, "utf8");

  if (actualBuf.length !== expectedBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

function extractOrderCode(content?: string, description?: string): string | null {
  const sources = [content, description];
  for (const source of sources) {
    if (typeof source !== "string") {
      continue;
    }
    const match = source.match(/BBS\d{5}/i);
    if (match) {
      return match[0].toUpperCase();
    }
  }
  return null;
}

export async function POST(request: NextRequest) {
  const expectedApiKey = process.env.SEPAY_API_KEY;
  if (!expectedApiKey) {
    return NextResponse.json(
      { success: false, error: "Server misconfigured: missing SEPAY_API_KEY" },
      { status: 500 }
    );
  }

  const authHeader = request.headers.get("authorization");
  if (!isAuthorized(authHeader, expectedApiKey)) {
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401 }
    );
  }

  let body: SepayWebhookPayload;
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return NextResponse.json(
        { success: false, error: "Invalid JSON payload" },
        { status: 400 }
      );
    }
    body = parsed as SepayWebhookPayload;
  } catch {
    return NextResponse.json(
      { success: false, error: "Invalid JSON payload" },
      { status: 400 }
    );
  }

  if (
    body.transferType !== undefined &&
    String(body.transferType).toLowerCase() !== "in"
  ) {
    return NextResponse.json(
      { success: true, message: "Ignored" },
      { status: 200 }
    );
  }

  const order_code = extractOrderCode(body.content, body.description);
  if (!order_code) {
    return NextResponse.json(
      { success: true, message: "Ignored" },
      { status: 200 }
    );
  }

  const transferAmount = Number(body.transferAmount);

  const secretSalt = process.env.LICENSE_SECRET_SALT;
  if (
    !secretSalt ||
    !process.env.SUPABASE_URL ||
    !process.env.SUPABASE_SERVICE_ROLE_KEY
  ) {
    return NextResponse.json(
      { success: false, error: "Server misconfigured" },
      { status: 500 }
    );
  }

  const supabase = getSupabaseAdmin();

  const { data: order, error: orderError } = await supabase
    .from("app_orders")
    .select("order_code, amount, machine_id, status")
    .eq("order_code", order_code)
    .eq("status", "pending")
    .maybeSingle<AppOrderRow>();

  if (orderError) {
    return NextResponse.json(
      { success: false, error: "Failed to query order" },
      { status: 500 }
    );
  }

  if (!order) {
    return NextResponse.json(
      { success: true, message: "Order not found or already processed" },
      { status: 200 }
    );
  }

  if (!Number.isFinite(transferAmount) || transferAmount < Number(order.amount)) {
    return NextResponse.json(
      { success: false, message: "Insufficient transfer amount", order_code },
      { status: 200 }
    );
  }

  if (!order.machine_id || typeof order.machine_id !== "string") {
    return NextResponse.json(
      { success: false, error: "Order missing machine_id" },
      { status: 500 }
    );
  }

  const generatedKey = generateLicenseKey(order.machine_id, secretSalt);

  const { data: updatedLicenses, error: licenseError } = await supabase
    .from("app_licenses")
    .update({
      status: "active",
      license_key: generatedKey,
      activated_at: new Date().toISOString(),
    })
    .eq("machine_id", order.machine_id)
    .select("machine_id");

  if (licenseError || !updatedLicenses || updatedLicenses.length === 0) {
    return NextResponse.json(
      { success: false, error: "Failed to activate license" },
      { status: 500 }
    );
  }

  const { error: updateOrderError } = await supabase
    .from("app_orders")
    .update({
      status: "paid",
      sepay_tx_id: String(body.id || ""),
    })
    .eq("order_code", order_code)
    .eq("status", "pending");

  if (updateOrderError) {
    return NextResponse.json(
      { success: false, error: "Failed to update order status" },
      { status: 500 }
    );
  }

  return NextResponse.json(
    {
      success: true,
      order_code,
      machine_id: order.machine_id,
    },
    { status: 200 }
  );
}
