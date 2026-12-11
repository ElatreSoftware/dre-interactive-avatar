-- AlterTable
ALTER TABLE "LibraryUser" ADD COLUMN "aliases" TEXT[] DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "LibraryUser" ADD COLUMN "previousLoginAt" TIMESTAMP(3);
