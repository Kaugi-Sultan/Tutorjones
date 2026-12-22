import { createHash, randomBytes, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { isAdmin } from "@/lib/auth";
import { hashChatToken, isSameOrigin, serializeChat } from "@/lib/chat";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const createChatSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  contact: z.string().trim().max(200).optional(),
  service: z.string().trim().max(1000).optional(),
  detail: z.string().trim().max(4000).optional(),
  deadline: z.string().trim().max(200).optional(),
  deviceId: z.string().trim().max(120).optional(),
  firstMessage: z.string().trim().min(1).max(4000),
});

export async function GET() {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: "Admin authentication required." }, { status: 401 });
  }

  try {
    const sessions = await db.chatSession.findMany({
      include: { messages: { orderBy: { createdAt: "asc" } } },
      orderBy: { updatedAt: "desc" },
      take: 200,
    });
    return NextResponse.json(
      { sessions: sessions.map(serializeChat) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Failed to load chat sessions:", error);
    return NextResponse.json({ error: "Chat is temporarily unavailable." }, { status: 503 });
  }
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Chat requests must come from this site." }, { status: 403 });
  }

  let input: z.infer<typeof createChatSchema>;
  try {
    input = createChatSchema.parse(await request.json());
  } catch {
    return NextResponse.json({ error: "Enter a valid chat message." }, { status: 400 });
  }

  const token = randomBytes(32).toString("base64url");
  const id = randomUUID();
  const sender = (await isAdmin()) ? "ADMIN" : "STUDENT";
  try {
    const session = await db.chatSession.create({
      data: {
        id,
        tokenHash: hashChatToken(token),
        deviceId: input.deviceId,
        name: input.name || "Student",
        contact: input.contact || "N/A",
        service: input.service || "Live Chat",
        detail: input.detail || "Conversation in progress",
        deadline: input.deadline || "N/A",
        messages: {
          create: {
            id: createHash("sha256").update(`${id}\0${sender}\0${Date.now()}\0${input.firstMessage}`).digest("hex"),
            sender,
            text: input.firstMessage,
          },
        },
      },
      include: { messages: { orderBy: { createdAt: "asc" } } },
    });
    return NextResponse.json(
      { chat: serializeChat(session), token },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Failed to create chat session:", error);
    return NextResponse.json({ error: "Your message could not be sent. Please try again." }, { status: 503 });
  }
}