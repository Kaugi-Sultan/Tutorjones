import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { isAdmin } from "@/lib/auth";

type ChatMessageRecord = {
  id: string;
  sender: "STUDENT" | "ADMIN" | "BOT";
  text: string;
  createdAt: Date;
};

export type ChatSessionRecord = {
  id: string;
  tokenHash: string;
  deviceId: string | null;
  name: string;
  contact: string;
  service: string;
  detail: string;
  deadline: string;
  status: string;
  unread: boolean;
  clientRead: boolean;
  createdAt: Date;
  updatedAt: Date;
  messages: ChatMessageRecord[];
};

export function hashChatToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function getChatToken(request: Request) {
  return request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
}

export async function getChatAccess(request: Request, session: Pick<ChatSessionRecord, "tokenHash">) {
  if (await isAdmin()) return "ADMIN" as const;
  const token = getChatToken(request);
  if (!token) return null;
  const provided = Buffer.from(hashChatToken(token));
  const expected = Buffer.from(session.tokenHash);
  if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) return null;
  return "STUDENT" as const;
}

export function serializeChat(session: ChatSessionRecord) {
  const timestamp = (date: Date) => date.getTime();
  return {
    id: session.id,
    deviceId: session.deviceId,
    name: session.name,
    contact: session.contact,
    service: session.service,
    detail: session.detail,
    deadline: session.deadline,
    status: session.status,
    unread: session.unread,
    clientRead: session.clientRead,
    createdAt: timestamp(session.createdAt),
    time: session.updatedAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    messages: session.messages
      .filter((message) => message.sender === "BOT")
      .map((message) => ({ cls: "bot", text: message.text, ts: timestamp(message.createdAt) })),
    studentReplies: session.messages
      .filter((message) => message.sender === "STUDENT")
      .map((message) => ({ text: message.text, ts: timestamp(message.createdAt) })),
    adminReplies: session.messages
      .filter((message) => message.sender === "ADMIN")
      .map((message) => ({ text: message.text, ts: timestamp(message.createdAt) })),
  };
}

export function isSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  return origin !== null && origin === new URL(request.url).origin;
}