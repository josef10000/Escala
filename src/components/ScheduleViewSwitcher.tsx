import React from 'react';
import { CalendarDays, Users } from 'lucide-react';

interface ScheduleViewSwitcherProps {
  isPersonal: boolean;
  isGeneral: boolean;
  onShowTeam: () => void;
  onShowMine: () => void;
  children?: React.ReactNode;
}

export function ScheduleViewSwitcher({ isPersonal, isGeneral, onShowTeam, onShowMine, children }: ScheduleViewSwitcherProps) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <div role="group" aria-label="Visualização da escala" className="inline-flex gap-1">
        <button
          type="button"
          aria-pressed={isGeneral}
          onClick={onShowTeam}
          className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${isGeneral ? 'bg-[#00d2d3]/15 text-[#00d2d3]' : 'text-zinc-400 hover:text-white hover:bg-white/5'}`}
        >
          <Users className="h-4 w-4" />
          Visão geral
        </button>
        <button
          type="button"
          aria-pressed={isPersonal}
          onClick={onShowMine}
          className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${isPersonal ? 'bg-[#00d2d3]/15 text-[#00d2d3]' : 'text-zinc-400 hover:text-white hover:bg-white/5'}`}
        >
          <CalendarDays className="h-4 w-4" />
          Meu mês
        </button>
      </div>
      {children}
    </div>
  );
}
