import React from 'react';
import { useSchedule } from '../context/ScheduleContext';

export function ScheduleSyncNotice() {
  const { hasPendingScheduleChanges, isSavingSchedule, scheduleSyncError, retryScheduleSync } = useSchedule();
  if (!hasPendingScheduleChanges) return null;

  return (
    <div role="status" className="no-print mx-3 my-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-100">
      <span>
        {isSavingSchedule
          ? 'Sincronizando alterações da escala…'
          : scheduleSyncError || 'Alterações salvas neste navegador. Sincronização pendente.'}
      </span>
      <button
        type="button"
        onClick={retryScheduleSync}
        disabled={isSavingSchedule}
        className="shrink-0 rounded-lg border border-amber-300/30 px-3 py-1.5 font-semibold hover:bg-amber-400/10 disabled:opacity-50"
      >
        Tentar sincronizar
      </button>
    </div>
  );
}
