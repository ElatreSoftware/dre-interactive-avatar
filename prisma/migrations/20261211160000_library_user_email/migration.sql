-- AlterTable
ALTER TABLE "LibraryUser" ADD COLUMN "email" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "LibraryUser_email_key" ON "LibraryUser"("email");
