import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { isAdmin } from "@/lib/auth";
import { isSameOrigin } from "@/lib/chat";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };
const updateSchema = z.object({ status: z.enum(["new", "pending", "done"]) }).strict();

export async function PATCH(request: Request, { params }: RouteContext) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: "Booking requests must come from this site." }, { status: 403 });
  if (!(await isAdmin())) return NextResponse.json({ error: "Admin authentication required." }, { status: 401 });
  const { id } = await params;
  let input: z.infer<typeof updateSchema>;
  try {
    input = updateSchema.parse(await request.json());
  } catch {
    return NextResponse.json({ error: "Invalid booking update." }, { status: 400 });
  }
  try {
    const booking = await db.booking.update({ where: { id }, data: { status: input.status } });
    return NextResponse.json({ booking: { ...booking, createdAt: booking.createdAt.getTime(), updatedAt: booking.updatedAt.getTime() } }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Failed to update booking:", error);
    return NextResponse.json({ error: "Booking update failed." }, { status: 404 });
  }
}

export async function DELETE(request: Request, { params }: RouteContext) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: "Booking requests must come from this site." }, { status: 403 });
  if (!(await isAdmin())) return NextResponse.json({ error: "Admin authentication required." }, { status: 401 });
  const { id } = await params;
  try {
    await db.booking.delete({ where: { id } });
    return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Failed to delete booking:", error);
    return NextResponse.json({ error: "Booking could not be deleted." }, { status: 404 });
  }
}