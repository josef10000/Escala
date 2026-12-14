import React, { useState, useRef, useEffect } from 'react';
import {
  Lock,
  Unlock,
  Inbox,
  LogOut,
  Share2,
  User as UserIcon,
  Calendar,
  Users,
  MapPin,
  ChevronDown,
  X,
  Send,
  Notebook,
  History,
  KeyRound,
  ShieldCheck,
  CheckCircle2,
  Activity,
  Search,
} from 'lucide-react';
import { useSchedule } from '../context/ScheduleContext';

interface NavbarProps {
  onOpenMyCalendar?: () => void;
  onOpenLeaderAuth: () => void;
  onOpenRequestsCenter?: () => void;
  onOpenNewShiftModal?: () => void;
  onOpenAutoScheduleModal?: () => void;
  onOpenProviderModal?: () => void;
  onOpenShareModal?: () => void;
  onOpenCollaboratorAuth?: () => void;
  onOpenExecutiveReportModal?: () => void;
  onOpenProfileModal?: () => void;
  onOpenImportModal?: () => void;
  onOpenAnnouncements?: () => void;
  onOpenAuditLog?: () => void;
  onOpenWeekendDutyModal?: () => void;
  onOpenCommandMenu?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  onOpenMyCalendar,
  onOpenLeaderAuth,
  onOpenRequestsCenter,
  onOpenProviderModal,
  onOpenShareModal,
  onOpenCollaboratorAuth,
  onOpenExecutiveReportModal,
  onOpenProfileModal,
  onOpenAuditLog,
  onOpenWeekendDutyModal,
  onOpenCommandMenu,
}) => {
  const {
    providers,
    isLeaderAuthenticated,
    leaderName,
    authenticatedProviderId,
    activeProviderId,
    logoutProvider,
    logoutLeader,
    swapRequests,
    scheduleRequests,
    viewMode,
    setViewMode,
    activeModule,
    setActiveModule,
  } = useSchedule();

  const [isGestorDrawerOpen, setIsGestorDrawerOpen] = useState(false);
  const gestorDrawerRef = useRef<HTMLDivElement>(null);

  const pendingSwapsCount = swapRequests.filter(s => s.status === 'pending_supervisor').length;
  const pendingRequestsCount = scheduleRequests.filter(r => r.status === 'pending').length;
  const totalPending = pendingSwapsCount + pendingRequestsCount;

  // Active or authenticated collaborator / leader profile (Leaders NEVER appear in `providers`)
  const authProviderObj = authenticatedProviderId ? providers.find(p => p.id === authenticatedProviderId) : null;
  const activeProviderObj = activeProviderId ? providers.find(p => p.id === activeProviderId) : null;

  const displayUser = isLeaderAuthenticated
    ? { id: 'leader-profile', name: leaderName || 'Gestor da Escala', role: 'GESTOR DA ESCALA' }
    : authProviderObj || activeProviderObj || null;

  // Close Gestor Drawer on click outside
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (gestorDrawerRef.current && !gestorDrawerRef.current.contains(e.target as Node)) {
        setIsGestorDrawerOpen(false);
      }
    };
    if (isGestorDrawerOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
    };
  }, [isGestorDrawerOpen]);

  return (
    <header className="fixed top-0 inset-x-0 z-50 bg-[#0d0e13]/95 backdrop-blur-2xl border-b border-white/[0.08] text-[#e3e2e7]">
      <div className="h-14 md:h-16 w-full px-3 sm:px-6 flex items-center justify-between gap-2 overflow-visible relative">
        
        {/* Left: Brand + Navigation Segmented Tabs */}
        <div className="flex items-center gap-3 md:gap-5 min-w-0">
          
          {/* Brand Identity */}
          <button
            type="button"
            onClick={() => {
              setActiveModule('escala');
              setViewMode('escala');
            }}
            aria-label="OminiHub — início"
            className="relative flex h-12 w-[140px] min-[375px]:w-[160px] shrink-0 items-center overflow-hidden sm:h-14 sm:w-[208px] 2xl:w-[240px]"
          >
            <img
              src="/assets/aistudio/1-Photoroom_fd21f84e.png"
              alt="OminiHub"
              className="absolute left-0 top-1/2 h-auto w-full -translate-y-1/2"
            />
            <span className="absolute right-0 top-0 rounded border border-cyan-500/30 bg-cyan-500/15 px-1 text-[9px] font-bold text-cyan-300">PRO</span>
          </button>

          {/* Module Switcher Tabs (Desktop >= xl) */}
          <nav className="hidden xl:flex items-center gap-1 p-1 bg-white/[0.04] rounded-xl border border-white/[0.06] backdrop-blur-md">
            <button
              type="button"
              onClick={() => setActiveModule('escala')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs transition-all cursor-pointer font-medium whitespace-nowrap border ${
                activeModule === 'escala'
                  ? 'bg-[#00d2d3]/15 text-white font-semibold border-[#00d2d3]/35 shadow-sm'
                  : 'text-white/60 hover:text-white hover:bg-white/5 border-transparent'
              }`}
            >
              <Calendar className="w-3.5 h-3.5 text-[#00d2d3]" />
              <span>Escala</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveModule('prestadores_regional')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs transition-all cursor-pointer font-medium whitespace-nowrap border ${
                activeModule === 'prestadores_regional'
                  ? 'bg-[#00d2d3]/15 text-white font-semibold border-[#00d2d3]/35 shadow-sm'
                  : 'text-white/60 hover:text-white hover:bg-white/5 border-transparent'
              }`}
            >
              <Users className="w-3.5 h-3.5 text-[#00d2d3]" />
              <span>Técnicos</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveModule('pontos_fixos')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs transition-all cursor-pointer font-medium whitespace-nowrap border ${
                activeModule === 'pontos_fixos'
                  ? 'bg-[#00d2d3]/15 text-white font-semibold border-[#00d2d3]/35 shadow-sm'
                  : 'text-white/60 hover:text-white hover:bg-white/5 border-transparent'
              }`}
            >
              <MapPin className="w-3.5 h-3.5 text-[#00d2d3]" />
              <span>Pontos</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveModule('central_inteligencia')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs transition-all cursor-pointer font-medium whitespace-nowrap border ${
                activeModule === 'central_inteligencia'
                  ? 'bg-[#00d2d3]/15 text-white font-semibold border-[#00d2d3]/35 shadow-sm'
                  : 'text-white/60 hover:text-white hover:bg-white/5 border-transparent'
              }`}
            >
              <Activity className="w-3.5 h-3.5 text-[#00d2d3]" />
              <span>Central</span>
            </button>
          </nav>

          {/* Sub-tabs for Escala View */}
          {activeModule === 'escala' && (
            <div className="hidden min-[1920px]:flex items-center gap-1 p-0.5 rounded-lg bg-white/[0.04] border border-white/[0.05] shrink-0">
              <button
                type="button"
                onClick={() => setViewMode('escala')}
                className={`px-2.5 py-1 rounded text-xs transition-all cursor-pointer font-medium whitespace-nowrap ${
                  viewMode === 'escala'
                    ? 'bg-white/[0.12] text-white font-semibold shadow-xs'
                    : 'text-white/60 hover:text-white hover:bg-white/[0.06]'
                }`}
              >
                Quadro Geral
              </button>

              <button
                type="button"
                onClick={() => onOpenMyCalendar ? onOpenMyCalendar() : setViewMode('personal-calendar')}
                className={`px-2.5 py-1 rounded text-xs transition-all cursor-pointer font-medium whitespace-nowrap ${
                  viewMode === 'personal-calendar'
                    ? 'bg-white/[0.12] text-white font-semibold shadow-xs'
                    : 'text-white/60 hover:text-white hover:bg-white/[0.06]'
                }`}
              >
                Meu Calendário
              </button>

              <button
                type="button"
                onClick={() => setViewMode('agenda')}
                className={`px-2.5 py-1 rounded text-xs transition-all cursor-pointer font-medium whitespace-nowrap ${
                  viewMode === 'agenda'
                    ? 'bg-white/[0.12] text-white font-semibold shadow-xs'
                    : 'text-white/60 hover:text-white hover:bg-white/[0.06]'
                }`}
              >
                Agenda Diária
              </button>
            </div>
          )}
        </div>

        {/* Right Tools, Gestor Command Drawer & User Profile */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          
          {/* Quick Search Global Command Menu (Ctrl + K) */}
          {onOpenCommandMenu && (
            <button
              type="button"
              onClick={onOpenCommandMenu}
              className="h-9 px-2.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] text-white/70 hover:text-white text-xs font-medium border border-white/[0.08] flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
              title="Busca rápida global (Ctrl + K)"
            >
              <Search className="w-3.5 h-3.5 text-[#00d2d3]" />
              <span className="hidden 2xl:inline text-zinc-400 text-[11px]">Buscar</span>
              <kbd className="hidden lg:inline-block px-1.5 py-0.2 text-[9px] font-mono font-bold text-zinc-400 bg-white/[0.06] border border-white/10 rounded">
                Ctrl K
              </kbd>
            </button>
          )}

          {/* Share Schedule Action Button */}
          {onOpenShareModal && (
            <button
              type="button"
              onClick={onOpenShareModal}
              className="hidden sm:flex h-9 w-9 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] text-white/70 hover:text-white border border-white/[0.08] items-center justify-center transition-colors cursor-pointer shrink-0"
              title="Compartilhar Escala com a equipe"
            >
              <Share2 className="w-3.5 h-3.5" />
            </button>
          )}

          {/* GESTOR COMMAND CENTER (Apple Glass Slide-down Drawer) */}
          {isLeaderAuthenticated ? (
            <div className="relative" ref={gestorDrawerRef}>
              {/* Trigger Button: Painel do Gestor */}
              <button
                type="button"
                onClick={() => setIsGestorDrawerOpen(prev => !prev)}
                className={`h-10 px-3 rounded-2xl flex items-center gap-2 text-xs font-bold transition-all cursor-pointer backdrop-blur-xl border shadow-md active:scale-98 ${
                  isGestorDrawerOpen
                    ? 'bg-cyan-500/25 text-white border-cyan-400/50 shadow-cyan-500/20 ring-1 ring-cyan-400/30'
                    : 'bg-gradient-to-r from-cyan-500/15 via-teal-500/10 to-emerald-500/15 text-cyan-300 hover:text-white border-cyan-400/30 hover:border-cyan-400/50'
                }`}
                title="Abrir Central de Ferramentas da Liderança"
              >
                <ShieldCheck className="w-4 h-4 text-cyan-400 shrink-0" />
                <span className="hidden sm:inline font-semibold tracking-wide">Painel do Gestor</span>
                <span className="hidden min-[420px]:inline sm:hidden font-semibold">Gestão</span>
                {totalPending > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full text-[10px] font-black bg-rose-500 text-white animate-pulse">
                    {totalPending}
                  </span>
                )}
                <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${isGestorDrawerOpen ? 'rotate-180 text-white' : 'text-cyan-400/80'}`} />
              </button>

              {/* SLIDE-DOWN COMMAND DRAWER (Apple Frosted Glass) */}
              {isGestorDrawerOpen && (
                <div className="fixed md:absolute top-[102px] md:top-full right-3 md:right-0 left-3 md:left-auto md:mt-2 md:w-[480px] max-h-[calc(100vh-7rem)] overflow-y-auto bg-[#0e1017]/98 backdrop-blur-3xl border border-white/15 rounded-3xl p-4 sm:p-5 shadow-[0_25px_70px_rgba(0,0,0,0.85)] z-50 animate-in fade-in slide-in-from-top-3 duration-200 space-y-4">
                  {/* Sheen line on top */}
                  <div className="absolute inset-x-0 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-cyan-400/40 to-transparent pointer-events-none rounded-t-3xl" />

                  {/* Header */}
                  <div className="flex items-center justify-between pb-3.5 border-b border-white/10">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-2xl bg-cyan-500/15 border border-cyan-400/30 text-cyan-300 font-bold font-mono text-sm flex items-center justify-center shadow-inner">
                        {displayUser?.name ? displayUser.name.slice(0, 2).toUpperCase() : 'GS'}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="text-sm font-bold text-white tracking-tight leading-snug">
                            {displayUser?.name || leaderName || 'Gestor da Escala'}
                          </h4>
                          <span className="text-[10px] font-semibold text-cyan-400 bg-cyan-500/10 px-2 py-0.5 rounded-full border border-cyan-400/20">
                            Ativo
                          </span>
                        </div>
                        <p className="text-[11px] text-white/50">Central Executiva de Gestão</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsGestorDrawerOpen(false)}
                      className="p-1.5 rounded-xl text-white/40 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Grid de Ferramentas Exclusivas */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    
                    {/* 1. Plantão FDS WhatsApp */}
                    {onOpenWeekendDutyModal && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsGestorDrawerOpen(false);
                          onOpenWeekendDutyModal();
                        }}
                        className="p-3 rounded-2xl bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/25 hover:border-emerald-400/40 text-left transition-all group cursor-pointer"
                      >
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-xs font-bold text-white group-hover:text-emerald-300 flex items-center gap-2">
                            <Send className="w-4 h-4 text-emerald-400" />
                            <span>Plantão FDS (WhatsApp)</span>
                          </span>
                          <span className="text-[10px] text-emerald-400 font-mono font-bold bg-emerald-500/15 px-1.5 py-0.5 rounded-md border border-emerald-500/25">
                            Oficial
                          </span>
                        </div>
                        <p className="text-[11px] text-white/50 group-hover:text-white/70 line-clamp-2">
                          Gerar mensagem pronta para o grupo oficial da escala.
                        </p>
                      </button>
                    )}

                    {/* 2. Feedbacks da Equipe */}
                    <button
                      type="button"
                      onClick={() => {
                        setIsGestorDrawerOpen(false);
                        setActiveModule('gestor_feedbacks');
                      }}
                      className="p-3 rounded-2xl bg-purple-500/10 hover:bg-purple-500/20 border border-purple-500/25 hover:border-purple-400/40 text-left transition-all group cursor-pointer"
                    >
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-xs font-bold text-white group-hover:text-purple-300 flex items-center gap-2">
                          <Notebook className="w-4 h-4 text-purple-400" />
                          <span>Diário de Feedbacks</span>
                        </span>
                        <span className="text-[10px] text-purple-300 font-mono font-bold bg-purple-500/15 px-1.5 py-0.5 rounded-md border border-purple-500/25">
                          Confidencial
                        </span>
                      </div>
                      <p className="text-[11px] text-white/50 group-hover:text-white/70 line-clamp-2">
                        Caderno de observações, elogios e alinhamentos 1:1.
                      </p>
                    </button>

                    {/* 3. Central de Trocas e Pedidos */}
                    {onOpenRequestsCenter && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsGestorDrawerOpen(false);
                          onOpenRequestsCenter();
                        }}
                        className="p-3 rounded-2xl bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/25 hover:border-amber-400/40 text-left transition-all group cursor-pointer"
                      >
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-xs font-bold text-white group-hover:text-amber-300 flex items-center gap-2">
                            <Inbox className="w-4 h-4 text-amber-400" />
                            <span>Pedidos & Trocas</span>
                          </span>
                          {totalPending > 0 ? (
                            <span className="text-[10px] text-amber-300 font-mono font-bold bg-amber-500/20 px-2 py-0.5 rounded-full border border-amber-500/30">
                              {totalPending} novos
                            </span>
                          ) : (
                            <span className="text-[10px] text-white/40 font-mono">0 novos</span>
                          )}
                        </div>
                        <p className="text-[11px] text-white/50 group-hover:text-white/70 line-clamp-2">
                          Aprovar trocas de plantão e pedidos de folga do time.
                        </p>
                      </button>
                    )}

                    {/* 4. Histórico de Auditoria */}
                    {onOpenAuditLog && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsGestorDrawerOpen(false);
                          onOpenAuditLog();
                        }}
                        className="p-3 rounded-2xl bg-sky-500/10 hover:bg-sky-500/20 border border-sky-500/25 hover:border-sky-400/40 text-left transition-all group cursor-pointer"
                      >
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-xs font-bold text-white group-hover:text-sky-300 flex items-center gap-2">
                            <History className="w-4 h-4 text-sky-400" />
                            <span>Auditoria & Logs</span>
                          </span>
                          <span className="text-[10px] text-sky-300 font-mono font-bold bg-sky-500/15 px-1.5 py-0.5 rounded-md border border-sky-500/25">
                            Logs
                          </span>
                        </div>
                        <p className="text-[11px] text-white/50 group-hover:text-white/70 line-clamp-2">
                          Rastreabilidade de todas as alterações feitas na escala.
                        </p>
                      </button>
                    )}

                    {/* 5. Meu Perfil de Líder & Cadastro de Atendentes */}
                    {onOpenProfileModal && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsGestorDrawerOpen(false);
                          onOpenProfileModal();
                        }}
                        className="p-3 rounded-2xl bg-[#00d2d3]/10 hover:bg-[#00d2d3]/20 border border-[#00d2d3]/25 hover:border-[#00d2d3]/45 text-left transition-all group cursor-pointer"
                      >
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-xs font-bold text-white group-hover:text-[#00d2d3] flex items-center gap-2">
                            <UserIcon className="w-4 h-4 text-[#00d2d3]" />
                            <span>Meu Perfil de Líder</span>
                          </span>
                          <span className="text-[10px] text-[#00d2d3] font-mono font-bold bg-[#00d2d3]/15 px-1.5 py-0.5 rounded-md border border-[#00d2d3]/30">
                            + Atendente
                          </span>
                        </div>
                        <p className="text-[11px] text-white/60 group-hover:text-white/80 line-clamp-2">
                          Seus dados de líder (fora da escala) e cadastro de novos atendentes.
                        </p>
                      </button>
                    )}

                    {/* 6. Alterar Senha / PIN */}
                    <button
                      type="button"
                      onClick={() => {
                        setIsGestorDrawerOpen(false);
                        onOpenLeaderAuth();
                      }}
                      className="p-3 rounded-2xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] hover:border-white/20 text-left transition-all group cursor-pointer"
                    >
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-xs font-bold text-white group-hover:text-cyan-300 flex items-center gap-2">
                          <KeyRound className="w-4 h-4 text-cyan-400" />
                          <span>Segurança & PIN</span>
                        </span>
                      </div>
                      <p className="text-[11px] text-white/50 group-hover:text-white/70 line-clamp-2">
                        Alterar senha mestra ou PIN de acesso da liderança.
                      </p>
                    </button>
                  </div>

                  {/* Footer com Ação de Sair do Modo Gestor */}
                  <div className="pt-3 border-t border-white/10 flex items-center justify-between">
                    <span className="text-[11px] text-emerald-400 flex items-center gap-1.5 font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Modo Edição Ativo</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setIsGestorDrawerOpen(false);
                        logoutLeader();
                      }}
                      className="px-3.5 py-1.5 rounded-xl text-xs font-bold text-rose-300 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 transition-all flex items-center gap-1.5 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Sair da Gestão</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenLeaderAuth}
              className="h-9 px-2.5 sm:px-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] text-white/70 hover:text-white text-xs font-medium border border-white/[0.08] flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
              title="Clique para acessar como Gestor/Líder da escala"
            >
              <Lock className="w-3.5 h-3.5 text-white/40" />
              <span className="hidden sm:inline whitespace-nowrap">Acesso Gestor</span>
            </button>
          )}

          {/* Hairline Divider */}
          <div className="h-5 w-px bg-white/[0.08] hidden sm:block shrink-0" />

          {/* Unified Apple Glass User Profile Pill */}
          <div className="flex items-center pl-1 shrink-0">
            {displayUser ? (
              <button
                type="button"
                onClick={() => {
                  if (onOpenProfileModal) {
                    onOpenProfileModal();
                  } else if (onOpenCollaboratorAuth) {
                    onOpenCollaboratorAuth();
                  }
                }}
                className="h-10 px-3 rounded-2xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] hover:border-white/[0.20] backdrop-blur-md flex items-center gap-2.5 transition-all cursor-pointer group shrink-0"
                title="Clique para ver ou editar seu perfil (Telefone, PIX, Senha ou Sair)"
              >
                <div className="w-6 h-6 rounded-full bg-cyan-400 text-slate-950 font-bold text-[10px] flex items-center justify-center font-mono shadow-xs shrink-0">
                  {displayUser?.name ? displayUser.name.slice(0, 2).toUpperCase() : 'ME'}
                </div>
                <div className="text-left hidden sm:block max-w-[120px] lg:max-w-[150px] truncate">
                  <div className="text-xs font-semibold text-white truncate leading-tight group-hover:text-cyan-300">
                    {displayUser.name}
                  </div>
                  <div className="text-[10px] font-medium text-cyan-300 leading-none mt-0.5">
                    {isLeaderAuthenticated ? 'Gestor' : 'Colaborador'}
                  </div>
                </div>
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenCollaboratorAuth}
                className="h-10 px-2.5 sm:px-3.5 rounded-2xl bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 hover:text-white border border-cyan-400/25 hover:border-cyan-400/40 backdrop-blur-md text-xs font-semibold flex items-center gap-1.5 sm:gap-2 transition-all cursor-pointer shadow-xs active:scale-98 shrink-0"
                title="Entrar no seu perfil de colaborador"
              >
                <UserIcon className="w-3.5 h-3.5 text-cyan-400" />
                <span>Entrar</span>
              </button>
            )}
          </div>

        </div>

      </div>

      {/* Mobile and tablet module navigation (< xl) */}
      <nav className="xl:hidden grid grid-cols-4 gap-1 px-2.5 py-1.5 border-t border-white/[0.06] bg-[#0a0b10]">
        <button
          type="button"
          onClick={() => setActiveModule('escala')}
          className={`flex items-center justify-center gap-1 py-2 px-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer border ${
            activeModule === 'escala'
              ? 'bg-[#00d2d3]/15 text-white border-[#00d2d3]/35 shadow-xs'
              : 'text-zinc-400 hover:text-white border-transparent'
          }`}
        >
          <Calendar className={`hidden min-[380px]:block w-3.5 h-3.5 shrink-0 ${activeModule === 'escala' ? 'text-[#00d2d3]' : 'text-zinc-400'}`} />
          <span className="truncate">Escala</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveModule('prestadores_regional')}
          className={`flex items-center justify-center gap-1 py-2 px-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer border ${
            activeModule === 'prestadores_regional'
              ? 'bg-[#00d2d3]/15 text-white border-[#00d2d3]/35 shadow-xs'
              : 'text-zinc-400 hover:text-white border-transparent'
          }`}
        >
          <Users className={`hidden min-[380px]:block w-3.5 h-3.5 shrink-0 ${activeModule === 'prestadores_regional' ? 'text-[#00d2d3]' : 'text-zinc-400'}`} />
          <span className="truncate">Técnicos</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveModule('pontos_fixos')}
          className={`flex items-center justify-center gap-1 py-2 px-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer border ${
            activeModule === 'pontos_fixos'
              ? 'bg-[#00d2d3]/15 text-white border-[#00d2d3]/35 shadow-xs'
              : 'text-zinc-400 hover:text-white border-transparent'
          }`}
        >
          <MapPin className={`hidden min-[380px]:block w-3.5 h-3.5 shrink-0 ${activeModule === 'pontos_fixos' ? 'text-[#00d2d3]' : 'text-zinc-400'}`} />
          <span className="truncate">Pontos</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveModule('central_inteligencia')}
          className={`flex items-center justify-center gap-1 py-2 px-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer border ${
            activeModule === 'central_inteligencia'
              ? 'bg-[#00d2d3]/15 text-white border-[#00d2d3]/35 shadow-xs'
              : 'text-zinc-400 hover:text-white border-transparent'
          }`}
        >
          <Activity className={`hidden min-[380px]:block w-3.5 h-3.5 shrink-0 ${activeModule === 'central_inteligencia' ? 'text-[#00d2d3]' : 'text-zinc-400'}`} />
          <span className="truncate">Central</span>
        </button>
      </nav>
    </header>
  );
};
