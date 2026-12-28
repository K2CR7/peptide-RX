-- CreateTable
CREATE TABLE "ShareGrant" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "clinicianId" TEXT,
    "code" TEXT NOT NULL,
    "label" TEXT,
    "scopeStack" BOOLEAN NOT NULL DEFAULT true,
    "scopeLogs" BOOLEAN NOT NULL DEFAULT true,
    "scopeCheckins" BOOLEAN NOT NULL DEFAULT false,
    "scopePhotos" BOOLEAN NOT NULL DEFAULT false,
    "scopeNutrition" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "acceptedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),

    CONSTRAINT "ShareGrant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ShareMessage" (
    "id" TEXT NOT NULL,
    "grantId" TEXT NOT NULL,
    "senderId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "readAt" TIMESTAMP(3),

    CONSTRAINT "ShareMessage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ShareGrant_code_key" ON "ShareGrant"("code");

-- CreateIndex
CREATE INDEX "ShareGrant_patientId_idx" ON "ShareGrant"("patientId");

-- CreateIndex
CREATE INDEX "ShareGrant_clinicianId_idx" ON "ShareGrant"("clinicianId");

-- CreateIndex
CREATE INDEX "ShareMessage_grantId_createdAt_idx" ON "ShareMessage"("grantId", "createdAt");

-- AddForeignKey
ALTER TABLE "ShareGrant" ADD CONSTRAINT "ShareGrant_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShareGrant" ADD CONSTRAINT "ShareGrant_clinicianId_fkey" FOREIGN KEY ("clinicianId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShareMessage" ADD CONSTRAINT "ShareMessage_grantId_fkey" FOREIGN KEY ("grantId") REFERENCES "ShareGrant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShareMessage" ADD CONSTRAINT "ShareMessage_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
