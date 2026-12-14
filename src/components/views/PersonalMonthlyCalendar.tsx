import {PJPanel} from '../PJPanel';
import { getHolidayInfo } from '../../utils/holidaysBR';
import { brDate, monthKey, times, range } from '../../utils/duty';
import React, { useState } from 'react';
import { useSchedule } from '../../context/ScheduleContext';
import { getMonthDaysArray, MONTH_NAMES_PT, DAYS_SHORT_PT } from '../../utils/dateUtils';
import { Provider } from '../../types';
import {
  Calendar as CalendarIcon,
  Clock,
  Printer,
  ArrowLeftRight,
  ShieldCheck,
  Grid,
  List,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Share2,
  Check,
  Building2,
  Home,
  CheckCircle2,
  Moon,
  AlertCircle,
  Coins,
} from 'lucide-react';
import { ShiftSwapModal } from '../modals/ShiftSwapModal';
import { QuickSwapModal } from '../modals/QuickSwapModal';

interface PersonalMonthlyCalendarProps {
  provider: Provider;
  onBackToGrid: () => void;
  onOpenPrintModal?: () => void;
  onOpenMarketplace?: () => void;
  onOpenSellModal?: (date?: string, providerId?: string) => void;
}

export const PersonalMonthlyCalendar: React.FC<PersonalMonthlyCalendarProps> = ({
  provider,
  onBackToGrid,
  onOpenPrintModal,
  onOpenMarketplace,
  onOpenSellModal,
}) => {
  const {
    currentYear,
    currentMonthIndex,
    goToPreviousMonth,
    goToNextMonth,
    goToToday,
    assignments,
    providers,
    setActiveProviderId,
    lastUpdatedAt,
    shiftSaleOffers, publishedMonths, isLeaderAuthenticated,
  } = useSchedule();

  const [isSwapModalOpen, setIsSwapModalOpen] = useState(false);
  const swipe=React.useRef<{x:number;y:number}|null>(null);
  const [viewStyle, setViewStyle] = useState<'grid' | 'list'>('grid');

  const days = getMonthDaysArray(currentYear, currentMonthIndex);
  const monthName = MONTH_NAMES_PT[currentMonthIndex];
  const monthNameUpper = monthName.toUpperCase();

  // Shifts of this provider in current month
  const providerShifts = assignments.filter(a => {
    const [y, m] = a.date.split('-').map(Number);
    return a.providerId === provider.id && y === currentYear && m === currentMonthIndex + 1;
  });

  const getShiftForDate = (dateStr: string) => {
    return providerShifts.find(a => a.date === dateStr);
  };

  const workDaysCount = providerShifts.filter(s => s.shiftTypeId === 'st-t').length;
  const restDaysCount = providerShifts.filter(s=>s.shiftTypeId==='st-d').length;
  const hoDaysCount = providerShifts.filter(s => s.shiftTypeId === 'st-t' && s.workModality === 'home_office').length;
  const presencialDaysCount = Math.max(0, workDaysCount - hoDaysCount);
  const hoursPerShift = provider.regime === '5x2' ? 8 : 12;
  const totalHoursWorked = workDaysCount * hoursPerShift;

  // Real target monthly hours based on regime or assigned shifts
  const targetMonthlyHours = provider.maxMonthlyHours || 0;
  const progressPercent = targetMonthlyHours > 0 ? Math.min(100, Math.round((totalHoursWorked / targetMonthlyHours) * 100)) : 0;
  // Circumference = 2 * PI * 15 ≈ 94.2
  const circleDashOffset = 94.2 - (94.2 * progressPercent) / 100;

  // Calendar calculations: first day of week padding
  const firstDayOfWeek = new Date(currentYear, currentMonthIndex, 1).getDay(); // 0 is Sunday
  
  // Previous month trailing days
  const prevMonthIndex = currentMonthIndex === 0 ? 11 : currentMonthIndex - 1;
  const prevMonthYear = currentMonthIndex === 0 ? currentYear - 1 : currentYear;
  const daysInPrevMonth = new Date(prevMonthYear, prevMonthIndex + 1, 0).getDate();
  const prevMonthDays = Array.from({ length: firstDayOfWeek }).map((_, i) => {
    const dayNum = daysInPrevMonth - firstDayOfWeek + 1 + i;
    return {
      dayNumber: dayNum,
      monthName: MONTH_NAMES_PT[prevMonthIndex],
    };
  });

  // Today reference (100% REAL)
  const today = new Date();
  const isCurrentViewingMonth = today.getFullYear() === currentYear && today.getMonth() === currentMonthIndex;
  const todayDayNumber = today.getDate();
  const todayDateStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(todayDayNumber).padStart(2, '0')}`;

  // Real executed shifts vs remaining
  const executedShifts = providerShifts.filter(s => {
    return s.shiftTypeId === 'st-t' && s.date <= todayDateStr;
  }).length;
  const remainingShifts = Math.max(0, workDaysCount - executedShifts);
  const executedPercent = workDaysCount > 0 ? Math.round((executedShifts / workDaysCount) * 100) : 0;

  // Real next shift calculation
  const futureShifts = providerShifts
    .filter(s => s.shiftTypeId === 'st-t' && s.date >= todayDateStr)
    .sort((a, b) => a.date.localeCompare(b.date));
  const nextShift = futureShifts[0];

  let nextShiftTitle = 'Ciclo Concluído';
  let nextShiftSubtitle = 'Nenhum plantão futuro restante neste mês';
  if (nextShift) {
    const [, , d] = nextShift.date.split('-');
    const nextDayNum = Number(d);
    const diffDays = Math.round((Date.UTC(currentYear, currentMonthIndex, nextDayNum) - Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())) / 86400000);
    const dayLabel = diffDays === 0 ? 'Hoje' : diffDays === 1 ? 'Amanhã' : `Em ${diffDays} dias`;
    nextShiftTitle = `${dayLabel}, ${d}/${String(currentMonthIndex + 1).padStart(2, '0')}`;
    nextShiftSubtitle = `${provider.entryTime || '07:00'} às ${provider.exitTime || '19:00'} • ${nextShift.workModality === 'home_office' ? 'Remoto' : 'Setor Presencial'}`;
  }

  const [start,end]=times(provider);
  const sold=shiftSaleOffers.filter(o=>o.status==='sold' && o.date.startsWith(monthKey(currentYear,currentMonthIndex)));
  const outgoing=sold.filter(o=>o.providerId===provider.id);
  const incoming=sold.filter(o=>o.buyerProviderId===provider.id);
  const balance=incoming.reduce((n,o)=>n+o.price,0)-outgoing.reduce((n,o)=>n+o.price,0);
  const nextRest=providerShifts.filter(a=>a.shiftTypeId==='st-d' && a.date>todayDateStr).sort((a,b)=>a.date.localeCompare(b.date))[0];
  const label=(a?:typeof providerShifts[number])=>!a?'Sem escala':a.shiftTypeId==='st-d'?'Folga':a.shiftTypeId==='st-t'?a.workModality==='home_office'?'Home office':'Trabalho':'Outro';
  // Handle iCal export
  const handleSyncICal = () => {
    const icsContent = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//EscalaPro//Escala//PT',
      ...providerShifts.filter(s => s.shiftTypeId === 'st-t').map(s => {
        const cleanDate = s.date.replace(/-/g, '');
        return [
          'BEGIN:VEVENT',
          `UID:${s.id}@ominihub.hubsymples.com.br`,
          `DTSTAMP:${new Date().toISOString().replace(/[-:]/g,'').slice(0,15)}Z`,
          `DTSTART;TZID=America/Sao_Paulo:${cleanDate}T${start.replace(':','')}00`,
          `DTEND;TZID=America/Sao_Paulo:${end<=start ? new Date(Date.parse(s.date)+86400000).toISOString().slice(0,10).replace(/-/g,'') : cleanDate}T${end.replace(':','')}00`,
          `SUMMARY:Plantão - ${provider.name.replace(/[\r\n,;]/g,' ')}`,
          'STATUS:CONFIRMED',
          'END:VEVENT'
        ].join('\r\n');
      }),
      'END:VCALENDAR'
    ].join('\r\n');

    const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
    const link = document.createElement('a');
    link.href = window.URL.createObjectURL(blob);
    link.setAttribute('download', `escala_${provider.name.split(' ')[0]}_${monthName}.ics`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if(!isLeaderAuthenticated && publishedMonths[monthKey(currentYear,currentMonthIndex)]===false)
    return <div className="flex items-center gap-4 text-sm text-zinc-300">
      <button onClick={goToPreviousMonth}>Anterior</button>
      {monthName} {currentYear} · Escala em rascunho
      <button onClick={goToNextMonth}>Próximo</button>
    </div>;

  return (
    <div className="space-y-4 max-w-7xl mx-auto animate-in fade-in duration-200"
      onTouchStart={e=>{
        const t=e.touches[0];
        swipe.current=e.touches.length===1 && !(e.target as Element).closest('button,input,select,textarea,.fixed')?{x:t.clientX,y:t.clientY}:null;
      }}
      onTouchEnd={e=>{
        if(!swipe.current) return;
        const t=e.changedTouches[0], dx=t.clientX-swipe.current.x;
        if(Math.abs(dx)>90 && Math.abs(t.clientY-swipe.current.y)<40) dx<0?goToNextMonth():goToPreviousMonth();
        swipe.current=null;
      }}>
      
      <PJPanel/>
      <div className="bg-[#12141A] border border-white/[0.08] rounded-2xl p-4 sm:p-5 shadow-sm relative overflow-hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 relative z-10">
          
          {/* Left Title & Breadcrumb */}
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-[11px] font-bold text-zinc-400 tracking-wider uppercase">
              <span>ESCALA {provider.regime || '12x36'}</span>
              <span className="text-zinc-600">•</span>
              <span>{provider.role}</span>
              <span className="text-zinc-600">•</span>
              <span className="text-[#00d2d3] flex items-center gap-1.5 font-semibold">
                <span className="w-1.5 h-1.5 rounded-full bg-[#00d2d3] shadow-[0_0_6px_#00d2d3]" />
                {lastUpdatedAt ? 'Atualização '+new Date(lastUpdatedAt).toLocaleString('pt-BR') : 'Escala local'}
              </span>
            </div>

            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
              <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                Meu Calendário
              </h1>
              <span className="text-base sm:text-lg font-bold text-zinc-400">
                {monthName} de {currentYear}
              </span>
            </div>

            <p className="text-xs text-zinc-400 max-w-2xl">
              {provider.name}
            </p>
          </div>

          {/* Right Action Controls */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Month Navigator */}
            <div className="flex items-center bg-[#1A1D24] border border-white/[0.08] rounded-xl p-0.5">
              <button
                onClick={goToPreviousMonth}
                className="p-1.5 text-zinc-400 hover:text-white hover:bg-white/[0.05] rounded-lg transition-colors cursor-pointer"
                title="Mês Anterior"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <div className="px-3 py-1 flex items-center gap-2 text-xs font-bold text-white tracking-wide">
                <CalendarIcon className="w-3.5 h-3.5 text-[#00d2d3]" />
                <span>{monthNameUpper} {currentYear}</span>
              </div>
              <button
                onClick={goToNextMonth}
                className="p-1.5 text-zinc-400 hover:text-white hover:bg-white/[0.05] rounded-lg transition-colors cursor-pointer"
                title="Próximo Mês"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <button
              onClick={goToToday}
              className="px-3 py-1.5 text-xs font-bold text-zinc-300 bg-[#1A1D24] hover:bg-[#252830] border border-white/[0.08] rounded-xl transition-all cursor-pointer"
            >
              Hoje
            </button>

            {/* View switcher */}
            <div className="flex items-center bg-[#1A1D24] border border-white/[0.08] rounded-xl p-0.5 text-xs">
              <button
                onClick={() => setViewStyle('grid')}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-lg transition-colors cursor-pointer ${
                  viewStyle === 'grid' ? 'bg-[#292A2F] text-white font-bold' : 'text-zinc-400 hover:text-white'
                }`}
              >
                <Grid className="w-3.5 h-3.5 text-[#00d2d3]" />
                <span>Grade Mensal</span>
              </button>
              <button
                onClick={() => setViewStyle('list')}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-lg transition-colors cursor-pointer ${
                  viewStyle === 'list' ? 'bg-[#292A2F] text-white font-bold' : 'text-zinc-400 hover:text-white'
                }`}
              >
                <List className="w-3.5 h-3.5 text-zinc-400" />
                <span>Lista Detalhada</span>
              </button>
            </div>

            {/* Exportar iCal */}
            <button
              onClick={handleSyncICal}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-[#1A1D24] hover:bg-[#252830] text-zinc-200 border border-white/[0.08] rounded-xl text-xs font-bold transition-all cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5 text-zinc-400" />
              <span>Exportar iCal</span>
            </button>

            {/* Vender Plantão */}
            {onOpenSellModal && (
              <button
                onClick={() => onOpenSellModal(undefined, provider.id)}
                className="flex items-center gap-1.5 px-3.5 py-1.5 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-black rounded-xl text-xs font-bold transition-all cursor-pointer shadow-sm shadow-amber-500/20"
              >
                <Coins className="w-3.5 h-3.5 text-black" />
                <span>Vender Plantão</span>
              </button>
            )}

            {/* Pedir Troca */}
            <button
              onClick={() => setIsSwapModalOpen(true)}
              className="flex items-center gap-1.5 px-3.5 py-1.5 bg-[#00d2d3] hover:bg-[#57f1db] text-[#003731] rounded-xl text-xs font-bold transition-all cursor-pointer shadow-sm shadow-[#00d2d3]/20"
            >
              <ArrowLeftRight className="w-3.5 h-3.5 text-[#003731]" />
              <span>Pedir Troca</span>
            </button>
          </div>
        </div>
      </div>

      {/* 2. LEGEND STRIP */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#12141A] border border-white/[0.08] py-2 px-4 rounded-xl text-xs text-zinc-300">
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <span className="text-zinc-500 font-bold uppercase tracking-wider text-[11px]">LEGENDA:</span>

          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#1A1D24] border border-white/[0.06]">
            <span className="w-2 h-2 rounded-full bg-[#00d2d3]" />
            <span className="text-xs font-medium">Trabalha (T) <span className="text-zinc-500">{range(provider)}</span></span>
          </div>

          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#1A1D24] border border-white/[0.06]">
            <span className="w-2 h-2 rounded-full bg-zinc-500" />
            <span className="text-xs font-medium">Descanso (D) <span className="text-zinc-500">Folga</span></span>
          </div>

          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#1A1D24] border border-white/[0.06]">
            <span className="w-2 h-2 rounded-full bg-[#a855f7]" />
            <span className="text-xs font-medium">Home Office (HO)</span>
          </div>

          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#1A1D24] border border-white/[0.06]">
            <span className="w-2 h-2 rounded-full bg-slate-400" />
            <span className="text-xs font-medium">Sem escala (–)</span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
          <CheckCircle2 className="w-3.5 h-3.5 text-[#00d2d3]" />
          <span>{days.filter(d=>!getShiftForDate(d.dateStr)).length} dias sem escala</span>
        </div>
      </div>

      <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-zinc-300">
        {isCurrentViewingMonth && <strong className="text-cyan-300">Hoje · {label(getShiftForDate(todayDateStr))}</strong>}
        <span>Repassados · {outgoing.length}</span><span>Assumidos · {incoming.length}</span>
        <span>Saldo previsto · {balance.toLocaleString('pt-BR',{style:'currency',currency:'BRL'})}</span>
      </div>
      {viewStyle==='list' ? <ul className="divide-y divide-white/10 text-sm">
        {days.map(d=>{
          const a=getShiftForDate(d.dateStr);
          return <li key={d.dateStr} className="flex flex-wrap gap-3 py-3 text-zinc-300">
            <strong>{brDate(d.dateStr)} · {DAYS_SHORT_PT[d.dayOfWeek]}</strong>
            <span>{label(a)}</span>{a?.shiftTypeId==='st-t' && <span className="ml-auto text-cyan-300">{range(provider)}</span>}
            {a?.notes && <p className="w-full break-words">{a.notes}</p>}
          </li>;
        })}
      </ul> : (
      <div className="bg-[#12141A] border border-white/[0.08] rounded-2xl shadow-sm overflow-hidden">
        {/* Days of week header */}
        <div className="grid grid-cols-7 border-b border-white/[0.08] bg-[#161820] text-center text-[11px] font-bold uppercase tracking-wider">
          {['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'].map((dow, idx) => (
            <div
              key={dow}
              className={`py-3 ${idx === 0 || idx === 6 ? 'text-[#ddb7ff]' : 'text-zinc-400'}`}
            >
              {dow}
            </div>
          ))}
        </div>

        {/* Calendar Day Cells */}
        <div className="grid grid-cols-7 divide-x divide-y divide-white/[0.06] bg-[#090A0F]">
          
          {/* Previous month padding cells */}
          {prevMonthDays.map((pmd, idx) => (
            <div
              key={`prev-${idx}`}
              className="min-w-0 min-h-[90px] sm:min-h-[125px] p-1 sm:p-2.5 bg-[#0e1015]/60 flex flex-col justify-between opacity-40 select-none"
            >
              <div className="text-xs font-bold text-zinc-500">
                {String(pmd.dayNumber).padStart(2, '0')}
              </div>
              <div className="hidden sm:block truncate text-[10px] text-zinc-600 font-medium">
                {pmd.monthName}
              </div>
            </div>
          ))}

          {/* Current month days */}
          {days.map(d => {
            const shift = getShiftForDate(d.dateStr);
            const isToday = isCurrentViewingMonth && d.dayNumber === todayDayNumber;
            const isHoliday = getHolidayInfo(d.dateStr).isHoliday;
            const isWeekend = d.dayOfWeek === 0 || d.dayOfWeek === 6;

            const isWork = shift?.shiftTypeId === 'st-t';
            const isHomeOffice = isWork && shift?.workModality === 'home_office';
            const isRest = !isWork;

            return (
              <div
                key={d.dateStr}
                className={`min-w-0 min-h-[90px] sm:min-h-[125px] p-1 sm:p-2.5 flex flex-col justify-between transition-colors relative group ${
                  isToday
                    ? 'bg-[#00d2d3]/[0.03] ring-1 ring-[#00d2d3]/50'
                    : isWeekend
                    ? 'bg-[#12141A]/60'
                    : 'bg-[#12141A]'
                }`}
              >
                {/* Top Row: Date Number and Badges */}
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <div className="flex items-center gap-1.5">
                    <span className={`text-xs sm:text-sm font-black ${isToday ? 'text-[#00d2d3]' : isWeekend ? 'text-[#ddb7ff]' : 'text-zinc-200'}`}>
                      {String(d.dayNumber).padStart(2, '0')}
                    </span>
                    {isHoliday && (
                      <span className="hidden lg:inline px-1.5 py-0.2 rounded text-[9px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                        Feriado
                      </span>
                    )}
                  </div>

                  {isWork && (
                    <span className="hidden lg:inline text-[10px] font-bold text-zinc-400 bg-[#1A1D24] px-1.5 py-0.5 rounded border border-white/[0.06]">
                      {isHomeOffice ? 'HO' : hoursPerShift+'h'}
                    </span>
                  )}
                  {isToday && (
                    <span className="hidden lg:inline px-1.5 py-0.2 rounded-full text-[9px] font-black uppercase bg-[#00d2d3] text-[#003731]">
                      HOJE
                    </span>
                  )}
                </div>

                <div className={`rounded-md p-1 text-center text-xs font-semibold ${isWork ? isHomeOffice ? 'bg-purple-500/15 text-purple-300' : 'bg-cyan-500/10 text-cyan-300' : 'text-zinc-400'}`}>
                  <span className="sm:hidden">{isWork ? isHomeOffice?'HO':'T' : shift?.shiftTypeId==='st-d'?'D':'–'}</span>
                  <span className="hidden sm:block">{label(shift)}</span>
                  {isWork && <span className="hidden lg:block text-[10px]">{range(provider)}</span>}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      )}
      {/* 4. FOUR SUMMARY BENTO CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        
        {/* Card 1: Carga Mensal */}
        <div className="bg-[#12141A] border border-white/[0.08] rounded-2xl p-4 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between text-zinc-400 text-[11px] font-bold uppercase tracking-wider">
            <span>CARGA MENSAL</span>
            <Clock className="w-4 h-4 text-[#00d2d3]" />
          </div>

          <div className="flex items-center justify-between py-3">
            <div>
              <div className="text-3xl font-black text-white leading-tight">
                {totalHoursWorked}<span className="text-base font-normal text-zinc-400">h</span>
              </div>
              <div className="text-xs text-zinc-400 mt-0.5">
                {targetMonthlyHours ? `Limite mensal de ${targetMonthlyHours}h` : 'Limite não cadastrado'}
              </div>
            </div>

            {/* SVG Circular Progress Ring with Real Dynamic Offset */}
            <div className="relative w-12 h-12 shrink-0">
              <svg className="w-full h-full -rotate-90" viewBox="0 0 36 36">
                <circle cx="18" cy="18" r="15" fill="none" stroke="#1A1D24" strokeWidth="3" />
                <circle
                  cx="18"
                  cy="18"
                  r="15"
                  fill="none"
                  stroke="#00d2d3"
                  strokeWidth="3"
                  strokeDasharray="94.2"
                  strokeDashoffset={circleDashOffset}
                  strokeLinecap="round"
                />
              </svg>
              <div className="absolute inset-0 flex items-center justify-center text-[10px] font-black text-[#00d2d3]">
                {progressPercent}%
              </div>
            </div>
          </div>
        </div>

        {/* Card 2: Plantões Previstos (Real Executed vs Remaining) */}
        <div className="bg-[#12141A] border border-white/[0.08] rounded-2xl p-4 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between text-zinc-400 text-[11px] font-bold uppercase tracking-wider">
            <span>PLANTÕES PREVISTOS</span>
            <CalendarIcon className="w-4 h-4 text-[#00d2d3]" />
          </div>

          <div className="py-2">
            <div className="text-2xl font-black text-white leading-tight">
              {workDaysCount} <span className="text-xs font-normal text-zinc-400">escalados ({presencialDaysCount} presenciais + {hoDaysCount} HO)</span>
            </div>

            {/* Real Linear Progress Bar */}
            <div className="w-full bg-[#1A1D24] h-1.5 rounded-full mt-2.5 overflow-hidden">
              <div className="bg-[#00d2d3] h-full rounded-full transition-all duration-300" style={{ width: `${executedPercent}%` }} />
            </div>

            <div className="flex justify-between text-[11px] text-zinc-400 mt-2">
              <span>{executedShifts} previstos até hoje</span>
              <span>{remainingShifts} restantes ({executedPercent}%)</span>
            </div>
          </div>
        </div>

        {/* Card 3: Folgas & Descanso PJ */}
        <div className="bg-[#12141A] border border-white/[0.08] rounded-2xl p-4 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between text-zinc-400 text-[11px] font-bold uppercase tracking-wider">
            <span>FOLGAS & DESCANSO</span>
            <Moon className="w-4 h-4 text-purple-400" />
          </div>

          <div className="py-2">
            <div className="text-3xl font-black text-white leading-tight">
              {restDaysCount} <span className="text-sm font-normal text-zinc-400">dias</span>
            </div>
            <div className="text-xs text-zinc-400 mt-1 flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-[#00d2d3]" />
              <span>{nextRest ? 'Próxima folga em '+brDate(nextRest.date) : 'Sem outra folga neste mês'}</span>
            </div>
          </div>
        </div>

        {/* Card 4: Próximo Plantão (Calculated from Real Shifts) */}
        <div className="bg-[#12141A] border border-white/[0.08] rounded-2xl p-4 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between text-zinc-400 text-[11px] font-bold uppercase tracking-wider">
            <span>PRÓXIMO PLANTÃO</span>
            <Clock className="w-4 h-4 text-[#00d2d3]" />
          </div>

          <div className="py-1">
            <div className="text-xl font-black text-white leading-tight">
              {nextShiftTitle}
            </div>
            <div className="text-xs text-zinc-400 mt-0.5">
              {nextShiftSubtitle}
            </div>

            <button
              onClick={() => setIsSwapModalOpen(true)}
              className="w-full mt-3 py-1.5 px-3 bg-[#1A1D24] hover:bg-[#252830] text-zinc-200 border border-white/[0.08] rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-xs active:scale-98"
            >
              <Share2 className="w-3.5 h-3.5 text-zinc-400" />
              <span>Transferir Plantão</span>
            </button>
          </div>
        </div>

      </div>

      {/* Swap Modal */}
      <ShiftSwapModal
        isOpen={isSwapModalOpen}
        onClose={() => setIsSwapModalOpen(false)}
        requesterProvider={provider}
      />
    </div>
  );
};
