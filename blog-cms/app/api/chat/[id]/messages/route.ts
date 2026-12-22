import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getChatAccess, isSameOrigin, serializeChat, type ChatSessionRecord } from "@/lib/chat";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };
const messageSchema = z.object({ text: z.string().trim().min(1).max(4000) });

export async function POST(request: Request, { params }: RouteContext) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Chat requests must come from this site." }, { status: 403 });
  }
  const { id } = await params;
  let input: z.infer<typeof messageSchema>;
  try {
    input = messageSchema.parse(await request.json());
  } catch {
    return NextResponse.json({ error: "Enter a message before sending." }, { status: 400 });
  }

  const session = await db.chatSession.findUnique({ where: { id } });
  if (!session) return NextResponse.json({ error: "Conversation not found." }, { status: 404 });
  const access = await getChatAccess(request, session as ChatSessionRecord);
  if (!access) return NextResponse.json({ error: "Conversation access denied." }, { status: 403 });

  try {
    const updated = await db.$transaction(async (transaction) => {
      await transaction.chatMessage.create({
        data: { id: randomUUID(), sessionId: id, sender: access, text: input.text },
      });
      return transaction.chatSession.update({
        where: { id },
        data: access === "STUDENT"
          ? { unread: true, clientRead: false, updatedAt: new Date() }
          : { unread: false, clientRead: false, updatedAt: new Date() },
        include: { messages: { orderBy: { createdAt: "asc" } } },
      });
    });
    return NextResponse.json(
      { chat: serializeChat(updated as ChatSessionRecord) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Failed to send chat message:", error);
    return NextResponse.json({ error: "Your message could not be sent. Please try again." }, { status: 503 });
  }
}