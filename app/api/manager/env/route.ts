import { NextResponse } from "next/server";
import { authenticate, unauthorized } from "@/lib/supabase/route";

export async function GET(request: Request) {
  try {
    const auth = await authenticate(request);
    if (!auth) return unauthorized();

    // Gather and return environment variables
    const envData = { ...process.env };

    return NextResponse.json({ env: envData });
  } catch (err: any) {
    console.error("Failed to fetch environment variables:", err);
    return NextResponse.json({ error: err.message || "Internal server error" }, { status: 500 });
  }
}
