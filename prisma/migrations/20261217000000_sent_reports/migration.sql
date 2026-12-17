-- CreateTable
CREATE TABLE "SentReport" (
    "id" TEXT NOT NULL,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SentReport_pkey" PRIMARY KEY ("id")
);
