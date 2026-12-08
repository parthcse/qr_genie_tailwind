-- CreateTable
CREATE TABLE "MailboxState" (
    "id" TEXT NOT NULL,
    "uidValidity" TEXT,
    "lastUid" INTEGER NOT NULL DEFAULT 0,
    "checkedAt" TIMESTAMP(3),
    "lastError" TEXT,

    CONSTRAINT "MailboxState_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ContactReply_emailMessageId_idx" ON "ContactReply"("emailMessageId");

