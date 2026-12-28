CREATE TABLE IF NOT EXISTS "VendorAgreementVersion" (
  "id" TEXT NOT NULL, "version" TEXT NOT NULL, "effectiveDate" TIMESTAMP(3), "title" TEXT NOT NULL,
  "content" TEXT NOT NULL, "contentHash" TEXT NOT NULL, "published" BOOLEAN NOT NULL DEFAULT false,
  "createdBy" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "VendorAgreementVersion_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "VendorAgreementVersion_version_key" ON "VendorAgreementVersion"("version");
CREATE INDEX IF NOT EXISTS "VendorAgreementVersion_published_idx" ON "VendorAgreementVersion"("published");
CREATE TABLE IF NOT EXISTS "VendorRegistrationApplication" (
  "id" TEXT NOT NULL, "reference" TEXT NOT NULL, "status" TEXT NOT NULL DEFAULT 'pending', "fullName" TEXT NOT NULL,
  "mobileNumber" TEXT NOT NULL, "whatsappNumber" TEXT NOT NULL, "email" TEXT, "businessName" TEXT,
  "categoryLabels" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[], "serviceDescription" TEXT NOT NULL, "workExperience" TEXT,
  "state" TEXT NOT NULL, "district" TEXT NOT NULL, "city" TEXT NOT NULL, "address" TEXT NOT NULL, "pinCode" TEXT NOT NULL,
  "serviceArea" TEXT NOT NULL, "gstNumber" TEXT, "identityProofType" TEXT NOT NULL,
  "documentStatus" TEXT NOT NULL DEFAULT 'pending', "mobileVerificationStatus" TEXT NOT NULL DEFAULT 'unverified',
  "verificationNotes" TEXT, "correctionReason" TEXT, "rejectionReason" TEXT, "agreementVersionId" TEXT NOT NULL,
  "agreementAcceptedName" TEXT NOT NULL, "agreementAcceptedContact" TEXT NOT NULL, "agreementAcceptedAt" TIMESTAMP(3) NOT NULL,
  "agreementContentHash" TEXT NOT NULL, "approvedVendorId" INTEGER, "reviewedBy" TEXT, "reviewedAt" TIMESTAMP(3),
  "approvedBy" TEXT, "approvedAt" TIMESTAMP(3), "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "VendorRegistrationApplication_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "VendorRegistrationApplication_agreementVersionId_fkey" FOREIGN KEY ("agreementVersionId") REFERENCES "VendorAgreementVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "VendorRegistrationApplication_reference_key" ON "VendorRegistrationApplication"("reference");
CREATE INDEX IF NOT EXISTS "VendorRegistrationApplication_status_createdAt_idx" ON "VendorRegistrationApplication"("status", "createdAt");
CREATE INDEX IF NOT EXISTS "VendorRegistrationApplication_mobileNumber_idx" ON "VendorRegistrationApplication"("mobileNumber");
CREATE INDEX IF NOT EXISTS "VendorRegistrationApplication_whatsappNumber_idx" ON "VendorRegistrationApplication"("whatsappNumber");
CREATE INDEX IF NOT EXISTS "VendorRegistrationApplication_city_idx" ON "VendorRegistrationApplication"("city");
CREATE TABLE IF NOT EXISTS "VendorApplicationDocument" (
  "id" TEXT NOT NULL, "applicationId" TEXT NOT NULL, "documentType" TEXT NOT NULL, "originalName" TEXT NOT NULL,
  "storagePath" TEXT NOT NULL, "mimeType" TEXT NOT NULL, "sizeBytes" INTEGER NOT NULL, "sha256" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'pending', "reviewNote" TEXT, "uploadedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "VendorApplicationDocument_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "VendorApplicationDocument_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "VendorRegistrationApplication"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "VendorApplicationDocument_applicationId_documentType_idx" ON "VendorApplicationDocument"("applicationId", "documentType");
CREATE TABLE IF NOT EXISTS "VendorAgreementAcceptance" (
  "id" TEXT NOT NULL, "applicationId" TEXT NOT NULL, "versionId" TEXT NOT NULL, "contentSnapshot" TEXT NOT NULL,
  "contentHash" TEXT NOT NULL, "applicantName" TEXT NOT NULL, "contact" TEXT NOT NULL, "accepted" BOOLEAN NOT NULL,
  "acceptedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "ipAddress" TEXT, "userAgent" TEXT,
  CONSTRAINT "VendorAgreementAcceptance_pkey" PRIMARY KEY ("id"), CONSTRAINT "VendorAgreementAcceptance_applicationId_key" UNIQUE ("applicationId"),
  CONSTRAINT "VendorAgreementAcceptance_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "VendorRegistrationApplication"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "VendorAgreementAcceptance_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "VendorAgreementVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE TABLE IF NOT EXISTS "VendorApplicationAuditLog" (
  "id" TEXT NOT NULL, "applicationId" TEXT NOT NULL, "action" TEXT NOT NULL, "oldValues" JSONB, "newValues" JSONB,
  "reason" TEXT, "actor" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "VendorApplicationAuditLog_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "VendorApplicationAuditLog_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "VendorRegistrationApplication"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "VendorApplicationAuditLog_applicationId_createdAt_idx" ON "VendorApplicationAuditLog"("applicationId", "createdAt");
