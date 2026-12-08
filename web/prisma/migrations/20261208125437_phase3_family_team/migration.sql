-- CreateTable
CREATE TABLE "child_guardian" (
    "id" TEXT NOT NULL,
    "childId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "relation" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "child_guardian_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "parent_invite" (
    "id" TEXT NOT NULL,
    "childId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "relation" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "acceptedAt" TIMESTAMP(3),
    "acceptedByUserId" TEXT,
    "revokedAt" TIMESTAMP(3),

    CONSTRAINT "parent_invite_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "home_task" (
    "id" TEXT NOT NULL,
    "childId" TEXT NOT NULL,
    "exerciseId" TEXT NOT NULL,
    "assignedByUserId" TEXT NOT NULL,
    "note" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "home_task_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "home_task_log" (
    "id" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "doneAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "comment" TEXT,

    CONSTRAINT "home_task_log_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "data_request" (
    "id" TEXT NOT NULL,
    "childId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'open',
    "requestedByUserId" TEXT NOT NULL,
    "comment" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),
    "resolvedByUserId" TEXT,

    CONSTRAINT "data_request_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "staff_invite" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'member',
    "title" TEXT,
    "tokenHash" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "acceptedAt" TIMESTAMP(3),
    "acceptedByUserId" TEXT,
    "revokedAt" TIMESTAMP(3),

    CONSTRAINT "staff_invite_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plan_request" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "plan" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'open',
    "requestedByUserId" TEXT NOT NULL,
    "contact" TEXT,
    "comment" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),

    CONSTRAINT "plan_request_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "org_exercise_setting" (
    "organizationId" TEXT NOT NULL,
    "exerciseId" TEXT NOT NULL,
    "homeSafe" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedByUserId" TEXT,

    CONSTRAINT "org_exercise_setting_pkey" PRIMARY KEY ("organizationId","exerciseId")
);

-- CreateIndex
CREATE INDEX "child_guardian_userId_idx" ON "child_guardian"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "child_guardian_childId_userId_key" ON "child_guardian"("childId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "parent_invite_tokenHash_key" ON "parent_invite"("tokenHash");

-- CreateIndex
CREATE INDEX "parent_invite_childId_idx" ON "parent_invite"("childId");

-- CreateIndex
CREATE INDEX "home_task_childId_active_idx" ON "home_task"("childId", "active");

-- CreateIndex
CREATE INDEX "home_task_log_taskId_doneAt_idx" ON "home_task_log"("taskId", "doneAt");

-- CreateIndex
CREATE INDEX "data_request_organizationId_status_idx" ON "data_request"("organizationId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "staff_invite_tokenHash_key" ON "staff_invite"("tokenHash");

-- CreateIndex
CREATE INDEX "staff_invite_organizationId_idx" ON "staff_invite"("organizationId");

-- CreateIndex
CREATE INDEX "plan_request_status_createdAt_idx" ON "plan_request"("status", "createdAt");

-- AddForeignKey
ALTER TABLE "child_guardian" ADD CONSTRAINT "child_guardian_childId_fkey" FOREIGN KEY ("childId") REFERENCES "child"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "child_guardian" ADD CONSTRAINT "child_guardian_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "parent_invite" ADD CONSTRAINT "parent_invite_childId_fkey" FOREIGN KEY ("childId") REFERENCES "child"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "home_task" ADD CONSTRAINT "home_task_childId_fkey" FOREIGN KEY ("childId") REFERENCES "child"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "home_task_log" ADD CONSTRAINT "home_task_log_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "home_task"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "data_request" ADD CONSTRAINT "data_request_childId_fkey" FOREIGN KEY ("childId") REFERENCES "child"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff_invite" ADD CONSTRAINT "staff_invite_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plan_request" ADD CONSTRAINT "plan_request_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "org_exercise_setting" ADD CONSTRAINT "org_exercise_setting_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
