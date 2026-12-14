import {PJPanel} from '../PJPanel';
import { ScheduleInsights } from '../ScheduleInsights';
import { monthKey, eligible } from '../../utils/duty';
import { journal } from '../../lib/journal';
import { useScheduleCellChangeTooltip } from '../ScheduleCellChangeTooltip';
import { scheduleCellKey, describeScheduleChange } from '../../utils/scheduleCellChanges';
import { getMonthlyScheduleProviders } from '../../utils/providerVisibility';
import React, { useState, useRef, useEffect } from 'react';
import { useSchedule } from '../../context/ScheduleContext';
import { getMonthDaysArray, MONTH_NAMES_PT, DAYS_SHORT_PT } from '../../utils/dateUtils';
import { getHolidayInfo } from '../../utils/holidaysBR';
import {
  Plus,
  Trash2,
  Edit2,
  Check,
  X,
  Printer,
  Maximize2,
  Minimize2,
  Home,
  Building2,
  Users,
  Palmtree,
  Zap,
  Keyboard,
  ShieldAlert,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Search,
  CheckCircle2,
  Download,
  HelpCircle,
  ArrowLeftRight,
  Activity,
  ShieldCheck,
  CalendarDays,
  ListFilter,
  Coins,
  Sparkles,
  SlidersHorizontal,
  ChevronDown,
} from 'lucide-react';
import { Provider, WorkModality, WorkRegime } from '../../types';
import { AbsenceBatchModal } from '../modals/AbsenceBatchModal';
import { QuickSwapModal } from '../modals/QuickSwapModal';
import { MonthTurnComparisonModal } from '../modals/MonthTurnComparisonModal';
import { WeekendScheduleView } from './WeekendScheduleView';

interface EscalaGridViewProps {
  viewSwitcher?: React.ReactNode;
  onAddProvider?: () => void;
  onOpenCollaboratorAuth?: (provider: Provider) => void;
  onOpenPrintModal?: () => void;
  onOpenMarketplace?: () => void;
  onOpenSellModal?: (date?: string, providerId?: string) => void;
  onOpenLeaderAuth?: () => void;
}

