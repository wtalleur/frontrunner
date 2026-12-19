-- AlterTable
ALTER TABLE "signal_events" ADD COLUMN     "state" TEXT,
ADD COLUMN     "zip" TEXT,
ALTER COLUMN "footprint" DROP NOT NULL;

-- CreateIndex
CREATE INDEX "signal_events_signal_state_expires_idx" ON "signal_events"("signal", "state", "expires_at");
