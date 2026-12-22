CREATE TYPE "ChatSender" AS ENUM ('STUDENT', 'ADMIN', 'BOT');

CREATE TABLE "ChatSession" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "deviceId" TEXT,
    "name" TEXT NOT NULL DEFAULT 'Student',
    "contact" TEXT NOT NULL DEFAULT 'N/A',
    "service" TEXT NOT NULL DEFAULT 'Live Chat',
    "detail" TEXT NOT NULL DEFAULT 'Conversation in progress',
    "deadline" TEXT NOT NULL DEFAULT 'N/A',
    "status" TEXT NOT NULL DEFAULT 'new',
    "unread" BOOLEAN NOT NULL DEFAULT true,
    "clientRead" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ChatSession_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ChatMessage" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "sender" "ChatSender" NOT NULL,
    "text" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ChatMessage_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ChatMessage_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "ChatSession"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "ChatSession_updatedAt_idx" ON "ChatSession"("updatedAt");
CREATE INDEX "ChatMessage_sessionId_createdAt_idx" ON "ChatMessage"("sessionId", "createdAt");