import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { isAdmin } from "@/lib/auth";
import { isSameOrigin } from "@/lib/chat";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const bookingSchema = z.object({
  deviceId: z.string().trim().max(120).optional(),
  name: z.string().trim().min(1).max(200),
  email: z.union([z.string().trim().email().max(254), z.literal("")]).optional(),
  phone: z.string().trim().max(100).optional(),
  country: z.string().trim().max(100).optional(),
  service: z.string().trim().min(1).max(500),
  platform: z.string().trim().max(500).optional(),
  course: z.string().trim().max(500).optional(),
  deadline: z.string().trim().max(200).optional(),
  instructions: z.string().trim().max(10000).optional(),
  submittedAt: z.string().trim().max(100).optional(),
  files: z.array(z.object({ name: z.string().trim().min(1).max(500), size: z.number().int().min(0).max(10_485_760) }).strict()).max(20).optional(),
  source: z.enum(["booking_form", "live_chat"]).optional(),
  linkedChatId: z.string().trim().max(120).optional(),
}).strict();

function serializeBooking(booking: Awaited<ReturnType<typeof db.booking.findMany>>[number]) {
  return { ...booking, createdAt: booking.createdAt.getTime(), updatedAt: booking.updatedAt.getTime() };
}

export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ error: "Admin authentication required." }, { status: 401 });
  try {
    const bookings = await db.booking.findMany({ orderBy: { createdAt: "desc" }, take: 1000 });
    return NextResponse.json({ bookings: bookings.map(serializeBooking) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Failed to load bookings:", error);
    return NextResponse.json({ error: "Bookings are temporarily unavailable." }, { status: 503 });
  }
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: "Booking requests must come from this site." }, { status: 403 });
  let input: z.infer<typeof bookingSchema>;
  try {
    input = bookingSchema.parse(await request.json());
  } catch {
    return NextResponse.json({ error: "Check the required booking details and try again." }, { status: 400 });
  }

  try {
    const booking = await db.booking.create({
      data: {
        id: randomUUID(),
        deviceId: input.deviceId,
        name: input.name,
        email: input.email || "",
        phone: input.phone || "N/A",
        country: input.country || "Not specified",
        service: input.service,
        platform: input.platform || "Not specified",
        course: input.course || "Not specified",
        deadline: input.deadline || "N/A",
        instructions: input.instructions || "None",
        submittedAt: input.submittedAt || new Date().toLocaleString(),
        files: input.files || [],
        source: input.source || "booking_form",
        linkedChatId: input.linkedChatId,
      },
    });
    return NextResponse.json({ booking: serializeBooking(booking) }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Failed to save booking:", error);
    return NextResponse.json({ error: "Your request could not be saved. Please try again." }, { status: 503 });
  }
}