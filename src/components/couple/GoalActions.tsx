'use client';

import { useRouter } from 'next/navigation';
import { Chip } from '@/components/ui/Chip';
import { archiveGoal, redeemGoal } from '@/server/actions/daily-social';

export function GoalActions({ goalId, status }: { goalId: string; status: string }) {
  const router = useRouter();
  return (
    <div className="flex gap-2">
      {status === 'achieved' ? (
        <Chip
          selected
          onClick={() => {
            void redeemGoal(goalId).then(() => router.refresh());
          }}
        >
          Marcar canjeado ✅
        </Chip>
      ) : null}
      {status === 'active' ? (
        <Chip
          onClick={() => {
            void archiveGoal(goalId).then(() => router.refresh());
          }}
        >
          Archivar
        </Chip>
      ) : null}
    </div>
  );
}