export const EscalaGridView: React.FC<EscalaGridViewProps> = ({
  viewSwitcher,
  onAddProvider,
  onOpenCollaboratorAuth,
  onOpenPrintModal,
  onOpenMarketplace,
  onOpenSellModal,
  onOpenLeaderAuth,
}) => {
  const {
    currentYear,
    currentMonthIndex,
    goToPreviousMonth,
    goToNextMonth,
    goToToday,
    providers: allProviders,
    assignments,
    cellChanges,
    swapRequests,
    shiftSaleOffers,
    addAssignment,
    updateAssignment,
    deleteAssignment,
    role,
    activeProviderId,
    setActiveProviderId,
    updateProvider,
    deleteProvider,
    addProvider,
    setViewMode,
    authenticatedProviderId,
    isLeaderAuthenticated,
    clonePreviousMonthSchedule,
    applyTeamGroupsSchedule,
    activeRegime,
    setActiveRegime,
    filters,
    setFilters, publishedMonths, undoEdit,
  } = useSchedule();
  const changeTooltip = useScheduleCellChangeTooltip();

  const providers = getMonthlyScheduleProviders(allProviders, currentYear, currentMonthIndex);

  // Modals state
  const [absenceModalOpen, setAbsenceModalOpen] = useState(false);
  const [absenceModalProvId, setAbsenceModalProvId] = useState<string | undefined>(undefined);
  const [quickSwapOpen, setQuickSwapOpen] = useState(false);
  const [isComparisonModalOpen, setIsComparisonModalOpen] = useState(false);
  const [toastNotification, setToastNotification] = useState<string | null>(null);
  const [confirmDeleteProvId, setConfirmDeleteProvId] = useState<string | null>(null);

  // Quinzena filter: 'all' | 'q1' (1-15) | 'q2' (16-31)
  const [quinzenaView, setQuinzenaView] = useState<'all' | 'q1' | 'q2'>('all');

  // Selected cell for keyboard navigation
  const [selectedCell, setSelectedCell] = useState<{ providerId: string; dayNumber: number } | null>(null);

  // Cell note & shift picker modal
  const [activeCellEdit, setActiveCellEdit] = useState<{
    providerId: string;
    providerName: string;
    dateStr: string;
    dayNumber: number;
    shiftId?: string;
    currentCode: string;
    workModality: WorkModality;
    notes?: string;
  } | null>(null);

  const [noteInput, setNoteInput] = useState('');
  const [modalityInput, setModalityInput] = useState<WorkModality>('presencial');

  // Inline editing state for Provider Name, Entry, Exit
  const [editingProviderId, setEditingProviderId] = useState<string | null>(null);
  const [editingField, setEditingField] = useState<'name' | 'entry' | 'exit' | null>(null);
  const [editValue, setEditValue] = useState<string>('');
  const editInputRef = useRef<HTMLInputElement>(null);

  // Quick Add Provider row state
  const [isAddingNewRow, setIsAddingNewRow] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEntry, setNewEntry] = useState('07h00');
  const [newExit, setNewExit] = useState('19h00');

  // Row density: 'spacious' (Amplo) or 'compact' (Compacto)
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [rowDensity, setRowDensity] = useState<'spacious' | 'compact'>(()=>localStorage.getItem('escala.density')==='compact'?'compact':'spacious');
  useEffect(()=>localStorage.setItem('escala.density',rowDensity),[rowDensity]);
  const locked=publishedMonths['closed-'+monthKey(currentYear,currentMonthIndex)];
  const touch=useRef<number|null>(null);
  const cancelTouch=()=>{if(touch.current!==null) window.clearTimeout(touch.current);};
  useEffect(()=>cancelTouch,[]);
  const cells=React.useMemo(()=>{
    const index=new Map<string,typeof assignments[number]>();
    for(const a of assignments) if(a.providerId) index.set(scheduleCellKey(a.providerId,a.date),a);
    return index;
  },[assignments]);

  const sales=React.useMemo(()=>new Map(shiftSaleOffers.filter(o=>o.status==='available').map(o=>[o.shiftAssignmentId,o])),[shiftSaleOffers]);
  const getInitials = (name: string) => {
    const parts = name.trim().split(/\s+/);
    if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  };

  // Filter providers by active regime (12x36 vs 5x2)
  const regimeProviders = providers.filter(p => (p.regime || '12x36') === activeRegime);

  const displayedProviders = regimeProviders.filter(prov => {
    if (filters.providerId !== 'all' && prov.id !== filters.providerId) return false;
    if (activeRegime==='12x36' && filters.teamGroup && filters.teamGroup !== 'all' && (prov.teamGroup || 'turma_a') !== filters.teamGroup) return false;
    if (filters.searchQuery) {
      const q = filters.searchQuery.toLowerCase();
      return prov.name.toLowerCase().includes(q) || prov.role.toLowerCase().includes(q);
    }
    return true;
  });

  const allDays = getMonthDaysArray(currentYear, currentMonthIndex);
  const days = allDays.filter(d => {
    if (quinzenaView === 'q1') return d.dayNumber <= 15;
    if (quinzenaView === 'q2') return d.dayNumber >= 16;
    return true;
  });

  const monthName = MONTH_NAMES_PT[currentMonthIndex];

  // Active / Highlighted user (only if explicitly authenticated/active)
  const activeUserProvId = authenticatedProviderId || activeProviderId;
  const spotlightProvider = activeUserProvId ? providers.find(p => p.id === activeUserProvId) || null : null;

  // Calculate REAL stats for spotlight provider
  const spotlightShifts = assignments.filter(a => {
    const [y, m] = a.date.split('-').map(Number);
    return a.providerId === spotlightProvider?.id && y === currentYear && m === currentMonthIndex + 1;
  });
  const spotlightPlantõesCount = spotlightShifts.filter(s => s.shiftTypeId === 'st-t').length;
  const spotlightFolgasCount = Math.max(0, allDays.length - spotlightPlantõesCount);
  const spotlightHours = spotlightPlantõesCount * (spotlightProvider?.regime === '5x2' ? 8 : 12);

  // Today / Reference calculations (100% REAL)
  const today = new Date();
  const isCurrentViewingMonth = today.getFullYear() === currentYear && today.getMonth() === currentMonthIndex;
  const todayDayNumber = isCurrentViewingMonth ? today.getDate() : 1;
  const todayDateStr = `${currentYear}-${String(currentMonthIndex + 1).padStart(2, '0')}-${String(todayDayNumber).padStart(2, '0')}`;

  const workersOn=(date:string)=>regimeProviders.filter(p=>cells.get(scheduleCellKey(p.id,date))?.shiftTypeId==='st-t').length;
  const todayWorkersCount=workersOn(todayDateStr);
  const todayOffCount = regimeProviders.filter(p=>cells.get(scheduleCellKey(p.id,todayDateStr))?.shiftTypeId==='st-d').length;

  // Average shifts per provider
  const totalTAssignments = assignments.filter(a => {
    const [y, m] = a.date.split('-').map(Number);
    return y === currentYear && m === currentMonthIndex + 1 && a.shiftTypeId === 'st-t' && regimeProviders.some(p => p.id === a.providerId);
  }).length;
  const avgShifts = regimeProviders.length > 0 ? (totalTAssignments / regimeProviders.length).toFixed(1) : '0.0';
  const avgHours = (parseFloat(avgShifts) * (activeRegime === '5x2' ? 8 : 12)).toFixed(0);

  // Check if current month is populated for this regime
  const currentMonthAssignments = assignments.filter(a => {
    const [y, m] = a.date.split('-').map(Number);
    return y === currentYear && m === currentMonthIndex + 1;
  });
  const currentRegimeAssignments = currentMonthAssignments.filter(a => {
    const prov = providers.find(p => p.id === a.providerId);
    return (prov?.regime || '12x36') === activeRegime;
  });
  const isCurrentMonthEmpty = currentRegimeAssignments.length === 0;

  let prevMonthIdx = currentMonthIndex - 1;
  let prevYr = currentYear;
  if (prevMonthIdx < 0) {
    prevMonthIdx = 11;
    prevYr--;
  }
  const prevMonthName = MONTH_NAMES_PT[prevMonthIdx];



  useEffect(() => {
    if (editingField && editInputRef.current) {
      editInputRef.current.focus();
      editInputRef.current.select();
    }
  }, [editingField]);

  // Keyboard navigation & hotkeys (T, D, H, Delete, Arrows)
  useEffect(() => {
    if (!isLeaderAuthenticated || locked || role !== 'supervisor') return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)) {
        return;
      }
      if (activeCellEdit || isAddingNewRow || editingField) return;
      if ((e.ctrlKey || e.metaKey) && ['z','y'].includes(e.key.toLowerCase())) {
        e.preventDefault(); undoEdit(e.key.toLowerCase()==='y'||e.shiftKey); return;
      }
      if (!selectedCell) return;

      const currentProvIdx = displayedProviders.findIndex(p => p.id === selectedCell.providerId);
      if (currentProvIdx === -1) return;

      const provider = displayedProviders[currentProvIdx];
      const day = days.find(d => d.dayNumber === selectedCell.dayNumber);
      if (!day) return;

      const key = e.key.toUpperCase();

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        const nextDay = Math.min(days[days.length - 1].dayNumber, selectedCell.dayNumber + 1);
        setSelectedCell({ providerId: selectedCell.providerId, dayNumber: nextDay });
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        const prevDay = Math.max(days[0].dayNumber, selectedCell.dayNumber - 1);
        setSelectedCell({ providerId: selectedCell.providerId, dayNumber: prevDay });
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        const nextProv = displayedProviders[Math.min(displayedProviders.length - 1, currentProvIdx + 1)];
        if (nextProv) setSelectedCell({ providerId: nextProv.id, dayNumber: selectedCell.dayNumber });
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        const prevProv = displayedProviders[Math.max(0, currentProvIdx - 1)];
        if (prevProv) setSelectedCell({ providerId: prevProv.id, dayNumber: selectedCell.dayNumber });
      } else if (key === 'T') {
        e.preventDefault();
        const existing = getShiftForProviderAndDate(provider.id, day.dateStr);
        if (existing) {
          updateAssignment(existing.id, { shiftTypeId: 'st-t', workModality: 'presencial' });
        } else {
          addAssignment({
            date: day.dateStr,
            shiftTypeId: 'st-t',
            departmentId: 'dept-1',
            providerId: provider.id,
            status: 'confirmed',
            workModality: 'presencial',
            acknowledgedByProvider: true,
          });
        }
      } else if (key === 'H') {
        e.preventDefault();
        const existing = getShiftForProviderAndDate(provider.id, day.dateStr);
        if (existing) {
          updateAssignment(existing.id, { shiftTypeId: 'st-t', workModality: 'home_office' });
        } else {
          addAssignment({
            date: day.dateStr,
            shiftTypeId: 'st-t',
            departmentId: 'dept-1',
            providerId: provider.id,
            status: 'confirmed',
            workModality: 'home_office',
            acknowledgedByProvider: true,
          });
        }
      } else if (key === 'D') {
        e.preventDefault();
        const existing = getShiftForProviderAndDate(provider.id, day.dateStr);
        if (existing) {
          updateAssignment(existing.id, { shiftTypeId: 'st-d' });
        } else {
          addAssignment({
            date: day.dateStr,
            shiftTypeId: 'st-d',
            departmentId: 'dept-1',
            providerId: provider.id,
            status: 'confirmed',
            acknowledgedByProvider: true,
          });
        }
      } else if (e.key === 'Delete' || e.key === 'Backspace' || key === '-') {
        e.preventDefault();
        const existing = getShiftForProviderAndDate(provider.id, day.dateStr);
        if (existing) {
          deleteAssignment(existing.id);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedCell, displayedProviders, days, activeCellEdit, isAddingNewRow, editingField, role, locked, undoEdit]);

  const getShiftForProviderAndDate = (providerId: string, dateStr: string) => {
    return cells.get(scheduleCellKey(providerId,dateStr));
  };

  const handleCellClick = (provider: Provider, dateStr: string) => {
    if (!isLeaderAuthenticated || locked || role !== 'supervisor') return;

    const existingShift = getShiftForProviderAndDate(provider.id, dateStr);

    if (!existingShift) {
      addAssignment({
        date: dateStr,
        shiftTypeId: 'st-t',
        departmentId: 'dept-1',
        providerId: provider.id,
        status: 'confirmed',
        acknowledgedByProvider: true,
      });
    } else if (existingShift.shiftTypeId === 'st-t') {
      updateAssignment(existingShift.id, {
        shiftTypeId: 'st-d',
      });
    } else {
      deleteAssignment(existingShift.id);
    }
  };

  const handleOpenCellEditor = (e: React.SyntheticEvent, provider: Provider, dateStr: string, dayNumber: number) => {
    e.preventDefault();
    if(!isLeaderAuthenticated || locked) return;
    e.stopPropagation();
    const existing = getShiftForProviderAndDate(provider.id, dateStr);
    if(existing && sales.has(existing.id)) return onOpenMarketplace?.();
    const code = existing ? (existing.shiftTypeId === 'st-d' ? 'D' : 'T') : '-';
    const modality: WorkModality = existing?.workModality || 'presencial';

    setActiveCellEdit({
      providerId: provider.id,
      providerName: provider.name,
      dateStr,
      dayNumber,
      shiftId: existing?.id,
      currentCode: code,
      workModality: modality,
      notes: existing?.notes || '',
    });
    setNoteInput(existing?.notes || '');
    setModalityInput(modality);
  };

  const handleSaveModal = () => {
    if (!activeCellEdit || !isLeaderAuthenticated || locked) return;
    const { providerId, dateStr, shiftId, currentCode } = activeCellEdit;

    if (currentCode === '-') {
      if (shiftId) deleteAssignment(shiftId);
    } else {
      const shiftTypeId = currentCode === 'D' ? 'st-d' : 'st-t';
      if (shiftId) {
        updateAssignment(shiftId, {
          shiftTypeId,
          workModality: modalityInput,
          notes: noteInput.trim() || undefined,
        });
      } else {
        addAssignment({
          date: dateStr,
          shiftTypeId,
          departmentId: 'dept-1',
          providerId,
          status: 'confirmed',
          workModality: modalityInput,
          notes: noteInput.trim() || undefined,
          acknowledgedByProvider: true,
        });
      }
    }
    setActiveCellEdit(null);
  };

  const handleSelectCodeInModal = (code: string) => {
    if (!activeCellEdit || !isLeaderAuthenticated || locked) return;
    setActiveCellEdit(prev => (prev ? { ...prev, currentCode: code } : null));
  };

  const handleExportCSV = () => {
    const headers = ['Colaborador', 'Regime', 'Entrada', 'Saida', ...days.map(d => `${d.dayNumber}/${currentMonthIndex + 1}`)];
    const rows = displayedProviders.map(p => {
      const dayValues = days.map(d => {
        const s = getShiftForProviderAndDate(p.id, d.dateStr);
        if (!s) return '-';
        if (s.shiftTypeId === 'st-d') return 'D';
        if (s.workModality === 'home_office') return 'HO';
        return 'T';
      });
      return [
        `"${p.name}"`,
        p.regime || '12x36',
        p.entryTime || '07h00',
        p.exitTime || '19h00',
        ...dayValues
      ].join(',');
    });

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `escala_${monthName.toLowerCase()}_${currentYear}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-4 max-w-[1680px] mx-auto animate-in fade-in duration-200">
      
      {/* Title, current status and view selection share one header. */}
      <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">Quadro Geral de Escalas</h1>
          <p className="mt-1 text-xs text-zinc-400">
            {isCurrentViewingMonth ? (
              <>
                Hoje, {today.getDate()}/{String(currentMonthIndex + 1).padStart(2, '0')}
                <span className="mx-2 text-zinc-600">·</span>
                <span className="text-[#00d2d3]">{todayWorkersCount} escalados</span>
                <span className="mx-2 text-zinc-600">·</span>
                {todayOffCount} de folga · {regimeProviders.length-todayWorkersCount-todayOffCount} sem escala
              </>
            ) : 'Consulte e organize a escala da equipe'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">{viewSwitcher}<PJPanel/><ScheduleInsights/></div>
      </header>

      {/* One control row scrolls horizontally on smaller screens. The menu stays accessible. */}
      <section aria-label="Filtros da escala" className="flex flex-wrap items-center gap-1 rounded-xl bg-[#14171f] border border-white/[.08] px-1 py-1.5 sm:gap-2 sm:px-3">
          <div className="flex items-center gap-0 sm:gap-1">
            <button type="button" onClick={goToPreviousMonth} title="Mês Anterior" aria-label="Mês anterior" className="rounded-lg p-2 text-zinc-400 hover:bg-white/5 hover:text-white">
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="sm:min-w-[130px] text-center text-xs sm:text-sm font-semibold text-white">{monthName} {currentYear}</span>
            <button type="button" onClick={goToNextMonth} title="Próximo Mês" aria-label="Próximo mês" className="rounded-lg p-2 text-zinc-400 hover:bg-white/5 hover:text-white">
              <ChevronRight className="h-4 w-4" />
            </button>
            <button type="button" onClick={goToToday} className="rounded-lg px-1.5 sm:px-2.5 py-2 text-xs text-zinc-300 hover:bg-white/5 hover:text-white">Hoje</button>
          </div>
          <button type="button" aria-expanded={filtersOpen} aria-controls="schedule-options" aria-label="Filtros da escala"
            onClick={() => setFiltersOpen(open => !open)}
            className="ml-auto flex items-center gap-2 rounded-lg px-2 py-2 text-xs font-medium text-zinc-300 aria-expanded:bg-cyan-400/10 aria-expanded:text-cyan-300 xl:hidden">
            <ListFilter size={18} /><span className="hidden sm:inline">Filtros</span>
            {(filters.searchQuery || activeRegime !== '12x36' || filters.teamGroup && filters.teamGroup !== 'all') &&
              <span className="h-2 w-2 rounded-full bg-cyan-300" />}
          </button>
          <div id="schedule-options" className={`order-last w-full flex-wrap items-center gap-2 border-t border-white/10 pt-2 xl:order-none xl:w-auto xl:flex-1 xl:border-0 xl:pt-0 xl:flex ${filtersOpen ? 'flex' : 'hidden'}`}>
          <div role="group" aria-label="Regime da escala" className="flex shrink-0 items-center gap-1 text-xs font-semibold">
            {([{ id: '12x36', label: '12×36' }, { id: '5x2', label: '5×2' }, { id: 'weekend', label: 'Fim de Semana' }] as const).map(regime => (
              <button key={regime.id} type="button" aria-pressed={activeRegime === regime.id} onClick={() => setActiveRegime(regime.id)} className={`rounded-lg px-3 py-2 transition-colors ${activeRegime === regime.id ? 'bg-[#00d2d3]/15 text-[#00d2d3]' : 'text-zinc-400 hover:bg-white/5 hover:text-white'}`}>
                {regime.label}
              </button>
            ))}
          </div>
          {activeRegime === '12x36' && (
            <div role="group" aria-label="Turma da escala" className="flex items-center gap-1 text-xs">
              {([{ id: 'all', label: 'Todas' }, { id: 'turma_a', label: 'Turma A' }, { id: 'turma_b', label: 'Turma B' }] as const).map(team => (
                <button key={team.id} type="button" aria-pressed={(filters.teamGroup || 'all') === team.id} onClick={() => setFilters(f => ({ ...f, teamGroup: team.id }))} className={`rounded-lg px-2.5 py-2 transition-colors ${(filters.teamGroup || 'all') === team.id ? 'bg-white/[0.08] font-semibold text-white' : 'text-zinc-400 hover:bg-white/5 hover:text-white'}`}>
                  {team.label}
                </button>
              ))}
            </div>
          )}
            {activeRegime !== 'weekend' ? (
              <div className="relative w-full sm:ml-auto sm:w-52 shrink-0">
                <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
                <input type="search" aria-label="Buscar colaborador ou função" value={filters.searchQuery} onChange={e => setFilters(f => ({ ...f, searchQuery: e.target.value }))} placeholder="Buscar na escala" className="w-full rounded-lg bg-white/[0.04] py-2 pl-7 pr-7 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:ring-1 focus:ring-[#00d2d3]/60" />
                {filters.searchQuery && <button type="button" aria-label="Limpar busca" onClick={() => setFilters(f => ({ ...f, searchQuery: '' }))} className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white"><X className="h-3.5 w-3.5" /></button>}
              </div>
            ) : <span className="py-2 text-xs text-zinc-500">Visualizando sábados e domingos</span>}
          </div>
        {activeRegime !== 'weekend' && (
              <details className="relative shrink-0 text-xs" onKeyDown={event => { if (event.key === 'Escape') event.currentTarget.open = false; }}>
                <summary className="flex cursor-pointer list-none items-center gap-2 rounded-lg px-1.5 sm:px-2.5 py-2 text-zinc-300 hover:bg-white/5 hover:text-white [&::-webkit-details-marker]:hidden">
                  <SlidersHorizontal className="h-3.5 w-3.5" /> <span className="sr-only sm:not-sr-only">Visualização</span> <ChevronDown className="hidden sm:block h-3 w-3" />
                </summary>
                <div className="absolute right-0 top-full z-40 mt-2 w-52 rounded-xl border border-white/10 bg-[#191c24] p-2 shadow-xl">
                  <p className="px-2 py-1 text-[10px] uppercase tracking-wider text-zinc-500">Altura das linhas</p>
                  <div role="group" aria-label="Densidade da escala">
                    {([{ id: 'spacious', label: 'Amplo', icon: Maximize2 }, { id: 'compact', label: 'Compacto', icon: Minimize2 }] as const).map(density => (
                      <button key={density.id} type="button" aria-pressed={rowDensity === density.id} onClick={() => setRowDensity(density.id)} className={`flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left ${rowDensity === density.id ? 'bg-[#00d2d3]/10 text-[#00d2d3]' : 'text-zinc-300 hover:bg-white/5'}`}>
                        <density.icon className="h-3.5 w-3.5" /> {density.label} {rowDensity === density.id && <Check className="ml-auto h-3.5 w-3.5" />}
                      </button>
                    ))}
                  </div>
                  <button type="button" onClick={() => onOpenPrintModal ? onOpenPrintModal() : window.print()} className="mt-2 flex w-full items-center gap-2 border-t border-white/10 px-2 py-2 text-zinc-300 hover:text-white"><Printer className="h-3.5 w-3.5" /> Imprimir / PDF</button>
                </div>
              </details>
        )}
      </section>

      {!isLeaderAuthenticated && publishedMonths[monthKey(currentYear,currentMonthIndex)]===false ?
        <p className="p-4 text-sm text-zinc-400">A escala deste mês ainda está em rascunho.</p> :
      activeRegime === 'weekend' ? (
        <WeekendScheduleView onOpenLeaderAuth={onOpenLeaderAuth} />
      ) : (
        <>
          {/* Essential states remain visible. Secondary states are available on demand. */}
          <div className="flex flex-wrap items-center gap-x-2 sm:gap-x-4 gap-y-1 px-1 text-[11px] text-zinc-400">
            <span className="flex items-center gap-1.5"><span className="flex h-4 w-4 items-center justify-center rounded bg-[#00d2d3] text-[10px] font-bold text-[#003731]">T</span>Trabalho</span>
            <span className="flex items-center gap-1.5"><span className="flex h-4 w-4 items-center justify-center rounded bg-zinc-800 text-[10px] font-bold text-zinc-400">D</span>Folga</span>
            <span className="flex items-center gap-1.5"><span className="flex h-4 w-4 items-center justify-center rounded bg-[#1A1D24] text-zinc-500">-</span>Sem escala</span>
            <details className="relative" onKeyDown={event => { if (event.key === 'Escape') event.currentTarget.open = false; }}>
              <summary className="flex cursor-pointer list-none items-center gap-1 py-1 text-zinc-400 hover:text-white [&::-webkit-details-marker]:hidden">Ver legenda <ChevronDown className="h-3 w-3" /></summary>
              <div className="absolute left-0 top-full z-40 mt-1 w-52 space-y-3 rounded-xl border border-white/10 bg-[#191c24] p-3 shadow-xl">
                <p>Os horários de trabalho aparecem no cadastro de cada colaborador.</p>
                <div className="flex items-center gap-2"><span className="rounded bg-[#571bc1] px-1.5 py-0.5 font-bold text-purple-100">HO</span>Home Office</div>
                <button type="button" onClick={() => onOpenMarketplace?.()} className="flex items-center gap-2 text-zinc-300 hover:text-white"><Coins className="h-4 w-4 text-amber-300" />Plantão à venda</button>
                {isCurrentViewingMonth && <p className="text-[#00d2d3]">O dia de hoje ({today.getDate()}) está destacado na tabela.</p>}
              </div>
            </details>
          </div>

      {/* Toast Notification */}
      {toastNotification && (
        <div className="p-3 bg-[#00d2d3]/15 border border-[#00d2d3]/30 text-[#00d2d3] rounded-xl text-xs flex items-center justify-between animate-in fade-in">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#00d2d3]" />
            <span>{toastNotification}</span>
          </div>
          <button onClick={() => setToastNotification(null)} className="text-zinc-400 hover:text-white">×</button>
        </div>
      )}

      {/* Proactive Smart Continuity Banner (Shown when month is unpopulated) */}
      {isCurrentMonthEmpty && (
        <div className="bg-gradient-to-r from-[#12141A] via-[#161a22] to-[#12141A] border border-[#00d2d3]/30 rounded-2xl p-4 sm:p-5 shadow-lg relative overflow-hidden">
          <div className="absolute -top-12 -right-12 w-36 h-36 bg-[#00d2d3]/10 rounded-full blur-2xl pointer-events-none" />
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10">
            <div className="flex items-start sm:items-center gap-3.5">
              <div className="w-10 h-10 rounded-2xl bg-[#00d2d3]/20 border border-[#00d2d3]/40 text-[#00d2d3] flex items-center justify-center shrink-0 shadow-sm">
                <Sparkles className="w-5 h-5 text-[#00d2d3]" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-sm sm:text-base font-bold text-white tracking-tight">
                    Escala de {monthName} de {currentYear} ainda não preenchida
                  </h3>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#00d2d3]/15 text-[#00d2d3] border border-[#00d2d3]/30">
                    Continuidade Inteligente
                  </span>
                </div>
                <p className="text-xs text-zinc-400 mt-1 max-w-2xl leading-relaxed">
                  Deseja projetar a escala a partir do fechamento de <strong className="text-white">{prevMonthName} {prevYr}</strong>? O sistema calcula o descanso de 36h da virada para garantir que quem plantonou no último dia folgue no dia 1º, evitando plantões consecutivos.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 self-start md:self-center shrink-0 flex-wrap">
              <button
                onClick={() => setIsComparisonModalOpen(true)}
                className="px-3.5 py-2 bg-[#1A1D24] hover:bg-[#252830] text-zinc-200 border border-white/[0.08] rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5"
              >
                <Activity className="w-3.5 h-3.5 text-[#00d2d3]" />
                <span>Comparar Virada (Auditoria 36h)</span>
              </button>

              {isLeaderAuthenticated ? (
                <button
                  onClick={() => {
                    const count = clonePreviousMonthSchedule(currentYear, currentMonthIndex, 'continue_12x36');
                    setToastNotification(`${count} plantões e folgas projetados com descanso de 36h respeitado!`);
                    setTimeout(() => setToastNotification(null), 4000);
                  }}
                  className="px-4 py-2 bg-[#00d2d3] hover:bg-[#57f1db] text-[#003731] font-black rounded-xl text-xs transition-all shadow-sm flex items-center gap-1.5 cursor-pointer active:scale-98"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#003731]" />
                  <span>Projetar em 1 Clique</span>
                </button>
              ) : (
                <button
                  onClick={onOpenLeaderAuth}
                  className="px-4 py-2 bg-[#1A1D24] hover:bg-[#252830] text-amber-300 border border-amber-500/30 font-bold rounded-xl text-xs transition-all flex items-center gap-1.5 cursor-pointer"
                  title="Desbloquear como Líder"
                >
                  <span>🔒 Desbloquear Líder</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 5. ROSTER TABLE */}
      <div className="bg-[#12141A] border border-white/[0.08] rounded-2xl shadow-sm overflow-hidden">
        {/* Table top bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-white/[0.08] bg-[#161820]">
          <div className="text-[11px] font-bold tracking-wider uppercase text-zinc-400">
            {quinzenaView === 'all' ? 'Mês completo' : quinzenaView === 'q1' ? '1ª quinzena' : '2ª quinzena'}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={() => setIsComparisonModalOpen(true)}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white/[0.04] hover:bg-[#00d2d3]/15 text-[#00d2d3] border border-[#00d2d3]/30 text-xs font-bold transition-all cursor-pointer"
              title="Comparar virada de mês com o mês anterior e auditar descanso de 36h"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#00d2d3]" />
              <span>Virada de Mês (36h)</span>
            </button>
            <div className="text-xs text-zinc-400 font-medium">
              {displayedProviders.length} Colaboradores
            </div>
          </div>
        </div>

        {/* Scrollable table container */}
        <div role="region" aria-label="Escala por dia" tabIndex={0} className="schedule-scroll max-h-[70vh] overflow-auto">
          <table className="duty-grid w-full text-left border-separate border-spacing-0 select-none">
            <thead className="sticky top-0 z-30">
              <tr className="border-b border-white/[0.08] text-[11px] font-bold uppercase tracking-wider text-zinc-400 bg-[#161820]">
                {/* Sticky Collaborator column */}
                <th className="sticky left-0 z-20 bg-[#161820] py-3 px-3.5 w-40 min-w-40 max-w-40 md:w-[260px] md:min-w-[260px] md:max-w-[260px] xl:w-[312px] xl:min-w-[312px] xl:max-w-[312px] border-r border-white/[0.08]">
                  Equipe {activeRegime} ({displayedProviders.length})
                </th>
                <th className="py-3 px-2 text-center hidden md:table-cell w-16 text-zinc-400 font-medium border-r border-white/[0.06]">
                  ENTRADA
                </th>
                <th className="py-3 px-2 text-center hidden md:table-cell w-16 text-zinc-400 font-medium border-r border-white/[0.08]">
                  SAÍDA
                </th>

                {/* Day headers */}
                {days.map(d => {
                  const isWeekend = d.dayOfWeek === 0 || d.dayOfWeek === 6;
                  const isDayToday = isCurrentViewingMonth && d.dayNumber === todayDayNumber;
                  const weekDayName = DAYS_SHORT_PT[d.dayOfWeek] || '';
                  const dayWorkersCount=workersOn(d.dateStr);

                  return (
                    <th
                      key={d.dateStr}
                      className={`py-2 px-1 text-center min-w-[40px] transition-colors border-r border-white/[0.04] ${
                        isDayToday
                          ? 'bg-[#00d2d3]/[0.08] text-[#00d2d3]'
                          : isWeekend
                          ? 'text-[#ddb7ff] bg-purple-950/20'
                          : 'text-zinc-400'
                      }`}
                    >
                      <div className="text-sm font-bold">
                        {isDayToday && <span className="inline-block w-1.5 h-1.5 rounded-full bg-[#00d2d3] mr-0.5" />}
                        {d.dayNumber}
                      </div>
                      <div className="text-[10px] font-medium tracking-normal uppercase">
                        {weekDayName}
                      </div>
                      {/* Clean Minimum Coverage Alert */}
                      <div
                        className={`flex items-center gap-0.5 justify-center text-[10px] font-medium mt-0.5 tracking-normal ${
                          dayWorkersCount === 0
                            ? 'text-rose-400 bg-rose-500/15 rounded px-0.5'
                            : dayWorkersCount < 3
                            ? 'text-amber-300'
                            : 'text-zinc-500'
                        }`}
                        title={`${dayWorkersCount} atendente(s) escalado(s) neste dia`}
                      >
                        <Users size={12} aria-hidden />{dayWorkersCount}
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>

            <tbody className="divide-y divide-white/[0.05] text-xs">
              {displayedProviders.map(provider => {
                const isSelected = provider.id === spotlightProvider?.id;
                const loggedInProvId = authenticatedProviderId || activeProviderId;
                const isSelf = loggedInProvId ? provider.id === loggedInProvId : false;
                const canManageThisProvider = isLeaderAuthenticated;

                const provShifts = assignments.filter(a => {
                  const [y, m] = a.date.split('-').map(Number);
                  return a.providerId === provider.id && y === currentYear && m === currentMonthIndex + 1 && a.shiftTypeId === 'st-t';
                });
                const plantõesCount = provShifts.length;
                const hoursCount = plantõesCount * (provider.regime === '5x2' ? 8 : 12);

                return (
                  <tr
                    key={provider.id}
                    className={`transition-colors hover:bg-white/[0.02] ${isSelected ? 'bg-white/[0.015]' : ''}`}
                  >
                    {/* Sticky Collaborator Name & Initials */}
                    <td className={`sticky left-0 z-10 ${isSelf?'bg-[#10282c]':'bg-[#12141A]'} w-40 min-w-40 max-w-40 md:w-[260px] md:min-w-[260px] md:max-w-[260px] xl:w-[312px] xl:min-w-[312px] xl:max-w-[312px] border-r border-white/[0.08] ${rowDensity === 'compact' ? 'py-1 px-2' : 'py-2.5 px-3'}`}>
                      <div className="flex items-center gap-2">
                        <div className={`rounded-xl bg-[#1A1D24] border border-white/[0.08] hidden md:flex items-center justify-center font-bold text-white shrink-0 ${rowDensity === 'compact' ? 'w-6 h-6 text-[10px]' : 'w-8 h-8 text-xs'}`}>
                          {getInitials(provider.name)}
                        </div>
                        <div className="min-w-0 flex-1 flex flex-col items-start md:flex-row md:items-center md:justify-between gap-1 group/prov">
                          <div className="min-w-0 w-full md:w-auto flex-1">
                            <div className="flex flex-wrap md:flex-nowrap items-center gap-1.5">
                              <span title={provider.name} className={`font-semibold text-white md:line-clamp-2 leading-snug ${rowDensity === 'compact' ? 'text-[11px]' : 'text-xs'}`}>
                                {provider.name}
                              </span>
                              {isSelf && (
                                <span className="hidden md:inline px-1.5 py-0.2 rounded-full text-[9px] font-black bg-[#00d2d3] text-[#003731]">
                                  VOCÊ
                                </span>
                              )}
                            </div>
                            <span className="block text-[10px] text-zinc-400 md:hidden">{provider.entryTime || '07h00'} – {provider.exitTime || '19h00'}</span>
                            {rowDensity !== 'compact' && (
                              <div className="flex items-center gap-1 whitespace-nowrap text-[10px] md:text-[11px] text-zinc-400">
                                <span>{plantõesCount} plantões ({hoursCount}h)</span>
                                <span className="text-zinc-600">•</span>
                                <button
                                  onClick={() => {
                                    setActiveProviderId(provider.id);
                                    setViewMode('personal-calendar');
                                  }}
                                  className="text-zinc-400 hover:text-[#00d2d3] transition-colors cursor-pointer"
                                  title="Ver calendário"
                                >
                                  <CalendarDays className="w-3.5 h-3.5 inline" />
                                </button>
                              </div>
                            )}
                          </div>

                          {/* Quick Edit & Delete Buttons - Only visible to Leader or Self */}
                          {canManageThisProvider && (
                            <div className="flex items-center gap-1 opacity-70 group-hover/prov:opacity-100 transition-opacity shrink-0">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setActiveProviderId(provider.id);
                                  if (onAddProvider) onAddProvider();
                                }}
                                className="p-1 rounded text-zinc-400 hover:text-[#00d2d3] hover:bg-white/10 transition-colors cursor-pointer"
                                title={`Editar ${provider.name}`}
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (window.confirm(`Tem certeza que deseja excluir ${provider.name} da escala?`)) {
                                    deleteProvider(provider.id);
                                  }
                                }}
                                className="p-1 rounded text-zinc-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                                title={`Excluir ${provider.name}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </td>

                    {/* Entrada */}
                    <td className={`hidden md:table-cell text-center font-medium border-r border-white/[0.06] text-zinc-400 ${rowDensity === 'compact' ? 'py-1 px-1 text-[10px]' : 'py-2 px-2 text-[11px]'}`}>
                      {provider.entryTime || '07h00'}
                    </td>

                    {/* Saída */}
                    <td className={`hidden md:table-cell text-center font-medium border-r border-white/[0.08] text-zinc-400 ${rowDensity === 'compact' ? 'py-1 px-1 text-[10px]' : 'py-2 px-2 text-[11px]'}`}>
                      {provider.exitTime || '19h00'}
                    </td>

                    {/* Days */}
                    {days.map(d => {
                      const shift = getShiftForProviderAndDate(provider.id, d.dateStr);
                      const cellChange = cellChanges[scheduleCellKey(provider.id, d.dateStr)];
                      const isDayToday = isCurrentViewingMonth && d.dayNumber === todayDayNumber;
                      const isCellSelected = selectedCell?.providerId === provider.id && selectedCell?.dayNumber === d.dayNumber;
                      const saleOffer=shift && sales.has(shift.id) && eligible(shift,swapRequests) ? sales.get(shift.id) : undefined;

                      let code = '-';
                      let chipStyle = 'text-zinc-600';

                      if (shift) {
                        if (shift.shiftTypeId === 'st-d') {
                          code = 'D';
                          chipStyle = 'bg-[#262b37] text-[#cbd2e1] font-semibold';
                        } else if (shift.workModality === 'home_office') {
                          code = 'HO';
                          chipStyle = 'bg-[#6741bb] text-white font-bold';
                        } else {
                          code = 'T';
                          chipStyle = 'bg-[#32d5ce] text-[#062a30] font-bold';
                        }
                      }

                      if (saleOffer && code === 'T') {
                        chipStyle = 'bg-amber-300 text-black font-bold';
                      }

                      return (
                        <td
                          key={d.dateStr}
                          data-schedule-cell={`${provider.id}:${d.dateStr}`}
                          data-has-change={Boolean(cellChange)}
                          aria-label={cellChange ? describeScheduleChange(cellChange) : undefined}
                          onMouseEnter={event => changeTooltip.show(cellChange, event.currentTarget)}
                          onMouseLeave={changeTooltip.hide}
                          onFocus={event => changeTooltip.show(cellChange, event.currentTarget)}
                          onBlur={changeTooltip.hide}
                          onClick={() => {
                            if(activeCellEdit) return;
                            changeTooltip.hide();
                            setSelectedCell({ providerId: provider.id, dayNumber: d.dayNumber });
                            if (saleOffer && onOpenMarketplace) {
                              onOpenMarketplace();
                            } else {
                              handleCellClick(provider, d.dateStr);
                            }
                          }}
                          onTouchStart={e=>{
                            if(!isLeaderAuthenticated || locked) return;
                            cancelTouch();
                            touch.current=window.setTimeout(()=>handleOpenCellEditor(e,provider,d.dateStr,d.dayNumber),550);
                          }}
                          onTouchEnd={cancelTouch} onTouchMove={cancelTouch} onTouchCancel={cancelTouch}
                          onContextMenu={e => handleOpenCellEditor(e, provider, d.dateStr, d.dayNumber)}
                          className={`text-center border-r border-[#1a1c28] cursor-pointer transition-colors hover:bg-white/10 ${
                            rowDensity === 'compact' ? 'py-0.5 px-0.5' : 'py-1.5 px-1'
                          } ${
                            isDayToday ? 'bg-[#00d2d3]/[0.12]' : ''
                          } ${isCellSelected ? 'ring-2 ring-[#00d2d3] ring-inset' : ''}`}
                          title={
                            saleOffer
                              ? `💰 Plantão à venda por ${provider.name}: R$ ${saleOffer.price.toLocaleString('pt-BR')}. Clique para ver no mural!`
                              : undefined
                          }
                        >
                          <div className="flex items-center justify-center relative">
                            {cellChange && <span aria-hidden="true" className="absolute top-0 left-0 w-1 h-1 rounded-full bg-amber-300" />}
                            {code === '-' ? (
                              <span className={`text-zinc-600 font-medium flex items-center justify-center hover:text-zinc-400 ${rowDensity === 'compact' ? 'w-6 h-6 text-[10px]' : 'w-7 h-7 text-xs'}`}>
                                -
                              </span>
                            ) : (
                              <div
                                className={`rounded-lg flex items-center justify-center transition-all duration-150 active:translate-y-[1px] active:shadow-inner relative ${chipStyle} ${
                                  rowDensity === 'compact' ? 'w-6 h-6 text-[10px]' : 'w-7 h-7 text-xs'
                                }`}
                              >
                                {code}
                                {saleOffer && (
                                  <span
                                    className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-amber-300 border border-black shadow-[0_0_8px_#f59e0b] animate-pulse"
                                    title={`À Venda: R$ ${saleOffer.price}`}
                                  />
                                )}
                              </div>
                            )}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Table footer bar: Count, Average, Quinzena toggles, CSV */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 px-2 sm:px-4 py-3 border-t border-white/[0.08] bg-[#161820] text-xs text-zinc-400">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>Exibindo {displayedProviders.length} de {regimeProviders.length} colaboradores</span>
            <span className="text-zinc-600">•</span>
            <span>Média da equipe · <strong className="text-zinc-200">{avgShifts} plantões ({avgHours}h)</strong></span>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-auto">
            {/* Quinzena Buttons */}
            <div className="flex items-center bg-[#12141A] border border-white/[0.08] rounded-xl p-0.5 text-xs font-medium">
              <button
                onClick={() => setQuinzenaView(quinzenaView === 'q1' ? 'all' : 'q1')}
                className={`px-3 py-1 rounded-lg transition-colors cursor-pointer ${
                  quinzenaView === 'q1' ? 'bg-[#292A2F] text-white font-bold' : 'text-zinc-400 hover:text-white'
                }`}
              >
                1ª Quinzena (1-15)
              </button>
              <button
                onClick={() => setQuinzenaView(quinzenaView === 'q2' ? 'all' : 'q2')}
                className={`px-3 py-1 rounded-lg transition-colors cursor-pointer ${
                  quinzenaView === 'q2' ? 'bg-[#292A2F] text-white font-bold' : 'text-zinc-400 hover:text-white'
                }`}
              >
                2ª Quinzena (16-31)
              </button>
            </div>

            {/* Export CSV button */}
            <button
              onClick={handleExportCSV}
              className="p-1.5 bg-[#12141A] hover:bg-[#252830] text-zinc-300 border border-white/[0.08] rounded-xl transition-colors cursor-pointer"
              title="Exportar planilha CSV"
            >
              <Download className="w-4 h-4 text-zinc-400 hover:text-white" />
            </button>
          </div>
        </div>
      </div>
    </>
  )}

      {/* Cell Editor Modal (Right-click or note edit) */}
      {isLeaderAuthenticated && !locked && activeCellEdit && (
        <div
          onClick={() => setActiveCellEdit(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-100 cursor-pointer"
        >
          <div
            onClick={e => e.stopPropagation()}
            className="bg-[#12141A] text-zinc-100 rounded-3xl p-5 border border-white/[0.1] shadow-2xl max-w-sm w-full space-y-4 max-h-[90vh] overflow-auto cursor-default"
          >
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
              <div>
                <h3 className="text-sm font-black text-white">Editar Plantão</h3>
                <p className="text-xs text-zinc-400">
                  {activeCellEdit.providerName} • Dia {activeCellEdit.dayNumber}
                </p>
              </div>
              <button
                onClick={() => setActiveCellEdit(null)}
                className="text-zinc-500 hover:text-white p-1 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Code Selector (T, D, -) */}
            <div>
              <label className="block text-[11px] font-bold text-zinc-400 uppercase tracking-wider mb-2">
                Tipo de Escala:
              </label>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => handleSelectCodeInModal('T')}
                  className={`p-2.5 rounded-xl border text-center font-bold transition-all cursor-pointer ${
                    activeCellEdit.currentCode === 'T'
                      ? 'bg-[#00d2d3] text-[#003731] border-[#00d2d3] font-black shadow-sm'
                      : 'bg-[#1A1D24] text-zinc-400 border-white/[0.06] hover:bg-[#252830]'
                  }`}
                >
                  <div className="text-sm font-black">T</div>
                  <div className="text-[10px]">Trabalha</div>
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectCodeInModal('D')}
                  className={`p-2.5 rounded-xl border text-center font-bold transition-all cursor-pointer ${
                    activeCellEdit.currentCode === 'D'
                      ? 'bg-[#27272a] text-white border-zinc-600 font-black shadow-sm'
                      : 'bg-[#1A1D24] text-zinc-400 border-white/[0.06] hover:bg-[#252830]'
                  }`}
                >
                  <div className="text-sm font-black">D</div>
                  <div className="text-[10px]">Descanso</div>
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectCodeInModal('-')}
                  className={`p-2.5 rounded-xl border text-center font-bold transition-all cursor-pointer ${
                    activeCellEdit.currentCode === '-'
                      ? 'bg-zinc-800 text-white border-zinc-700 shadow-sm'
                      : 'bg-[#1A1D24] text-zinc-500 border-white/[0.06] hover:bg-[#252830]'
                  }`}
                >
                  <div className="text-sm font-black">-</div>
                  <div className="text-[10px]">Sem Escala</div>
                </button>
              </div>
            </div>

            {/* Work Modality Toggle */}
            <div>
              <label className="block text-[11px] font-bold text-zinc-400 uppercase tracking-wider mb-2">
                Modalidade:
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setModalityInput('presencial')}
                  className={`p-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    modalityInput === 'presencial'
                      ? 'bg-[#00d2d3]/15 text-[#00d2d3] border-[#00d2d3]/40'
                      : 'bg-[#1A1D24] text-zinc-400 border-white/[0.06] hover:bg-[#252830]'
                  }`}
                >
                  <Building2 className="w-3.5 h-3.5" />
                  <span>Presencial</span>
                </button>

                <button
                  type="button"
                  onClick={() => setModalityInput('home_office')}
                  className={`p-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    modalityInput === 'home_office'
                      ? 'bg-[#571bc1]/20 text-[#ddb7ff] border-[#571bc1]/60'
                      : 'bg-[#1A1D24] text-zinc-400 border-white/[0.06] hover:bg-[#252830]'
                  }`}
                >
                  <Home className="w-3.5 h-3.5" />
                  <span>Home Office</span>
                </button>
              </div>
            </div>

            {/* Note */}
            <div>
              <label className="block text-[11px] font-bold text-zinc-400 uppercase tracking-wider mb-1">
                Observações:
              </label>
              <textarea
                rows={2}
                value={noteInput}
                onChange={e => setNoteInput(e.target.value)}
                placeholder="Ex: Cobertura especial, plantão acordado..."
                className="w-full px-3 py-2 text-xs bg-[#1A1D24] border border-white/[0.08] rounded-xl text-white placeholder:text-zinc-600 focus:border-[#00d2d3] focus:outline-none transition-colors"
              />
            </div>

            <details className="text-xs text-zinc-300"><summary>Histórico local do dia</summary>
              {Object.entries(journal()).filter(([k])=>k.startsWith(scheduleCellKey(activeCellEdit.providerId,activeCellEdit.dateStr)+'@')).reverse().map(([k,c])=><p className="mt-2 whitespace-pre-line" key={k}>{describeScheduleChange(c)}</p>)}
            </details>
            <div className="flex justify-end gap-2 pt-2 border-t border-white/[0.08]">
              <button
                type="button"
                onClick={() => setActiveCellEdit(null)}
                className="px-3 py-1.5 text-xs text-zinc-400 hover:text-white rounded-xl font-medium cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSaveModal}
                className="px-4 py-1.5 text-xs font-bold text-[#003731] bg-[#00d2d3] hover:bg-[#57f1db] rounded-xl cursor-pointer transition-colors"
              >
                Salvar Alteração
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Swap Modal */}
      <QuickSwapModal
        isOpen={quickSwapOpen}
        onClose={() => setQuickSwapOpen(false)}
      />

      {/* Absence Batch Modal */}
      <AbsenceBatchModal
        isOpen={absenceModalOpen}
        onClose={() => setAbsenceModalOpen(false)}
        defaultProviderId={absenceModalProvId}
      />

      {/* Month Turn Continuity & 36h Rest Comparison Modal */}
      <MonthTurnComparisonModal
        isOpen={isComparisonModalOpen}
        onClose={() => setIsComparisonModalOpen(false)}
        targetYear={currentYear}
        targetMonthIndex={currentMonthIndex}
        onApplySuccess={(count) => {
          setToastNotification(`${count} plantões projetados com sucesso para ${monthName}!`);
          setTimeout(() => setToastNotification(null), 4000);
        }}
      />
      {changeTooltip.tooltip}
    </div>
  );
};
