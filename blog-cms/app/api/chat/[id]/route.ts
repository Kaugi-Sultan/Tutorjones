import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getChatAccess, isSameOrigin, serializeChat, type ChatSessionRecord } from "@/lib/chat";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

const updateChatSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  contact: z.string().trim().max(200).optional(),
  service: z.string().trim().max(1000).optional(),
  detail: z.string().trim().max(4000).optional(),
  deadline: z.string().trim().max(200).optional(),
  status: z.enum(["new", "in_progress", "completed"]).optional(),
  unread: z.boolean().optional(),
  clientRead: z.boolean().optional(),
  botMessages: z.array(z.object({ text: z.string().trim().min(1).max(4000), ts: z.number().int().positive() })).max(100).optional(),
}).strict();

async function findSession(id: string) {
  return db.chatSession.findUnique({
    where: { id },
    include: { messages: { orderBy: { createdAt: "asc" } } },
  });
}

export async function GET(request: Request, { params }: RouteContext) {
  const { id } = await params;
  const session = await findSession(id);
  if (!session) return NextResponse.json({ error: "Conversation not found." }, { status: 404 });
  if (!(await getChatAccess(request, session as ChatSessionRecord))) {
    return NextResponse.json({ error: "Conversation access denied." }, { status: 403 });
  }
  return NextResponse.json(
    { chat: serializeChat(session as ChatSessionRecord) },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function PATCH(request: Request, { params }: RouteContext) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Chat requests must come from this site." }, { status: 403 });
  }
  const { id } = await params;
  const session = await findSession(id);
  if (!session) return NextResponse.json({ error: "Conversation not found." }, { status: 404 });
  const access = await getChatAccess(request, session as ChatSessionRecord);
  if (!access) return NextResponse.json({ error: "Conversation access denied." }, { status: 403 });

  let input: z.infer<typeof updateChatSchema>;
  try {
    input = updateChatSchema.parse(await request.json());
  } catch {
    return NextResponse.json({ error: "Invalid conversation update." }, { status: 400 });
  }

  if (access === "STUDENT" && (input.status !== undefined || input.unread !== undefined)) {
    return NextResponse.json({ error: "Students cannot change admin conversation state." }, { status: 403 });
  }
  if (access === "ADMIN" && input.botMessages?.length) {
    return NextResponse.json({ error: "Only the student session can add intake prompts." }, { status: 403 });
  }

  const { botMessages = [], ...fields } = input;
  try {
    const updated = await db.$transaction(async (transaction) => {
      if (botMessages.length) {
        await transaction.chatMessage.createMany({
          data: botMessages.map(({ text, ts }) => ({
            id: createHash("sha256").update(`${id}\0BOT\0${ts}\0${text}`).digest("hex"),
            sessionId: id,
            sender: "BOT" as const,
            text,
            createdAt: new Date(ts),
          })),
          skipDuplicates: true,
        });
      }
      return transaction.chatSession.update({
        where: { id },
        data: { ...fields, updatedAt: new Date() },
        include: { messages: { orderBy: { createdAt: "asc" } } },
      });
    });
    return NextResponse.json(
      { chat: serializeChat(updated as ChatSessionRecord) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Failed to update chat session:", error);
    return NextResponse.json({ error: "Conversation update failed." }, { status: 503 });
  }
}