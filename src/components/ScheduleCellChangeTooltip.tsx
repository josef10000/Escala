import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { ScheduleCellChange } from '../utils/scheduleCellChanges';

export function useScheduleCellChangeTooltip() {
  const [hovered, setHovered] = useState<{
    change: ScheduleCellChange;
    left: number;
    top?: number;
    bottom?: number;
    width: number;
  } | null>(null);

  const hide = () => setHovered(null);

  useEffect(() => {
    const hideOnMove = () => setHovered(null);
    window.addEventListener('scroll', hideOnMove, true);
    window.addEventListener('resize', hideOnMove);
    return () => {
      window.removeEventListener('scroll', hideOnMove, true);
      window.removeEventListener('resize', hideOnMove);
    };
  }, []);

  const show = (change: ScheduleCellChange | undefined, target: HTMLElement) => {
    if (!change) {
      hide();
      return;
    }
    const rect = target.getBoundingClientRect();
    const width = Math.min(360, window.innerWidth - 16);
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
    const position = rect.bottom + 240 > window.innerHeight
      ? { bottom: window.innerHeight - rect.top + 8 }
      : { top: rect.bottom + 8 };
    setHovered({ change, left, width, ...position });
  };

  const tooltip = hovered && createPortal(
    <div
      role="tooltip"
      className="no-print fixed z-[100] pointer-events-none rounded-xl border border-cyan-400/30 bg-[#12151e] p-3 text-left text-xs text-zinc-200 shadow-2xl whitespace-normal break-words max-h-[80vh] overflow-y-auto"
      style={{ left: hovered.left, top: hovered.top, bottom: hovered.bottom, width: hovered.width }}
    >
      <p className="font-bold text-cyan-300 mb-2">Última alteração</p>
      <p><span className="text-zinc-400">Antes · </span>{hovered.change.before}</p>
      <p className="mt-1"><span className="text-zinc-400">Depois · </span>{hovered.change.after}</p>
      <p className="mt-2 border-t border-white/10 pt-2 text-zinc-400">
        {hovered.change.changedBy} · {new Date(hovered.change.changedAt).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })}
      </p>
    </div>,
    document.body,
  );

  return { show, hide, tooltip };
}
