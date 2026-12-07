-- AlterTable
ALTER TABLE "ContactMessage" ADD COLUMN     "lastActivityAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- CreateTable
CREATE TABLE "ContactReply" (
    "id" TEXT NOT NULL,
    "contactMessageId" TEXT NOT NULL,
    "fromAdmin" BOOLEAN NOT NULL,
    "authorEmail" TEXT NOT NULL,
    "subject" TEXT,
    "body" TEXT NOT NULL,
    "emailMessageId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ContactReply_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ContactReply_contactMessageId_createdAt_idx" ON "ContactReply"("contactMessageId", "createdAt");

-- CreateIndex
CREATE INDEX "ContactMessage_lastActivityAt_idx" ON "ContactMessage"("lastActivityAt");

-- AddForeignKey
ALTER TABLE "ContactReply" ADD CONSTRAINT "ContactReply_contactMessageId_fkey" FOREIGN KEY ("contactMessageId") REFERENCES "ContactMessage"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Existing messages: their last activity is when they were sent
UPDATE "ContactMessage" SET "lastActivityAt" = "createdAt";
