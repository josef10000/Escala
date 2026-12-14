import {pendingOperations,retryOperations} from '../lib/cloudSync';
import React from 'react';
import { useSchedule } from '../context/ScheduleContext';

export function ScheduleSyncNotice() {
  const { resolvePending,isLeaderAuthenticated,hasPendingScheduleChanges, isSavingSchedule, scheduleSyncError, retryScheduleSync } = useSchedule();
  const [queued,setQueued]=React.useState(()=>Object.keys(pendingOperations()).length);
  React.useEffect(()=>{
    const refresh=()=>setQueued(Object.keys(pendingOperations()).length);
    const retry=()=>void retryOperations();
    window.addEventListener('escala:pending',refresh);
    window.addEventListener('storage',refresh);
    window.addEventListener('online',retry);
    retry();
    return ()=>{
      window.removeEventListener('escala:pending',refresh);
      window.removeEventListener('storage',refresh);
      window.removeEventListener('online',retry);
    };
  },[]);
  if (!hasPendingScheduleChanges && !queued) return null;

  return (
    <div role="status" className="no-print mx-3 my-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-100">
      <span>
        {!hasPendingScheduleChanges ? "Dados operacionais aguardando sincronização neste navegador." : isSavingSchedule
          ? 'Sincronizando alterações da escala…'
          : scheduleSyncError || 'Alterações salvas neste navegador. Sincronização pendente.'}
      </span>
      {isLeaderAuthenticated && scheduleSyncError?.includes('mês fechado') &&
        <button onClick={resolvePending} className="underline">Revisar e usar versão do servidor</button>}
      <button
        type="button"
        onClick={()=>{retryScheduleSync(); void retryOperations();}}
        disabled={isSavingSchedule}
        className="shrink-0 rounded-lg border border-amber-300/30 px-3 py-1.5 font-semibold hover:bg-amber-400/10 disabled:opacity-50"
      >
        Tentar sincronizar
      </button>
    </div>
  );
}
