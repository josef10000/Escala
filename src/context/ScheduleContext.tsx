import { fillBlanks, lastDay, offset, covers, unavailable, type Operation, type Operations } from '../utils/operations';
import { countSync, recordChanges } from '../lib/journal';
import { transfer, eligible } from '../utils/duty';
import { jsonValuesEqual, serializeJson } from '../utils/jsonEquality';
import {
  PENDING_SCHEDULE_KEY,
  readPendingScheduleWrite,
  storePendingScheduleWrite,
  mergePendingScheduleWrite,
  applyPendingScheduleWrite,
  acknowledgePendingScheduleWrite,
  pendingSchedulePayload,
  type PendingScheduleWrite,
} from '../lib/pendingScheduleWrites';
import { collectAssignmentChanges, collectWeekendChanges, hasStoredScheduleMonth, type ScheduleCellChanges } from '../utils/scheduleCellChanges';
import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import {
  Department,
  Provider,
  ShiftAssignment,
  ShiftType,
  SwapRequest,
  ScheduleRequest,
  ScheduleRequestType,
  UserRole,
  ViewMode,
  WorkRegime,
  WorkModality,
  AbsenceType,
  TeamGroup,
  AttendanceIncident,
  ShiftSaleOffer,
  ShiftSaleStatus,
  WeekendColumn,
  ActiveModule,
  TeamFeedback,
  LeaderAccount,
} from '../types';
import {
  INITIAL_DEPARTMENTS,
  INITIAL_PROVIDERS,
  INITIAL_SHIFT_TYPES,
  generateInitialAssignments
} from '../data/initialData';
import {
  INITIAL_WEEKEND_COLUMNS,
  INITIAL_WEEKEND_ASSIGNMENTS,
} from '../data/weekendData';
import { formatDateToISO } from '../utils/dateUtils';
import { db } from '../lib/firebase';
import { doc, onSnapshot, setDoc, runTransaction, type DocumentData } from 'firebase/firestore';
import {
  applyIncomingCloudSnapshot,
  sanitizeForFirestore,
  seedMissingCloudOperationalFields,
} from '../lib/cloudSync';
import {
  readEscalaViewFromUrl,
  readModuleFromUrl,
  writeModuleToUrl,
} from '../utils/urlRouting';

interface FilterState {
  departmentId: string;
  providerId: string;
  shiftTypeId: string;
  onlyOpenSpots: boolean;
  searchQuery: string;
  teamGroup?: 'all' | 'turma_a' | 'turma_b';
}

interface ConflictResult {
  hasConflict: boolean;
  reasons: string[];
}

interface AutoScheduleParams {
  year: number;
  monthIndex: number;
  pattern: '12x36' | 'rotate' | 'random';
  teamAProviderIds: string[];
  teamBProviderIds: string[];
  departmentIds: string[];
  shiftTypeId: string;
}

interface ScheduleContextType {
  role: UserRole;
  setRole: (role: UserRole) => void;
  activeProviderId: string | null;
  setActiveProviderId: (id: string | null) => void;
  currentYear: number;
  currentMonthIndex: number;
  goToPreviousMonth: () => void;
  goToNextMonth: () => void;
  goToToday: () => void;
  setMonthYear: (month: number, year: number) => void;
  viewMode: ViewMode;
  setViewMode: (mode: ViewMode) => void;
  activeRegime: WorkRegime;
  setActiveRegime: (regime: WorkRegime) => void;
  activeModule: ActiveModule;
  setActiveModule: (module: ActiveModule) => void;
  filters: FilterState;
  setFilters: React.Dispatch<React.SetStateAction<FilterState>>;
  resetFilters: () => void;

  // Leader PIN & Auth (Leaders NEVER enter the schedule providers list)
  isLeaderAuthenticated: boolean;
  leaderPin: string;
  leaderName: string | null;
  leaderAccounts: LeaderAccount[];
  authenticateLeader: (name: string, pin: string) => boolean;
  registerLeader: (name: string, pin: string) => Promise<boolean>;
  updateLeaderProfile: (updates: { name?: string; whatsapp?: string; pin?: string }) => Promise<boolean>;
  logoutLeader: () => void;
  changeLeaderPin: (newPin: string) => Promise<boolean>;

  // Collaborator PIN & Auth
  authenticatedProviderId: string | null;
  authenticateProvider: (providerId: string, pin?: string) => boolean;
  setupProviderPin: (providerId: string, pin: string) => Promise<boolean>;
  resetProviderPin: (providerId: string) => Promise<boolean>;
  logoutProvider: () => void;

  // Data & Metadata
  isSyncing: boolean;
  hasPendingScheduleChanges: boolean;
  isSavingSchedule: boolean;
  scheduleSyncError: string | null;
  retryScheduleSync: () => void;
  resolvePending:()=>void;
  lastUpdatedAt: string;
  lastUpdatedBy: string | null;
  providers: Provider[];
  shiftTypes: ShiftType[];
  departments: Department[];
  assignments: ShiftAssignment[];
  cellChanges: ScheduleCellChanges;
  swapRequests: SwapRequest[];
  scheduleRequests: ScheduleRequest[];
  operations:Operations;
  saveOperation:(item:Operation)=>Promise<void>;
  attendanceIncidents: AttendanceIncident[];
  shiftSaleOffers: ShiftSaleOffer[];
  isPublished: boolean;
  setIsPublished: (published: boolean) => void;
  publishedMonths: Record<string, boolean>;
  setMonthStatus: (key:string,status:string)=>void;
  undoEdit: (redo?:boolean)=>void;
  isMonthPublished: (year: number, monthIndex: number) => boolean;
  toggleMonthPublishStatus: (year: number, monthIndex: number) => void;

  // Announcements / Bulletin Board
  announcements: Array<{
    id: string;
    title: string;
    message: string;
    priority: 'normal' | 'urgent';
    authorName: string;
    createdAt: string;
  }>;
  addAnnouncement: (data: { title: string; message: string; priority: 'normal' | 'urgent'; authorName: string }) => void;
  deleteAnnouncement: (id: string) => void;

  // Venda & Compra de Escala (Marketplace de Plantões)
  createShiftSaleOffer: (data: {
    shiftAssignmentId: string;
    providerId: string;
    date: string;
    price: number;
    note?: string;
    sellerWhatsapp?: string;
  }) => Promise<string>;
  buyShiftSaleOffer: (offerId: string, buyerProviderId: string) => Promise<boolean>;
  cancelShiftSaleOffer: (offerId: string) => Promise<boolean>;
  updateProviderWhatsapp: (providerId: string, whatsapp: string) => Promise<void>;

  // Weekend Schedule View
  weekendColumns: WeekendColumn[];
  weekendAssignments: Record<string, Record<string, string>>;
  addWeekendColumn: (name: string) => void;
  renameWeekendColumn: (columnId: string, newName: string) => void;
  deleteWeekendColumn: (columnId: string) => void;
  updateWeekendCell: (dateStr: string, columnId: string, value: string) => void;
  clearWeekendCell: (dateStr: string, columnId: string) => void;
  clonePreviousMonthWeekendSchedule: (targetYear: number, targetMonthIndex: number) => number;

  // Actions
  addAssignment: (data: Omit<ShiftAssignment, 'id' | 'createdAt'>) => string;
  updateAssignment: (id: string, updates: Partial<ShiftAssignment>) => void;
  deleteAssignment: (id: string) => void;
  addProvider: (data: Omit<Provider, 'id'>) => void;
  updateProvider: (id: string, updates: Partial<Provider>) => void;
  deleteProvider: (id: string) => void;
  toggleWorkModality: (providerId: string, date: string) => void;

  // Incidents (Atrasos, Faltas, Atestados)
  addAttendanceIncident: (data: Omit<AttendanceIncident, 'id' | 'createdAt'>) => string;
  updateAttendanceIncident: (id: string, updates: Partial<AttendanceIncident>) => void;
  deleteAttendanceIncident: (id: string) => void;

  // Team Feedbacks (Diário do Gestor)
  teamFeedbacks: TeamFeedback[];
  addTeamFeedback: (data: Omit<TeamFeedback, 'id' | 'createdAt'>) => string;
  updateTeamFeedback: (id: string, updates: Partial<TeamFeedback>) => void;
  deleteTeamFeedback: (id: string) => void;

  // Swap requests
  requestSwap: (data: {
    requesterShiftId: string;
    requesterDate: string;
    targetProviderId: string;
    targetDate?: string;
    targetShiftId?: string;
    reason: string;
  }) => void;
  approveSwap: (swapId: string) => void;
  rejectSwap: (swapId: string) => void;
  directSwap: (data: {
    providerAId: string;
    providerBId: string;
    dateA: string;
    dateB?: string;
    reason?: string;
  }) => void;

  // Schedule future requests (folga / extra)
  addScheduleRequest: (data: {
    providerId: string;
    type: ScheduleRequestType;
    date: string;
    reason: string;
  }) => void;
  approveScheduleRequest: (requestId: string) => void;
  rejectScheduleRequest: (requestId: string) => void;

  toggleAcknowledgeShift: (shiftId: string) => void;
  acknowledgeAllMonthlyShifts: (providerId: string, year: number, monthIndex: number) => void;
  checkShiftConflicts: (providerId: string | null, date: string, shiftTypeId: string, ignoreShiftId?: string) => ConflictResult;
  autoGenerateSchedule: (params: AutoScheduleParams) => number;
  clonePreviousMonthSchedule: (targetYear: number, targetMonthIndex: number, mode: 'continue_12x36' | 'exact') => number;
  batchFillProviderMonth: (providerId: string, year: number, monthIndex: number, pattern: 'odd_12x36' | 'even_12x36' | 'mon_to_fri_5x2' | 'mon_wed_fri' | 'tue_thu_sat' | 'clear') => number;
  applyTeamGroupsSchedule: (year: number, monthIndex: number) => number;
  applyAbsenceRange: (data: {
    providerId: string;
    startDate: string;
    endDate: string;
    type: AbsenceType;
    notes?: string;
  }) => number;
  batchAddProviders: (providersList: Array<Omit<Provider, 'id'>>) => number;
  clearMonthAssignments: (year: number, monthIndex: number) => void;
  resetToDemoData: () => void;
}

const ScheduleContext = createContext<ScheduleContextType | undefined>(undefined);

const STORAGE_KEYS = {
  CELL_CHANGES: 'escalapro_cell_changes_v1',
  ROLE: 'escalapro_role_oct2026_v1',
  ACTIVE_PROVIDER: 'escalapro_active_provider_oct2026_v1',
  PROVIDERS: 'escalapro_providers_oct2026_v1',
  DEPARTMENTS: 'escalapro_departments_oct2026_v1',
  SHIFT_TYPES: 'escalapro_shift_types_oct2026_v1',
  ASSIGNMENTS: 'escalapro_assignments_oct2026_v1',
  SWAPS: 'escalapro_swaps_oct2026_v1',
  REQUESTS: 'escalapro_requests_oct2026_v1',
  INCIDENTS: 'escalapro_incidents_oct2026_v1',
  PUBLISHED: 'escalapro_published_oct2026_v1',
  PUBLISHED_MONTHS: 'escalapro_published_months_oct2026_v1',
  LEADER_AUTH: 'escalapro_leader_authenticated_oct2026_v1',
  LEADER_PIN: 'escalapro_leader_pin_oct2026_v1',
  LEADER_NAME: 'escalapro_leader_name_oct2026_v1',
  AUTH_PROVIDER: 'escalapro_auth_provider_oct2026_v1',
  LAST_UPDATED: 'escalapro_last_updated_oct2026_v1',
  LAST_UPDATED_BY: 'escalapro_last_updated_by_oct2026_v1',
  REGIME: 'escalapro_regime_oct2026_v1',
  SHIFT_SALES: 'escalapro_shift_sales_oct2026_v1',
  WEEKEND_COLUMNS: 'escalapro_weekend_columns_v1',
  WEEKEND_ASSIGNMENTS: 'escalapro_weekend_assignments_v1',
  TEAM_FEEDBACKS: 'escalapro_team_feedbacks_v1',
  LEADER_ACCOUNTS: 'escalapro_leader_accounts_v1',
};

/**
 * Purges 'Macos' and any leader-created schedule profiles (`prov-gestor-*` / `Gestor da Escala`)
 * so leaders never appear as rows in the shift schedule.
 */
function sanitizeAttendantProviders(list: Provider[]): {
  cleaned: Provider[];
  removedIds: Set<string>;
} {
  const removedIds = new Set<string>();
  const cleaned = list.filter((p) => {
    if (!p || typeof p.name !== 'string') return false;
    const normName = p.name.trim().toLowerCase();
    const normRole = (p.role || '').trim().toLowerCase();
    const isRemovedTarget =
      normName === 'macos' ||
      (typeof p.id === 'string' && p.id.startsWith('prov-gestor-')) ||
      normRole === 'gestor da escala';
    if (isRemovedTarget) {
      if (p.id) removedIds.add(p.id);
      return false;
    }
    return true;
  });
  return { cleaned, removedIds };
}

export const ScheduleProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const today = new Date();
  // Start calendar view always on the current month and year
  const [currentYear, setCurrentYear] = useState<number>(() => today.getFullYear());
  const [currentMonthIndex, setCurrentMonthIndex] = useState<number>(() => today.getMonth());
  const [viewMode, setViewModeState] = useState<ViewMode>(() => {
    return readEscalaViewFromUrl() || 'escala';
  });

  // Regime: 12x36 or 5x2
  const [activeRegime, setActiveRegimeState] = useState<WorkRegime>(() => {
    return (localStorage.getItem(STORAGE_KEYS.REGIME) as WorkRegime) || '12x36';
  });

  const setActiveRegime = (regime: WorkRegime) => {
    setActiveRegimeState(regime);
    localStorage.setItem(STORAGE_KEYS.REGIME, regime);
  };

  // Active top-level operational module (URL query/path takes priority for deep-linking & F5)
  const [activeModule, setActiveModuleState] = useState<ActiveModule>(() => {
    const urlMod = readModuleFromUrl();
    if (urlMod) return urlMod;
    try {
      const saved = localStorage.getItem('escalapro_active_module');
      if (
        saved &&
        ['escala', 'prestadores_regional', 'pontos_fixos', 'gestor_feedbacks', 'central_inteligencia'].includes(saved)
      ) {
        return saved as ActiveModule;
      }
    } catch (_) {}
    return 'escala';
  });

  const setViewMode = (mode: ViewMode) => {
    setViewModeState(mode);
    if (activeModule === 'escala') {
      writeModuleToUrl('escala', { viewMode: mode, replace: true });
    }
  };

  const setActiveModule = (mod: ActiveModule) => {
    setActiveModuleState(mod);
    try {
      localStorage.setItem('escalapro_active_module', mod);
    } catch (_) {}
    writeModuleToUrl(mod, { viewMode });
  };

  // Sync URL bar on initial mount & browser Back/Forward navigation
  useEffect(() => {
    writeModuleToUrl(activeModule, { viewMode, replace: true });

    const handlePopState = () => {
      const urlMod = readModuleFromUrl();
      if (urlMod) {
        setActiveModuleState(urlMod);
        try {
          localStorage.setItem('escalapro_active_module', urlMod);
        } catch (_) {}
      }
      const urlView = readEscalaViewFromUrl();
      if (urlView) {
        setViewModeState(urlView);
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Role: supervisor or provider
  const [role, setRoleState] = useState<UserRole>('provider');
  const [isLeaderAuthenticated, setIsLeaderAuthenticated] = useState<boolean>(() => {
    const savedLeader =
      sessionStorage.getItem(STORAGE_KEYS.LEADER_NAME) ||
      localStorage.getItem(STORAGE_KEYS.LEADER_NAME) ||
      '';
    if (savedLeader.trim().toLowerCase() === 'macos') {
      sessionStorage.removeItem(STORAGE_KEYS.LEADER_AUTH);
      sessionStorage.removeItem(STORAGE_KEYS.LEADER_NAME);
      localStorage.removeItem(STORAGE_KEYS.LEADER_NAME);
      return false;
    }
    return sessionStorage.getItem(STORAGE_KEYS.LEADER_AUTH) === 'true';
  });

  const [leaderPin, setLeaderPin] = useState<string>(() => {
    return localStorage.getItem(STORAGE_KEYS.LEADER_PIN) || '1234';
  });

  const [leaderName, setLeaderName] = useState<string | null>(() => {
    const saved =
      sessionStorage.getItem(STORAGE_KEYS.LEADER_NAME) ||
      localStorage.getItem(STORAGE_KEYS.LEADER_NAME) ||
      null;
    if (saved && saved.trim().toLowerCase() === 'macos') {
      sessionStorage.removeItem(STORAGE_KEYS.LEADER_NAME);
      localStorage.removeItem(STORAGE_KEYS.LEADER_NAME);
      return null;
    }
    return saved;
  });

  const [leaderAccounts, setLeaderAccounts] = useState<LeaderAccount[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.LEADER_ACCOUNTS);
      const parsed: LeaderAccount[] = saved ? JSON.parse(saved) : [];
      return parsed.filter((acc) => acc.name?.trim().toLowerCase() !== 'macos');
    } catch {
      return [];
    }
  });

  // Authenticated collaborator session (if not leader) - persistent in localStorage
  const [authenticatedProviderId, setAuthenticatedProviderId] = useState<string | null>(() => {
    const saved =
      localStorage.getItem(STORAGE_KEYS.AUTH_PROVIDER) ||
      sessionStorage.getItem(STORAGE_KEYS.AUTH_PROVIDER) ||
      null;
    if (saved && saved.startsWith('prov-gestor-')) {
      localStorage.removeItem(STORAGE_KEYS.AUTH_PROVIDER);
      sessionStorage.removeItem(STORAGE_KEYS.AUTH_PROVIDER);
      return null;
    }
    return saved;
  });

  const [activeProviderId, setActiveProviderIdState] = useState<string | null>(() => {
    const saved =
      localStorage.getItem(STORAGE_KEYS.AUTH_PROVIDER) ||
      localStorage.getItem(STORAGE_KEYS.ACTIVE_PROVIDER) ||
      null;
    if (saved && saved.startsWith('prov-gestor-')) {
      localStorage.removeItem(STORAGE_KEYS.ACTIVE_PROVIDER);
      return null;
    }
    return saved;
  });
  const [isPublished, setIsPublishedState] = useState<boolean>(true);
  const [publishedMonths, setPublishedMonths] = useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.PUBLISHED_MONTHS);
      return saved ? JSON.parse(saved) : { '2026-10': true };
    } catch {
      return { '2026-10': true };
    }
  });
  const [pendingScheduleWrite, setPendingScheduleWrite] = useState(readPendingScheduleWrite);
  const pendingScheduleWriteRef = useRef<PendingScheduleWrite | null>(pendingScheduleWrite);
  const scheduleWriteInFlight = useRef(false);
  const scheduleRetryAfter = useRef(0);
  const [isSavingSchedule, setIsSavingSchedule] = useState(false);
  const [scheduleSyncError, setScheduleSyncError] = useState<string | null>(null);

  const [cellChanges, setCellChanges] = useState<ScheduleCellChanges>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEYS.CELL_CHANGES) || '{}');
      return {
        ...(saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {}),
        ...pendingScheduleWriteRef.current?.fields.cellChanges,
      };
    } catch {
      return pendingScheduleWriteRef.current?.fields.cellChanges || {};
    }
  });
  const cellChangesRef = useRef(cellChanges);
  const providerCleanupAttemptRef = useRef<string | null>(null);

  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string>(() => {
    return localStorage.getItem(STORAGE_KEYS.LAST_UPDATED) || new Date().toISOString();
  });
  const [lastUpdatedBy, setLastUpdatedByState] = useState<string | null>(() => {
    return localStorage.getItem(STORAGE_KEYS.LAST_UPDATED_BY) || null;
  });

  const [filters, setFilters] = useState<FilterState>({
    departmentId: 'all',
    providerId: 'all',
    shiftTypeId: 'all',
    onlyOpenSpots: false,
    searchQuery: '',
    teamGroup: 'all',
  });

  const [providers, setProviders] = useState<Provider[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.PROVIDERS);
      const parsed: Provider[] = saved ? JSON.parse(saved) : INITIAL_PROVIDERS;
      const { cleaned, removedIds } = sanitizeAttendantProviders(parsed);
      if (removedIds.size > 0) {
        localStorage.setItem(STORAGE_KEYS.PROVIDERS, JSON.stringify(cleaned));
      }
      return cleaned;
    } catch {
      return INITIAL_PROVIDERS;
    }
  });

  const [departments, setDepartments] = useState<Department[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.DEPARTMENTS);
      return saved ? JSON.parse(saved) : INITIAL_DEPARTMENTS;
    } catch {
      return INITIAL_DEPARTMENTS;
    }
  });

  const [shiftTypes, setShiftTypes] = useState<ShiftType[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.SHIFT_TYPES);
      return saved ? JSON.parse(saved) : INITIAL_SHIFT_TYPES;
    } catch {
      return INITIAL_SHIFT_TYPES;
    }
  });

  const [assignments, setAssignments] = useState<ShiftAssignment[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.ASSIGNMENTS);
      let parsed = saved ? JSON.parse(saved) : [];
      // Preserve edited schedules and seed the original months only when missing.
      parsed = parsed.filter((a: ShiftAssignment) => a.date && !a.date.startsWith('2026-09-'));
      const seed = generateInitialAssignments();
      const hasNovember = hasStoredScheduleMonth(parsed, cellChanges, '2026-11');
      const novSeed = hasNovember ? [] : seed.filter(s => s.date.startsWith('2026-11-'));
      const hasOctober = hasStoredScheduleMonth(parsed, cellChanges, '2026-10');
      const octSeed = hasOctober ? [] : seed.filter(s => s.date.startsWith('2026-10-'));
      
      const merged = applyPendingScheduleWrite(
        { assignments: [...parsed, ...octSeed, ...novSeed] }, pendingScheduleWriteRef.current,
      ).assignments || [];
      localStorage.setItem(STORAGE_KEYS.ASSIGNMENTS, JSON.stringify(merged));
      return merged;
    } catch {
      return applyPendingScheduleWrite(
        { assignments: generateInitialAssignments() }, pendingScheduleWriteRef.current,
      ).assignments || [];
    }
  });

  const [swapRequests, setSwapRequests] = useState<SwapRequest[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.SWAPS);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [scheduleRequests, setScheduleRequests] = useState<ScheduleRequest[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.REQUESTS);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [operations,setOperations]=useState<Operations>({});
  const [attendanceIncidents, setAttendanceIncidents] = useState<AttendanceIncident[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.INCIDENTS);
      if (saved) return JSON.parse(saved);
      return [
        {
          id: 'inc-1',
          providerId: 'prov-2',
          date: '2026-10-08',
          type: 'atestado_medico',
          certificateNumber: 'CRM-18920 / CID J06',
          reason: 'Atestado Médico (2 dias - sintomas gripais)',
          registeredByRole: 'supervisor',
          status: 'abonado',
          createdAt: '2026-10-08T08:30:00Z',
        },
        {
          id: 'inc-2',
          providerId: 'prov-1',
          date: '2026-10-02',
          type: 'atraso',
          durationMinutes: 25,
          reason: 'Atraso de 25 min devido a retenção no trânsito',
          registeredByRole: 'supervisor',
          status: 'registrado',
          createdAt: '2026-10-02T07:25:00Z',
        },
        {
          id: 'inc-3',
          providerId: 'prov-3',
          date: '2026-10-14',
          type: 'hora_extra',
          durationMinutes: 120,
          reason: 'Cobertura de emergência no setor (+2 horas extras)',
          registeredByRole: 'supervisor',
          status: 'registrado',
          createdAt: '2026-10-14T21:00:00Z',
        },
      ];
    } catch {
      return [];
    }
  });

  // Team Feedbacks State (Diário do Gestor)
  const [teamFeedbacks, setTeamFeedbacks] = useState<TeamFeedback[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.TEAM_FEEDBACKS);
      if (saved) return JSON.parse(saved);
      return [
        {
          id: 'fb-1',
          providerId: 'prov-5',
          providerName: 'REGIANE JUCA DE CARVALHO',
          date: '2026-11-07',
          type: 'elogio',
          title: 'Excelente atuação na fila OPA e encaixes',
          notes: 'Demonstrou muita proatividade e agilidade na gestão da fila de encaixes do final de semana, com resolução rápida das demandas sem acúmulo.',
          shiftContext: 'Plantão FDS Home',
          createdAt: '2026-11-07T14:30:00Z',
        },
        {
          id: 'fb-2',
          providerId: 'prov-4',
          providerName: 'PATRICIA VIEIRA DA CONCEICAO',
          date: '2026-11-07',
          type: 'elogio',
          title: 'Ótima cobertura no Full Grupo',
          notes: 'Manteve a comunicação clara, paciente e assertiva com todos os prestadores da escala durante o sábado.',
          shiftContext: 'Plantão FDS Home',
          createdAt: '2026-11-07T16:00:00Z',
        },
      ];
    } catch {
      return [];
    }
  });

  const [shiftSaleOffers, setShiftSaleOffers] = useState<ShiftSaleOffer[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.SHIFT_SALES);
      if (saved) {
        const parsed = JSON.parse(saved);
        // Filter out initial mock sale-1
        return parsed.filter((o: ShiftSaleOffer) => o.id !== 'sale-1');
      }
      return [];
    } catch {
      return [];
    }
  });

  const [announcements, setAnnouncements] = useState<Array<{
    id: string;
    title: string;
    message: string;
    priority: 'normal' | 'urgent';
    authorName: string;
    createdAt: string;
  }>>(() => {
    try {
      const saved = localStorage.getItem('escalapro_announcements_v1');
      if (saved) return JSON.parse(saved);
      return [
        {
          id: 'ann-1',
          title: 'Bem-vindo ao Sistema OminiHub',
          message: 'Novo painel unificado de plantões, trocas, repasses PJ e mural de avisos ativo para todos os prestadores.',
          priority: 'normal',
          authorName: 'Liderança',
          createdAt: new Date().toISOString(),
        }
      ];
    } catch {
      return [];
    }
  });

  const addAnnouncement = (data: { title: string; message: string; priority: 'normal' | 'urgent'; authorName: string }) => {
    const newItem = {
      id: `ann-${Date.now()}`,
      ...data,
      createdAt: new Date().toISOString(),
    };
    const updated = [newItem, ...announcements];
    setAnnouncements(updated);
    localStorage.setItem('escalapro_announcements_v1', JSON.stringify(updated));
    syncToFirebase({ announcements: updated } as any);
  };

  const deleteAnnouncement = (id: string) => {
    const updated = announcements.filter(a => a.id !== id);
    setAnnouncements(updated);
    localStorage.setItem('escalapro_announcements_v1', JSON.stringify(updated));
    syncToFirebase({ announcements: updated } as any);
  };

  // Weekend Schedule View State & Actions
  const [weekendColumns, setWeekendColumns] = useState<WeekendColumn[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.WEEKEND_COLUMNS);
      return saved ? JSON.parse(saved) : INITIAL_WEEKEND_COLUMNS;
    } catch {
      return INITIAL_WEEKEND_COLUMNS;
    }
  });

  const [weekendAssignments, setWeekendAssignments] = useState<Record<string, Record<string, string>>>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.WEEKEND_ASSIGNMENTS);
      return applyPendingScheduleWrite(
        { weekendAssignments: saved ? JSON.parse(saved) : INITIAL_WEEKEND_ASSIGNMENTS },
        pendingScheduleWriteRef.current,
      ).weekendAssignments || {};
    } catch {
      return applyPendingScheduleWrite(
        { weekendAssignments: INITIAL_WEEKEND_ASSIGNMENTS }, pendingScheduleWriteRef.current,
      ).weekendAssignments || {};
    }
  });

  const addWeekendColumn = (name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const newCol: WeekendColumn = {
      id: `col-${Date.now()}`,
      name: trimmed,
    };
    const updated = [...weekendColumns, newCol];
    setWeekendColumns(updated);
    try {
      localStorage.setItem(STORAGE_KEYS.WEEKEND_COLUMNS, JSON.stringify(updated));
    } catch (_) {}
    syncToFirebase({ weekendColumns: updated } as any);
  };

  const renameWeekendColumn = (columnId: string, newName: string) => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    const updated = weekendColumns.map(col => col.id === columnId ? { ...col, name: trimmed } : col);
    setWeekendColumns(updated);
    try {
      localStorage.setItem(STORAGE_KEYS.WEEKEND_COLUMNS, JSON.stringify(updated));
    } catch (_) {}
    syncToFirebase({ weekendColumns: updated } as any);
  };

  const deleteWeekendColumn = (columnId: string) => {
    const updated = weekendColumns.filter(col => col.id !== columnId);
    setWeekendColumns(updated);
    try {
      localStorage.setItem(STORAGE_KEYS.WEEKEND_COLUMNS, JSON.stringify(updated));
    } catch (_) {}
    syncToFirebase({ weekendColumns: updated } as any);
  };

  const updateWeekendCell = (dateStr: string, columnId: string, value: string) => {
    const daySlots = { ...(weekendAssignments[dateStr] || {}) };
    if (!value.trim()) {
      delete daySlots[columnId];
    } else {
      daySlots[columnId] = value.trim();
    }
    const updated = { ...weekendAssignments, [dateStr]: daySlots };
    setWeekendAssignments(updated);
    try {
      localStorage.setItem(STORAGE_KEYS.WEEKEND_ASSIGNMENTS, JSON.stringify(updated));
    } catch (error) {
      console.warn('Não foi possível salvar a escala localmente:', error);
    }
    void syncToFirebase({ weekendAssignments: updated });
  };

  const clearWeekendCell = (dateStr: string, columnId: string) => {
    updateWeekendCell(dateStr, columnId, '');
  };

  const clonePreviousMonthWeekendSchedule = (targetYear: number, targetMonthIndex: number): number => {
    let prevYear = targetYear;
    let prevMonthIndex = targetMonthIndex - 1;
    if (prevMonthIndex < 0) {
      prevMonthIndex = 11;
      prevYear--;
    }

    // Collect weekend dates for previous month
    const prevDaysInMonth = new Date(prevYear, prevMonthIndex + 1, 0).getDate();
    const prevWeekendDates: string[] = [];
    for (let d = 1; d <= prevDaysInMonth; d++) {
      const dayOfWeek = new Date(prevYear, prevMonthIndex, d).getDay();
      if (dayOfWeek === 0 || dayOfWeek === 6) {
        prevWeekendDates.push(`${prevYear}-${String(prevMonthIndex + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
      }
    }

    // Collect weekend dates for target month
    const targetDaysInMonth = new Date(targetYear, targetMonthIndex + 1, 0).getDate();
    const targetWeekendDates: string[] = [];
    for (let d = 1; d <= targetDaysInMonth; d++) {
      const dayOfWeek = new Date(targetYear, targetMonthIndex, d).getDay();
      if (dayOfWeek === 0 || dayOfWeek === 6) {
        targetWeekendDates.push(`${targetYear}-${String(targetMonthIndex + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
      }
    }

    if (targetWeekendDates.length === 0) return 0;

    let appliedCount = 0;
    const updatedAssignments = { ...weekendAssignments };

    targetWeekendDates.forEach((targetDateStr, idx) => {
      if (prevWeekendDates.length > 0) {
        const sourceDateStr = prevWeekendDates[idx % prevWeekendDates.length];
        const sourceDayAssignments = weekendAssignments[sourceDateStr];

        if (sourceDayAssignments && Object.keys(sourceDayAssignments).length > 0) {
          updatedAssignments[targetDateStr] = { ...sourceDayAssignments };
          appliedCount += Object.keys(sourceDayAssignments).length;
        }
      }
    });

    setWeekendAssignments(updatedAssignments);
    try {
      localStorage.setItem(STORAGE_KEYS.WEEKEND_ASSIGNMENTS, JSON.stringify(updatedAssignments));
    } catch (_) {}
    syncToFirebase({ weekendAssignments: updatedAssignments });

    return appliedCount;
  };

  // Sync role with leader authentication
  useEffect(() => {
    if (isLeaderAuthenticated) {
      setRoleState('supervisor');
    } else {
      setRoleState('provider');
    }
  }, [isLeaderAuthenticated]);

  // Immediate mount synchronization to guarantee clean September and clean notes
  useEffect(() => {
    const seed = generateInitialAssignments();
    setAssignments(current => {
      let clean = current
        .filter(a => a.date && !a.date.startsWith('2026-09-'))
        .map(a => {
          // Remove default mock note text so cells are completely clean
          if (a.notes === 'Cobertura especial confirmada') {
            const { notes, ...rest } = a;
            return rest as ShiftAssignment;
          }
          return a;
        });

      const hasNovember = hasStoredScheduleMonth(clean, cellChanges, '2026-11');
      const novSeed = hasNovember ? [] : seed.filter(s => s.date.startsWith('2026-11-'));
      const hasOct = hasStoredScheduleMonth(clean, cellChanges, '2026-10');
      const octSeed = hasOct ? [] : seed.filter(s => s.date.startsWith('2026-10-'));
      const finalAssignments = [...clean, ...octSeed, ...novSeed];
      
      try {
        localStorage.setItem(STORAGE_KEYS.ASSIGNMENTS, JSON.stringify(finalAssignments));
      } catch (_) {}

      return finalAssignments;
    });
  }, []);

  // Real-time Firebase Listener
  useEffect(() => {
    const scheduleDocRef = doc(db, 'schedule_store', 'main');
    setIsSyncing(true);

    const unsubscribe = onSnapshot(
      scheduleDocRef,
      (docSnap) => {
        setIsSyncing(false);
        if (!docSnap.metadata.fromCache && !docSnap.metadata.hasPendingWrites) countSync('reads');
        if (docSnap.exists()) {
          pendingScheduleWriteRef.current = readPendingScheduleWrite();
          setPendingScheduleWrite(pendingScheduleWriteRef.current);
          const data: DocumentData = applyPendingScheduleWrite(docSnap.data(), pendingScheduleWriteRef.current);
          setOperations(data.pjOperations || {});
          if (data.cellChanges && typeof data.cellChanges === 'object') {
            recordChanges(data.cellChanges);
            cellChangesRef.current = data.cellChanges;
            setCellChanges(data.cellChanges);
            localStorage.setItem(STORAGE_KEYS.CELL_CHANGES, JSON.stringify(data.cellChanges));
          }
          let purgedProviderIds = new Set<string>();
          if (data.providers && Array.isArray(data.providers)) {
            const { cleaned, removedIds } = sanitizeAttendantProviders(data.providers);
            purgedProviderIds = removedIds;
            setProviders(cleaned);
            localStorage.setItem(STORAGE_KEYS.PROVIDERS, JSON.stringify(cleaned));

            if (removedIds.size > 0) {
              // Clear active/auth provider pointer if it was pointing to a purged leader/Macos profile
              setAuthenticatedProviderId((curr) => (curr && removedIds.has(curr) ? null : curr));
              setActiveProviderIdState((curr) => (curr && removedIds.has(curr) ? null : curr));
              // Permanently write cleaned providers back to Firestore so 'Macos' / 'prov-gestor-*' never return
              const signature = serializeJson(data.providers);
              if (providerCleanupAttemptRef.current !== signature) {
                providerCleanupAttemptRef.current = signature;
                void syncToFirebase({ providers: cleaned }, true);
              }
            } else {
              providerCleanupAttemptRef.current = null;
            }
          }
          if (data.assignments && Array.isArray(data.assignments)) {
            let loadedAssignments = data.assignments.filter(
              (a: any) =>
                a.date &&
                !a.date.startsWith('2026-09-') &&
                !purgedProviderIds.has(a.providerId)
            );
            const seedAssignments = generateInitialAssignments();
            const hasNovember = hasStoredScheduleMonth(loadedAssignments, data.cellChanges || {}, '2026-11');
            const novSeed = hasNovember ? [] : seedAssignments.filter(a => a.date && a.date.startsWith('2026-11-'));
            const hasOctober = hasStoredScheduleMonth(loadedAssignments, data.cellChanges || {}, '2026-10');
            const octSeed = hasOctober ? [] : seedAssignments.filter(a => a.date && a.date.startsWith('2026-10-'));
            
            loadedAssignments = [...loadedAssignments, ...octSeed, ...novSeed];
            
            setAssignments(loadedAssignments);
            localStorage.setItem(STORAGE_KEYS.ASSIGNMENTS, JSON.stringify(loadedAssignments));
          }
          if (data.leaderAccounts && Array.isArray(data.leaderAccounts)) {
            const cleanedLeaders = (data.leaderAccounts as LeaderAccount[]).filter(
              (acc) => acc && acc.name?.trim().toLowerCase() !== 'macos'
            );
            setLeaderAccounts(cleanedLeaders);
            try {
              localStorage.setItem(STORAGE_KEYS.LEADER_ACCOUNTS, JSON.stringify(cleanedLeaders));
            } catch (_) {}
          }
          if (data.swapRequests && Array.isArray(data.swapRequests)) {
            setSwapRequests(data.swapRequests);
            localStorage.setItem(STORAGE_KEYS.SWAPS, JSON.stringify(data.swapRequests));
          }
          if (data.scheduleRequests && Array.isArray(data.scheduleRequests)) {
            setScheduleRequests(data.scheduleRequests);
            localStorage.setItem(STORAGE_KEYS.REQUESTS, JSON.stringify(data.scheduleRequests));
          }
          if (data.attendanceIncidents && Array.isArray(data.attendanceIncidents)) {
            setAttendanceIncidents(data.attendanceIncidents);
            localStorage.setItem(STORAGE_KEYS.INCIDENTS, JSON.stringify(data.attendanceIncidents));
          }
          if (data.shiftSaleOffers && Array.isArray(data.shiftSaleOffers)) {
            const cleanSales = data.shiftSaleOffers.filter((o: any) => o.id !== 'sale-1');
            setShiftSaleOffers(cleanSales);
            localStorage.setItem(STORAGE_KEYS.SHIFT_SALES, JSON.stringify(cleanSales));
          }
          if (data.publishedMonths && typeof data.publishedMonths === 'object') {
            setPublishedMonths(data.publishedMonths);
            localStorage.setItem(STORAGE_KEYS.PUBLISHED_MONTHS, JSON.stringify(data.publishedMonths));
          }
          if (data.leaderPin) {
            setLeaderPin(data.leaderPin);
            localStorage.setItem(STORAGE_KEYS.LEADER_PIN, data.leaderPin);
          }
          if (data.weekendColumns && Array.isArray(data.weekendColumns)) {
            setWeekendColumns(data.weekendColumns);
            try {
              localStorage.setItem(STORAGE_KEYS.WEEKEND_COLUMNS, JSON.stringify(data.weekendColumns));
            } catch (_) {}
          }
          if (data.weekendAssignments && typeof data.weekendAssignments === 'object') {
            setWeekendAssignments(data.weekendAssignments);
            try {
              localStorage.setItem(STORAGE_KEYS.WEEKEND_ASSIGNMENTS, JSON.stringify(data.weekendAssignments));
            } catch (_) {}
          }
          if (data.teamFeedbacks && Array.isArray(data.teamFeedbacks)) {
            setTeamFeedbacks(data.teamFeedbacks);
            try {
              localStorage.setItem(STORAGE_KEYS.TEAM_FEEDBACKS, JSON.stringify(data.teamFeedbacks));
            } catch (_) {}
          }
          if (data.announcements && Array.isArray(data.announcements)) {
            setAnnouncements(data.announcements);
            try {
              localStorage.setItem('escalapro_announcements_v1', JSON.stringify(data.announcements));
            } catch (_) {}
          }

          // Hydrate & sync Regional Technicians, Pontos Fixos, Evaluations & Central Operacional
          applyIncomingCloudSnapshot(data);
          seedMissingCloudOperationalFields(data);

          if (data.updatedAt) {
            setLastUpdatedAt(data.updatedAt);
            localStorage.setItem(STORAGE_KEYS.LAST_UPDATED, data.updatedAt);
          }
          if (data.lastUpdatedBy) {
            setLastUpdatedByState(data.lastUpdatedBy);
            localStorage.setItem(STORAGE_KEYS.LAST_UPDATED_BY, data.lastUpdatedBy);
          }
        } else if (!docSnap.metadata.fromCache) {
          // A cache miss while offline must never replace an existing schedule with seeds.
          // Document does not exist on the server: seed Firebase
          const nowStr = new Date().toISOString();
          const initialData = {
            providers: INITIAL_PROVIDERS,
            assignments: generateInitialAssignments(),
            swapRequests: [],
            scheduleRequests: [],
            leaderPin: '1234',
            updatedAt: nowStr,
            lastUpdatedBy: 'Sistema'
          };
          runTransaction(db, async transaction => {
            const existing = await transaction.get(scheduleDocRef);
            if (!existing.exists()) transaction.set(scheduleDocRef, initialData);
          }, { maxAttempts: 1 }).catch(err => {
            console.error('Error seeding Firebase:', err);
          });
          setLastUpdatedAt(nowStr);
          setLastUpdatedByState('Sistema');
        }
      },
      (error) => {
        console.warn('Firebase sync warning (offline or initializing):', error);
        setIsSyncing(false);
      }
    );

    return () => unsubscribe();
  }, []);

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: null,
    },
    operationType,
    path
  };
  const errorJson = JSON.stringify(errInfo);
  console.error('Firestore Error: ', errorJson);
  throw new Error(errorJson);
}

  // Helper to push updates to Firebase
  const syncToFirebase = async (updates: {
    providers?: Provider[];
    assignments?: ShiftAssignment[];
    swapRequests?: SwapRequest[];
    scheduleRequests?: ScheduleRequest[];
    attendanceIncidents?: AttendanceIncident[];
    shiftSaleOffers?: ShiftSaleOffer[];
    leaderPin?: string;
    leaderAccounts?: LeaderAccount[];
    publishedMonths?: Record<string, boolean>;
    weekendColumns?: WeekendColumn[];
    weekendAssignments?: Record<string, Record<string, string>>;
    teamFeedbacks?: TeamFeedback[];
    announcements?: Array<{
      id: string;
      title: string;
      message: string;
      priority: 'normal' | 'urgent';
      authorName: string;
      createdAt: string;
    }>;
  }, forceWrite = false): Promise<boolean> => {
    try {
      if (!forceWrite) {
        const comparableAssignment = ({ updatedAt, ...assignment }: ShiftAssignment) => ({
          ...assignment,
          workModality: assignment.workModality || 'presencial',
          notes: assignment.notes?.trim() || '',
          acknowledgedByProvider: Boolean(assignment.acknowledgedByProvider),
        });
        const current: Record<string, unknown> = {
          providers, assignments: assignments.map(comparableAssignment),
          swapRequests, scheduleRequests, attendanceIncidents, shiftSaleOffers,
          leaderPin, leaderAccounts, publishedMonths, weekendColumns, weekendAssignments,
          teamFeedbacks, announcements,
        };
        updates = Object.fromEntries(Object.entries(updates).filter(([field, value]) => {
          const requested = field === 'assignments'
            ? (value as ShiftAssignment[]).map(comparableAssignment)
            : value;
          return !jsonValuesEqual(current[field], requested);
        })) as typeof updates;
        if (Object.keys(updates).length === 0) return true;
      }
      const scheduleDocRef = doc(db, 'schedule_store', 'main');
      const nowStr = new Date().toISOString();
      const activeLeader = isLeaderAuthenticated
        ? leaderName || 'Líder'
        : providers.find(provider => provider.id === authenticatedProviderId)?.name || 'Operador';
      const changes = {
        ...(updates.assignments
          ? collectAssignmentChanges(assignments, updates.assignments, shiftTypes, departments, nowStr, activeLeader)
          : {}),
        ...(updates.weekendAssignments
          ? collectWeekendChanges(weekendAssignments, updates.weekendAssignments, nowStr, activeLeader)
          : {}),
      };
      if(Object.keys(changes).some(k=>publishedMonths['closed-'+k.split(':').pop()?.slice(0,7)])){
        setAssignments(assignments);
        setWeekendAssignments(weekendAssignments);
        alert('Mês fechado. Reabra com justificativa antes de editar.');
        return false;
      }
      if (Object.keys(changes).length > 0) {
        recordChanges(changes);
        cellChangesRef.current = { ...cellChangesRef.current, ...changes };
        setCellChanges(cellChangesRef.current);
        localStorage.setItem(STORAGE_KEYS.CELL_CHANGES, JSON.stringify(cellChangesRef.current));
      }
      const payload = sanitizeForFirestore({
        updatedAt: nowStr,
        lastUpdatedBy: activeLeader,
        ...updates,
        ...(Object.keys(changes).length > 0 ? { cellChanges: changes } : {}),
      });
      setLastUpdatedAt(nowStr);
      setLastUpdatedByState(activeLeader);
      localStorage.setItem(STORAGE_KEYS.LAST_UPDATED, nowStr);
      localStorage.setItem(STORAGE_KEYS.LAST_UPDATED_BY, activeLeader);
      if (updates.assignments || updates.weekendAssignments) {
        const pending = mergePendingScheduleWrite(
          readPendingScheduleWrite(),
          { assignments, weekendAssignments },
          payload,
        );
        pendingScheduleWriteRef.current = pending;
        setPendingScheduleWrite(pending);
        storePendingScheduleWrite(pending);
        const local = applyPendingScheduleWrite({ assignments, weekendAssignments }, pending);
        if (local.assignments) {
          setAssignments(local.assignments);
          localStorage.setItem(STORAGE_KEYS.ASSIGNMENTS, JSON.stringify(local.assignments));
        }
        if (local.weekendAssignments) {
          setWeekendAssignments(local.weekendAssignments);
          localStorage.setItem(STORAGE_KEYS.WEEKEND_ASSIGNMENTS, JSON.stringify(local.weekendAssignments));
        }
        return flushPendingScheduleWrites();
      }
      countSync("writes");
      await setDoc(scheduleDocRef, payload, { merge: true });
      return true;
    } catch (e: any) {
      const errStr = String(e?.message || e);
      if (
        errStr.includes('resource-exhausted') ||
        errStr.includes('Quota') ||
        errStr.includes('quota') ||
        errStr.includes('permission-denied') ||
        errStr.includes('Missing or insufficient permissions')
      ) {
        console.warn('Firestore sync skipped (offline/unauthenticated or quota); kept in localStorage.');
        return false;
      }
      console.warn('Failed to sync to Firebase:', e);
      return false;
    }
  };

  async function flushPendingScheduleWrites(): Promise<boolean> {
    if (scheduleWriteInFlight.current || Date.now() < scheduleRetryAfter.current) return false;
    const pending = readPendingScheduleWrite();
    pendingScheduleWriteRef.current = pending;
    setPendingScheduleWrite(pending);
    if (!pending) return true;
    scheduleWriteInFlight.current = true;
    setIsSavingSchedule(true);
    try {
      const ref = doc(db, 'schedule_store', 'main');
      await runTransaction(db, async transaction => {
        const snapshot = await transaction.get(ref);
        countSync('reads');
        const remote=snapshot.data() || {};
        for(const [key,change] of Object.entries(pending.fields.cellChanges||{})){
          if(remote.publishedMonths?.['closed-'+key.split(':').pop()?.slice(0,7)]) throw new Error('Mês fechado');
          const latest=remote.cellChanges?.[key];
          if(latest && latest.changedAt>change.changedAt && latest.after!==change.after)
            throw new Error('Conflito remoto');
        }
        const payload = pendingSchedulePayload(remote, pending);
        const touched=new Set(Object.keys(pending.fields.cellChanges||{}));
        const seen=new Set<string>();
        for(const a of payload.assignments||[]){
          const k=a.providerId+':'+a.date;
          if(!touched.has(k)) continue;
          if(seen.has(k)) throw new Error('Conflito remoto');
          seen.add(k);
        }
        for(const row of (remote.assignments||[]) as ShiftAssignment[]){
          if(Object.hasOwn(pending.assignments,row.id) && row.providerId && !touched.has(row.providerId+':'+row.date) &&
             pending.assignments[row.id]?.providerId!==row.providerId) throw new Error('Conflito remoto');
        }
        countSync('writes');
        transaction.set(ref, sanitizeForFirestore(payload), { merge: true });
      }, { maxAttempts: 1 });
      const current = readPendingScheduleWrite();
      const remaining = current ? acknowledgePendingScheduleWrite(current, pending) : null;
      storePendingScheduleWrite(remaining);
      pendingScheduleWriteRef.current = remaining;
      setPendingScheduleWrite(remaining);
      setScheduleSyncError(null);
      scheduleRetryAfter.current = 0;
      return true;
    } catch (error: any) {
      const quotaExceeded = error?.code === 'resource-exhausted';
      setScheduleSyncError(error?.message==='Conflito remoto' || error?.message==='Mês fechado'
        ? 'Há uma alteração mais recente ou um mês fechado. Confira a escala com o gestor antes de reenviar.'
        : quotaExceeded
        ? 'A cota diária do Firebase foi atingida. As alterações estão salvas neste navegador e aguardam sincronização.'
        : 'Não foi possível sincronizar. As alterações estão salvas neste navegador para uma nova tentativa.');
      scheduleRetryAfter.current = Date.now() + (quotaExceeded ? 60 * 60 * 1000 : 60 * 1000);
      console.warn('Alterações da escala aguardando sincronização:', error);
      return false;
    } finally {
      scheduleWriteInFlight.current = false;
      setIsSavingSchedule(false);
      if (pendingScheduleWriteRef.current && scheduleRetryAfter.current === 0) {
        window.setTimeout(() => void flushPendingScheduleWrites(), 300);
      }
    }
  }

  const resolvePending=()=>{
    if(!isLeaderAuthenticated || scheduleWriteInFlight.current) return;
    const pending=readPendingScheduleWrite();
    if(!pending || !confirm('Usar a versão do servidor para todas as edições pendentes da escala? Uma cópia das pendências ficará guardada neste navegador.')) return;
    localStorage.setItem('escala.conflict.'+Date.now(),JSON.stringify(pending));
    storePendingScheduleWrite(null);
    window.location.reload();
  };
  const retryScheduleSync = () => {
    scheduleRetryAfter.current = 0;
    void flushPendingScheduleWrites();
  };

  useEffect(() => {
    const retry = () => void flushPendingScheduleWrites();
    const syncPendingFromOtherTab = (event: StorageEvent) => {
      if (event.key !== PENDING_SCHEDULE_KEY) return;
      const pending = readPendingScheduleWrite();
      pendingScheduleWriteRef.current = pending;
      setPendingScheduleWrite(pending);
      if (pending) {
        setAssignments(current =>
          applyPendingScheduleWrite({ assignments: current }, pending).assignments || current
        );
        setWeekendAssignments(current =>
          applyPendingScheduleWrite({ weekendAssignments: current }, pending).weekendAssignments || current
        );
        setCellChanges(current => ({ ...current, ...pending.fields.cellChanges }));
      }
    };
    retry();
    window.addEventListener('online', retry);
    window.addEventListener('storage', syncPendingFromOtherTab);
    const timer = window.setInterval(retry, 60_000);
    return () => {
      window.removeEventListener('online', retry);
      window.removeEventListener('storage', syncPendingFromOtherTab);
      window.clearInterval(timer);
    };
  }, []);

  // Local storage save backups
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.PROVIDERS, JSON.stringify(providers));
  }, [providers]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.ASSIGNMENTS, JSON.stringify(assignments));
  }, [assignments]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.SWAPS, JSON.stringify(swapRequests));
  }, [swapRequests]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.REQUESTS, JSON.stringify(scheduleRequests));
  }, [scheduleRequests]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.SHIFT_SALES, JSON.stringify(shiftSaleOffers));
  }, [shiftSaleOffers]);

  // Leader Authentication Methods (Leaders NEVER enter the schedule `providers` list)
  const authenticateLeader = (name: string, pin: string): boolean => {
    const cleanPin = pin.trim();
    const cleanName = name.trim();
    if (!cleanPin || !cleanName) return false;

    const currentStoredPin = localStorage.getItem(STORAGE_KEYS.LEADER_PIN) || leaderPin || '';
    const currentStoredName = localStorage.getItem(STORAGE_KEYS.LEADER_NAME) || leaderName || '';

    const matchingLeaderAccount = leaderAccounts.find(
      (acc) => acc.name.trim().toLowerCase() === cleanName.toLowerCase()
    );

    const isMatchingAccountPin = Boolean(
      matchingLeaderAccount && matchingLeaderAccount.pin.trim() === cleanPin
    );
    const isMasterPin = cleanPin === currentStoredPin.trim() || cleanPin === leaderPin.trim();
    const isConfiguredLeaderName = Boolean(
      (currentStoredName && currentStoredName.toLowerCase() === cleanName.toLowerCase()) ||
      (leaderName && leaderName.toLowerCase() === cleanName.toLowerCase())
    );

    const isAuthorized = Boolean(
      isMatchingAccountPin ||
      (leaderAccounts.length===0 && isConfiguredLeaderName && isMasterPin) ||
      (!currentStoredName && leaderAccounts.length === 0 && isMasterPin)
    );

    if (!isAuthorized) {
      return false;
    }

    const finalLeaderName = (matchingLeaderAccount?.name || cleanName).toUpperCase();
    setIsLeaderAuthenticated(true);
    setRoleState('supervisor');
    setLeaderName(finalLeaderName);

    sessionStorage.setItem(STORAGE_KEYS.LEADER_AUTH, 'true');
    sessionStorage.setItem(STORAGE_KEYS.LEADER_NAME, finalLeaderName);
    localStorage.setItem(STORAGE_KEYS.LEADER_NAME, finalLeaderName);
    return true;
  };

  // Register Leader Account & PIN (First Access — NEVER creates a row in `providers` / schedule!)
  const registerLeader = async (name: string, pin: string): Promise<boolean> => {
    const cleanPin = pin.trim();
    const {auth}=await import('../lib/firebase');
    if(!auth.currentUser?.emailVerified || auth.currentUser.email!=='jfs10219@hotmail.com') return false;
    const cleanName = name.trim().toUpperCase();
    if (!cleanPin || !cleanName || cleanPin.length !== 4) return false;

    setLeaderPin(cleanPin);
    setLeaderName(cleanName);
    setIsLeaderAuthenticated(true);
    setRoleState('supervisor');

    localStorage.setItem(STORAGE_KEYS.LEADER_PIN, cleanPin);
    localStorage.setItem(STORAGE_KEYS.LEADER_NAME, cleanName);
    sessionStorage.setItem(STORAGE_KEYS.LEADER_AUTH, 'true');
    sessionStorage.setItem(STORAGE_KEYS.LEADER_NAME, cleanName);

    const existingIdx = leaderAccounts.findIndex(
      (acc) => acc.name.trim().toUpperCase() === cleanName
    );
    let updatedAccounts: LeaderAccount[];
    if (existingIdx >= 0) {
      updatedAccounts = leaderAccounts.map((acc, i) =>
        i === existingIdx ? { ...acc, name: cleanName, pin: cleanPin } : acc
      );
    } else {
      updatedAccounts = [
        ...leaderAccounts,
        {
          id: `leader-${Date.now()}`,
          name: cleanName,
          pin: cleanPin,
          createdAt: new Date().toISOString(),
        },
      ];
    }

    setLeaderAccounts(updatedAccounts);
    try {
      localStorage.setItem(STORAGE_KEYS.LEADER_ACCOUNTS, JSON.stringify(updatedAccounts));
    } catch (_) {}

    await syncToFirebase({ leaderPin: cleanPin, leaderAccounts: updatedAccounts });
    return true;
  };

  const updateLeaderProfile = async (updates: {
    name?: string;
    whatsapp?: string;
    pin?: string;
  }): Promise<boolean> => {
    if (!isLeaderAuthenticated) return false;

    const currentNameUpper = (leaderName || 'GESTOR').trim().toUpperCase();
    const nextName = updates.name ? updates.name.trim().toUpperCase() : currentNameUpper;
    const nextPin = updates.pin && /^\d{4}$/.test(updates.pin.trim()) ? updates.pin.trim() : leaderPin;

    if (updates.name) {
      setLeaderName(nextName);
      sessionStorage.setItem(STORAGE_KEYS.LEADER_NAME, nextName);
      localStorage.setItem(STORAGE_KEYS.LEADER_NAME, nextName);
    }
    if (updates.pin && /^\d{4}$/.test(updates.pin.trim())) {
      setLeaderPin(nextPin);
      localStorage.setItem(STORAGE_KEYS.LEADER_PIN, nextPin);
    }

    const existingIdx = leaderAccounts.findIndex(
      (acc) => acc.name.trim().toUpperCase() === currentNameUpper
    );
    let updatedAccounts: LeaderAccount[];
    if (existingIdx >= 0) {
      updatedAccounts = leaderAccounts.map((acc, i) =>
        i === existingIdx
          ? {
              ...acc,
              name: nextName,
              pin: nextPin,
              ...(updates.whatsapp !== undefined ? { whatsapp: updates.whatsapp.trim() } : {}),
            }
          : acc
      );
    } else {
      updatedAccounts = [
        ...leaderAccounts,
        {
          id: `leader-${Date.now()}`,
          name: nextName,
          pin: nextPin,
          whatsapp: updates.whatsapp?.trim(),
          createdAt: new Date().toISOString(),
        },
      ];
    }

    setLeaderAccounts(updatedAccounts);
    try {
      localStorage.setItem(STORAGE_KEYS.LEADER_ACCOUNTS, JSON.stringify(updatedAccounts));
    } catch (_) {}

    await syncToFirebase({ leaderPin: nextPin, leaderAccounts: updatedAccounts });
    return true;
  };

  const logoutLeader = () => {
    void import('../lib/firebase').then(({auth})=>auth.signOut());
    past.current=[]; future.current=[];
    setIsLeaderAuthenticated(false);
    setRoleState('provider');
    setLeaderName(null);
    sessionStorage.removeItem(STORAGE_KEYS.LEADER_AUTH);
    sessionStorage.removeItem(STORAGE_KEYS.LEADER_NAME);
    localStorage.removeItem(STORAGE_KEYS.LEADER_NAME);
  };

  const changeLeaderPin = async (newPin: string): Promise<boolean> => {
    if (!newPin || newPin.trim().length < 4) return false;
    return updateLeaderProfile({ pin: newPin.trim() });
  };

  // Collaborator Authentication & PIN Methods (Hybrid Model)
  const authenticateProvider = (providerId: string, enteredPin?: string): boolean => {
    const prov = providers.find(p => p.id === providerId);
    if (!prov) return false;

    // If provider already has a PIN configured, it must match
    if (prov.pin) {
      if (!enteredPin || enteredPin.trim() !== prov.pin.trim()) {
        return false;
      }
    }

    setAuthenticatedProviderId(providerId);
    setActiveProviderIdState(providerId);
    localStorage.setItem(STORAGE_KEYS.AUTH_PROVIDER, providerId);
    sessionStorage.setItem(STORAGE_KEYS.AUTH_PROVIDER, providerId);
    return true;
  };

  const setupProviderPin = async (providerId: string, newPin: string): Promise<boolean> => {
    if (!newPin || newPin.trim().length !== 4) return false;
    const cleanPin = newPin.trim();

    const updatedProviders = providers.map(p => {
      if (p.id === providerId) {
        return { ...p, pin: cleanPin };
      }
      return p;
    });

    setProviders(updatedProviders);
    localStorage.setItem(STORAGE_KEYS.PROVIDERS, JSON.stringify(updatedProviders));

    setAuthenticatedProviderId(providerId);
    setActiveProviderIdState(providerId);
    localStorage.setItem(STORAGE_KEYS.AUTH_PROVIDER, providerId);
    sessionStorage.setItem(STORAGE_KEYS.AUTH_PROVIDER, providerId);

    try {
      await syncToFirebase({ providers: updatedProviders });
    } catch (e) {
      console.warn('Sync to Firebase failed, locally saved:', e);
    }
    return true;
  };

  const resetProviderPin = async (providerId: string): Promise<boolean> => {
    const updatedProviders = providers.map(p => {
      if (p.id === providerId) {
        const copy = { ...p };
        delete copy.pin;
        return copy;
      }
      return p;
    });

    setProviders(updatedProviders);
    localStorage.setItem(STORAGE_KEYS.PROVIDERS, JSON.stringify(updatedProviders));

    if (authenticatedProviderId === providerId) {
      setAuthenticatedProviderId(null);
      localStorage.removeItem(STORAGE_KEYS.AUTH_PROVIDER);
      sessionStorage.removeItem(STORAGE_KEYS.AUTH_PROVIDER);
    }

    try {
      await syncToFirebase({ providers: updatedProviders });
    } catch (e) {
      console.warn('Sync to Firebase failed, locally saved:', e);
    }
    return true;
  };

  const logoutProvider = () => {
    setAuthenticatedProviderId(null);
    setActiveProviderIdState(null);
    localStorage.removeItem(STORAGE_KEYS.AUTH_PROVIDER);
    sessionStorage.removeItem(STORAGE_KEYS.AUTH_PROVIDER);
    localStorage.removeItem(STORAGE_KEYS.ACTIVE_PROVIDER);
  };

  const updateProviderWhatsapp = async (providerId: string, whatsapp: string): Promise<void> => {
    const cleanPhone = whatsapp.trim();
    const updated = providers.map(p => {
      if (p.id === providerId) {
        return { ...p, whatsapp: cleanPhone, phone: cleanPhone };
      }
      return p;
    });
    setProviders(updated);
    localStorage.setItem(STORAGE_KEYS.PROVIDERS, JSON.stringify(updated));
    await syncToFirebase({ providers: updated });
  };

  const createShiftSaleOffer = async (data: {
    shiftAssignmentId: string;
    providerId: string;
    date: string;
    price: number;
    note?: string;
    sellerWhatsapp?: string;
  }): Promise<string> => {
    const seller = providers.find(p => p.id === data.providerId);
    if (closed(data.date) || !seller || (!isLeaderAuthenticated && authenticatedProviderId!==seller.id) ||
        !assignments.some(a=>a.id===data.shiftAssignmentId && a.providerId===seller.id && a.date===data.date && eligible(a,swapRequests)) ||
        shiftSaleOffers.some(o=>o.status==='available' && o.shiftAssignmentId===data.shiftAssignmentId)) return '';
    const newOffer: ShiftSaleOffer = {
      id: `sale-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      shiftAssignmentId: data.shiftAssignmentId,
      providerId: data.providerId,
      providerName: seller ? seller.name : 'Prestador',
      date: data.date,
      price: data.price,
      note: data.note,
      sellerWhatsapp: data.sellerWhatsapp || seller?.whatsapp,
      status: 'available',
      createdAt: new Date().toISOString(),
    };

    if(readPendingScheduleWrite()) throw new Error('Sincronize a escala antes de anunciar.');
    const ref=doc(db,'schedule_store','main');
    return runTransaction(db,async tx=>{
      const remote=(await tx.get(ref)).data();
      const offers:ShiftSaleOffer[]=remote?.shiftSaleOffers||[];
      if(!remote || remote.publishedMonths?.['closed-'+data.date.slice(0,7)] || remote.publishedMonths?.[data.date.slice(0,7)]===false ||
        !remote.assignments?.some((a:ShiftAssignment)=>a.id===data.shiftAssignmentId && a.providerId===seller.id && a.date===data.date && eligible(a,remote.swapRequests||[])) ||
        offers.some(o=>o.status==='available' && o.shiftAssignmentId===data.shiftAssignmentId)) return '';
      tx.set(ref,sanitizeForFirestore({shiftSaleOffers:[newOffer,...offers],updatedAt:newOffer.createdAt}),{merge:true});
      return newOffer.id;
    });
  };

  const buyShiftSaleOffer = async (offerId: string, buyerProviderId: string): Promise<boolean> => {
    if (!authenticatedProviderId || authenticatedProviderId!==buyerProviderId)
      throw new Error('Entre com seu perfil de atendente para assumir um plantão.');
    if (readPendingScheduleWrite()) throw new Error('Sincronize as alterações pendentes antes da compra.');
    const ref=doc(db,'schedule_store','main');
    await runTransaction(db, async tx=>{
      const remote=(await tx.get(ref)).data();
      const offers:ShiftSaleOffer[]=remote?.shiftSaleOffers || [];
      const offer=offers.find(o=>o.id===offerId);
      const buyer:Provider=remote?.providers?.find((p:Provider)=>p.id===buyerProviderId);
      if (!offer || !buyer || !remote) throw new Error('Oferta indisponível.');
      if (remote.publishedMonths?.['closed-'+offer.date.slice(0,7)] || remote.publishedMonths?.[offer.date.slice(0,7)]===false) throw new Error('Mês fechado.');
      if(remote.assignments?.some((r:ShiftAssignment)=>r.providerId===buyer.id && r.date===offer.date && r.notes?.includes('Semana de folga')) ||
          unavailable(Object.values(remote.pjOperations||{}),buyer.id,offer.date)) throw Error('Indisponibilidade registrada para esse dia.');
      const next=transfer(offer,buyer,remote.assignments,remote.swapRequests || []);
      const stamp=new Date().toISOString();
      const changes=collectAssignmentChanges(remote.assignments,next,shiftTypes,departments,stamp,buyer.name);
      tx.set(ref,sanitizeForFirestore({assignments:next,cellChanges:changes,updatedAt:stamp,lastUpdatedBy:buyer.name,
        shiftSaleOffers:offers.map(o=>o.id===offerId ? {...o,status:'sold',buyerProviderId,buyerProviderName:buyer.name,soldAt:stamp} : o)
      }),{merge:true});
    });
    return true;
  };

  const cancelShiftSaleOffer = async (offerId:string)=>{
    const ref=doc(db,'schedule_store','main');
    return runTransaction(db,async tx=>{
      const offers:ShiftSaleOffer[]=(await tx.get(ref)).data()?.shiftSaleOffers || [];
      const offer=offers.find(o=>o.id===offerId);
      if(!offer || offer.status!=='available' || (!isLeaderAuthenticated && offer.providerId!==authenticatedProviderId)) return false;
      tx.set(ref,{shiftSaleOffers:offers.map(o=>o.id===offerId?{...o,status:'cancelled'}:o),updatedAt:new Date().toISOString()},{merge:true});
      return true;
    }).catch(()=>false);
  };

  const setRole = (newRole: UserRole) => {
    if (newRole === 'supervisor' && !isLeaderAuthenticated) {
      return;
    }
    setRoleState(newRole);
  };

  const setActiveProviderId = (id: string | null) => {
    setActiveProviderIdState(id);
    if (id) {
      localStorage.setItem(STORAGE_KEYS.ACTIVE_PROVIDER, id);
    } else {
      localStorage.removeItem(STORAGE_KEYS.ACTIVE_PROVIDER);
    }
  };

  const setIsPublished = (published: boolean) => {
    setIsPublishedState(published);
    localStorage.setItem(STORAGE_KEYS.PUBLISHED, String(published));
  };

  const goToPreviousMonth = () => {
    if (currentMonthIndex === 0) {
      setCurrentMonthIndex(11);
      setCurrentYear(prev => prev - 1);
    } else {
      setCurrentMonthIndex(prev => prev - 1);
    }
  };

  const goToNextMonth = () => {
    if (currentMonthIndex === 11) {
      setCurrentMonthIndex(0);
      setCurrentYear(prev => prev + 1);
    } else {
      setCurrentMonthIndex(prev => prev + 1);
    }
  };

  const goToToday = () => {
    const now = new Date();
    setCurrentYear(now.getFullYear());
    setCurrentMonthIndex(now.getMonth());
  };

  const setMonthYear = (month: number, year: number) => {
    setCurrentMonthIndex(month);
    setCurrentYear(year);
  };

  const resetFilters = () => {
    setFilters({
      departmentId: 'all',
      providerId: 'all',
      shiftTypeId: 'all',
      onlyOpenSpots: false,
      searchQuery: '',
      teamGroup: 'all',
    });
  };

  // Add Assignment
  type Edit={before?:ShiftAssignment; after?:ShiftAssignment; owner:string};
  const past=useRef<Edit[]>([]);
  const future=useRef<Edit[]>([]);
  const closed=(date:string)=>!!publishedMonths['closed-'+date.slice(0,7)];
  const remember=(before?:ShiftAssignment,after?:ShiftAssignment)=>{
    past.current.push({before,after,owner:leaderName||''});
    future.current=[];
  };
  const undoEdit=(redo=false)=>{
    if(!isLeaderAuthenticated) return;
    const stack=redo?future:past;
    const edit=stack.current.at(-1);
    if(!edit || edit.owner!==(leaderName||'')) return;
    const source=redo?edit.before:edit.after;
    const target=redo?edit.after:edit.before;
    const cell=(source||target)!;
    if(closed(cell.date)) return;
    const current=assignments.find(a=>a.providerId===cell.providerId && a.date===cell.date);
    if(current && !reviewDay(current,target?.shiftTypeId==='st-t')) return;
    if(!jsonValuesEqual(current??null,source??null)) return alert('O dia mudou desde a edição. Confira o histórico.');
    const updated=assignments.filter(a=>a.id!==cell.id);
    if(target) updated.push(target);
    stack.current.pop();
    (redo?past:future).current.push(edit);
    setAssignments(updated);
    void syncToFirebase({assignments:updated});
  };
  function reviewDay(a:ShiftAssignment,work:boolean){
    const p=providers.find(p=>p.id===a.providerId);
    if(!p) return false;
    if(shiftSaleOffers.some(o=>o.status==='available' && o.shiftAssignmentId===a.id) ||
      swapRequests.some(r=>r.status==='pending_supervisor' && [r.requesterShiftId,r.targetShiftId].includes(a.id))){
      alert('Cancele a venda ou resolva a troca antes de editar este dia.');
      return false;
    }
    if(!work || a.shiftTypeId==='st-t') return true;
    const others=assignments.filter(row=>row.providerId===p.id && row.shiftTypeId==='st-t');
    const risks:string[]=[];
    if((p.regime||'12x36')==='12x36' && others.some(row=>Math.abs(Date.parse(row.date)-Date.parse(a.date))===86400000)) risks.push('descanso inferior a 36h');
    if(p.maxMonthlyHours && (others.filter(row=>row.date.slice(0,7)===a.date.slice(0,7)).length+1)*(p.regime==='5x2'?8:12)>p.maxMonthlyHours) risks.push('limite mensal excedido');
    return !risks.length || confirm(p.name+' · '+risks.join(', ')+'. Confirmar mesmo assim?');
  }
  const addAssignment = (data: Omit<ShiftAssignment, 'id' | 'createdAt'>): string => {
    if (!isLeaderAuthenticated || closed(data.date) || assignments.some(a=>a.providerId===data.providerId && a.date===data.date)) return '';
    const id = `shift-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    const newAssignment: ShiftAssignment = {
      ...data,
      id,
      createdAt: new Date().toISOString(),
    };
    if(!reviewDay({...newAssignment,shiftTypeId:''},newAssignment.shiftTypeId==='st-t')) return '';
    remember(undefined,newAssignment);
    const updated = [...assignments, newAssignment];
    setAssignments(updated);
    syncToFirebase({ assignments: updated });
    return id;
  };

  // Update Assignment
  const updateAssignment = (id: string, updates: Partial<ShiftAssignment>) => {
    const before=assignments.find(a=>a.id===id);
    if(!before || closed(before.date)) return;
    if (!isLeaderAuthenticated || !reviewDay(before,updates.shiftTypeId==='st-t')) return;
    const updated = assignments.map(a =>
      a.id === id ? { ...a, ...updates, updatedAt: new Date().toISOString() } : a
    );
    remember(before,updated.find(a=>a.id===id));
    setAssignments(updated);
    syncToFirebase({ assignments: updated });
  };

  // Delete Assignment
  const deleteAssignment = (id: string) => {
    const before=assignments.find(a=>a.id===id);
    if(!before || closed(before.date)) return;
    if (!isLeaderAuthenticated || !reviewDay(before,false)) return;
    const updated = assignments.filter(a => a.id !== id);
    remember(before,updated.find(a=>a.id===id));
    setAssignments(updated);
    syncToFirebase({ assignments: updated });
  };

  // Add Provider (Strictly restricted to authenticated Leader!)
  const addProvider = (data: Omit<Provider, 'id'>) => {
    if (!isLeaderAuthenticated) return;
    const cleanName = data.name.trim().toUpperCase();
    if (!cleanName || cleanName.toLowerCase() === 'macos') return;

    const id = `prov-${Date.now()}`;
    const safeRole =
      !data.role || data.role.trim().toLowerCase() === 'gestor da escala'
        ? 'Atendente'
        : data.role.trim();
    const newProvider: Provider = {
      regime: activeRegime === 'weekend' ? '12x36' : activeRegime,
      ...data,
      name: cleanName,
      role: safeRole,
      id,
    };
    const updated = [...providers, newProvider];
    setProviders(updated);
    syncToFirebase({ providers: updated });
  };

  // Update Provider
  const updateProvider = (id: string, updates: Partial<Provider>) => {
    const canEdit =
      isLeaderAuthenticated ||
      id === authenticatedProviderId ||
      id === activeProviderId;
    if (!canEdit) return;

    const updated = providers.map(p => (p.id === id ? { ...p, ...updates } : p));
    setProviders(updated);
    syncToFirebase({ providers: updated });
  };

  // Delete Provider (Strictly restricted to authenticated Leader!)
  const deleteProvider = (id: string) => {
    if (!isLeaderAuthenticated) return;
    const updatedProviders = providers.filter(p => p.id !== id);
    const updatedAssignments = assignments.filter(a => a.providerId !== id);
    setProviders(updatedProviders);
    setAssignments(updatedAssignments);
    syncToFirebase({ providers: updatedProviders, assignments: updatedAssignments });
  };

  // Toggle Work Modality (Presencial <-> Home Office)
  const toggleWorkModality = (providerId: string, date: string) => {
    const existing = assignments.find(a => a.providerId === providerId && a.date === date);
    let updated: ShiftAssignment[];

    if (existing) {
      const nextModality: WorkModality = existing.workModality === 'home_office' ? 'presencial' : 'home_office';
      updated = assignments.map(a =>
        a.id === existing.id ? { ...a, workModality: nextModality, updatedAt: new Date().toISOString() } : a
      );
    } else {
      const newShift: ShiftAssignment = {
        id: `shift-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        date,
        providerId,
        shiftTypeId: 'st-t',
        departmentId: departments[0]?.id || 'dept-1',
        status: 'confirmed',
        workModality: 'home_office',
        createdAt: new Date().toISOString(),
      };
      updated = [...assignments, newShift];
    }

    setAssignments(updated);
    syncToFirebase({ assignments: updated });
  };

  // Incidents CRUD (Atrasos, Faltas, Atestados, Horas Extras)
  const addAttendanceIncident = (data: Omit<AttendanceIncident, 'id' | 'createdAt'>): string => {
    const newId = `inc-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    const newIncident: AttendanceIncident = {
      ...data,
      id: newId,
      createdAt: new Date().toISOString(),
    };
    const updated = [newIncident, ...attendanceIncidents];
    setAttendanceIncidents(updated);
    try {
      localStorage.setItem(STORAGE_KEYS.INCIDENTS, JSON.stringify(updated));
    } catch (_) {}
    syncToFirebase({ attendanceIncidents: updated });
    return newId;
  };

  const updateAttendanceIncident = (id: string, updates: Partial<AttendanceIncident>) => {
    const updated = attendanceIncidents.map(i => (i.id === id ? { ...i, ...updates } : i));
    setAttendanceIncidents(updated);
    try {
      localStorage.setItem(STORAGE_KEYS.INCIDENTS, JSON.stringify(updated));
    } catch (_) {}
    syncToFirebase({ attendanceIncidents: updated });
  };

  const deleteAttendanceIncident = (id: string) => {
    const updated = attendanceIncidents.filter(i => i.id !== id);
    setAttendanceIncidents(updated);
    try {
      localStorage.setItem(STORAGE_KEYS.INCIDENTS, JSON.stringify(updated));
    } catch (_) {}
    syncToFirebase({ attendanceIncidents: updated });
  };

  // Team Feedbacks CRUD (Diário do Gestor)
  const addTeamFeedback = (data: Omit<TeamFeedback, 'id' | 'createdAt'>): string => {
    const newId = `fb-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    const newFb: TeamFeedback = {
      ...data,
      id: newId,
      createdAt: new Date().toISOString(),
    };
    const updated = [newFb, ...teamFeedbacks];
    setTeamFeedbacks(updated);
    try {
      localStorage.setItem(STORAGE_KEYS.TEAM_FEEDBACKS, JSON.stringify(updated));
    } catch (_) {}
    void syncToFirebase({ teamFeedbacks: updated });
    return newId;
  };

  const updateTeamFeedback = (id: string, updates: Partial<TeamFeedback>) => {
    const updated = teamFeedbacks.map(f => (f.id === id ? { ...f, ...updates } : f));
    setTeamFeedbacks(updated);
    try {
      localStorage.setItem(STORAGE_KEYS.TEAM_FEEDBACKS, JSON.stringify(updated));
    } catch (_) {}
    void syncToFirebase({ teamFeedbacks: updated });
  };

  const deleteTeamFeedback = (id: string) => {
    const updated = teamFeedbacks.filter(f => f.id !== id);
    setTeamFeedbacks(updated);
    try {
      localStorage.setItem(STORAGE_KEYS.TEAM_FEEDBACKS, JSON.stringify(updated));
    } catch (_) {}
    void syncToFirebase({ teamFeedbacks: updated });
  };

  // Swap requests between collaborators
  const requestSwap = (data: {
    requesterShiftId: string;
    requesterDate: string;
    targetProviderId: string;
    targetDate?: string;
    targetShiftId?: string;
    reason: string;
  }) => {
    const requesterShift = assignments.find(a => a.id === data.requesterShiftId);
    if (!requesterShift || !requesterShift.providerId || (!isLeaderAuthenticated && requesterShift.providerId!==authenticatedProviderId)) throw new Error('Entre no perfil titular do plantão.');
    if(unavailable(Object.values(operations),data.targetProviderId,requesterShift.date) ||
       data.targetDate && unavailable(Object.values(operations),requesterShift.providerId,data.targetDate))
      throw Error('Há uma folga aprovada ou indisponibilidade nessa troca.');
    if(closed(requesterShift.date) || (data.targetDate && closed(data.targetDate)) ||
       shiftSaleOffers.some(o=>o.status==='available' && [data.requesterShiftId,data.targetShiftId].includes(o.shiftAssignmentId)))
      throw new Error('Mês fechado ou plantão à venda. Revise a solicitação.');

    const newSwap: SwapRequest = {
      id: `swap-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      requesterProviderId: requesterShift.providerId,
      targetProviderId: data.targetProviderId,
      requesterDate: data.requesterDate,
      targetDate: data.targetDate,
      requesterShiftId: data.requesterShiftId,
      targetShiftId: data.targetShiftId,
      reason: data.reason,
      status: 'pending_supervisor',
      createdAt: new Date().toISOString(),
    };

    const updatedSwaps = [...swapRequests, newSwap];
    const updatedAssignments = assignments.map(a =>
      a.id === data.requesterShiftId ? { ...a, status: 'swapped' as const } : a
    );

    setSwapRequests(updatedSwaps);
    setAssignments(updatedAssignments);
    syncToFirebase({ swapRequests: updatedSwaps, assignments: updatedAssignments });
  };

  const approveSwap = (swapId: string) => {
    const swap = swapRequests.find(s => s.id === swapId);
    if (!swap) return;

    if(!isLeaderAuthenticated || swap.status!=='pending_supervisor' || closed(swap.requesterDate) || (swap.targetDate && closed(swap.targetDate))) return;
    if(shiftSaleOffers.some(o=>o.status==='available' && [swap.requesterShiftId,swap.targetShiftId].includes(o.shiftAssignmentId))) return alert('Há um plantão à venda nessa troca.');
    if(unavailable(Object.values(operations),swap.targetProviderId,swap.requesterDate) ||
       swap.targetDate && unavailable(Object.values(operations),swap.requesterProviderId,swap.targetDate))
      return alert('Há uma folga aprovada ou indisponibilidade nessa troca.');
    const reqName = providers.find(p => p.id === swap.requesterProviderId)?.name || 'Colaborador';
    const tgtName = providers.find(p => p.id === swap.targetProviderId)?.name || 'Colaborador';

    let updatedAssignments = [...assignments];

    if (swap.targetShiftId) {
      // Direct two-way shift swap
      updatedAssignments = updatedAssignments.map(a => {
        if (a.id === swap.requesterShiftId) {
          return { ...a, providerId: swap.targetProviderId, status: 'confirmed' as const, notes: `Troca: Plantão do dia ${swap.requesterDate} de ${reqName} assumido por ${tgtName}` };
        }
        if (a.id === swap.targetShiftId) {
          return { ...a, providerId: swap.requesterProviderId, status: 'confirmed' as const, notes: `Troca: Plantão do dia ${swap.targetDate} de ${tgtName} assumido por ${reqName}` };
        }
        return a;
      });
    } else {
      // Reassign requester's shift to target provider
      updatedAssignments = updatedAssignments.map(a => {
        if (a.id === swap.requesterShiftId) {
          return { ...a, providerId: swap.targetProviderId, status: 'confirmed' as const, notes: `Troca: Plantão passado de ${reqName} para ${tgtName}` };
        }
        return a;
      });
    }

    for(const shift of updatedAssignments.filter(a=>[swap.requesterShiftId,swap.targetShiftId].includes(a.id))){
      const conflicts=updatedAssignments.filter(a=>a.id!==shift.id && a.providerId===shift.providerId && a.date===shift.date);
      if(conflicts.some(a=>a.notes?.includes('Semana de folga'))) return alert('Semana de folga registrada.');
      if(conflicts.some(a=>a.shiftTypeId!=='st-d')) return alert('Já existe um plantão na data.');
      const original=assignments.find(a=>a.id===shift.id)!;
      updatedAssignments=updatedAssignments.map(a=>conflicts.includes(a)?{...a,providerId:original.providerId}:a);
    }
    const updatedSwaps = swapRequests.map(s =>
      s.id === swapId ? { ...s, status: 'approved' as const, reviewedAt: new Date().toISOString() } : s
    );

    setAssignments(updatedAssignments);
    setSwapRequests(updatedSwaps);
    syncToFirebase({ assignments: updatedAssignments, swapRequests: updatedSwaps });
  };

  const rejectSwap = (swapId: string) => {
    const swap = swapRequests.find(s => s.id === swapId);
    if (!swap) return;

    const updatedAssignments = assignments.map(a =>
      a.id === swap.requesterShiftId ? { ...a, status: 'confirmed' as const } : a
    );

    const updatedSwaps = swapRequests.map(s =>
      s.id === swapId ? { ...s, status: 'rejected' as const, reviewedAt: new Date().toISOString() } : s
    );

    setAssignments(updatedAssignments);
    setSwapRequests(updatedSwaps);
    syncToFirebase({ assignments: updatedAssignments, swapRequests: updatedSwaps });
  };

  // Direct Swap by Supervisor (with automatic audit note)
  const directSwap = (data: {
    providerAId: string;
    providerBId: string;
    dateA: string;
    dateB?: string;
    reason?: string;
  }) => {
    const provA = providers.find(p => p.id === data.providerAId);
    const provB = providers.find(p => p.id === data.providerBId);
    if (!provA || !provB) return;

    const dateA = data.dateA;
    const dateB = data.dateB || data.dateA;
    const today = new Date().toLocaleDateString('pt-BR');

    const assignmentA = assignments.find(a => a.providerId === provA.id && a.date === dateA);
    const assignmentB = assignments.find(a => a.providerId === provB.id && a.date === dateB);

    const shiftTypeA = assignmentA ? assignmentA.shiftTypeId : 'st-d';
    const shiftTypeB = assignmentB ? assignmentB.shiftTypeId : 'st-d';

    let updated = [...assignments];

    const noteA = `Troca de Plantão autorizada pela Líder em ${today}: ${provA.name} ↔ ${provB.name}${data.reason ? ` (${data.reason})` : ''}`;
    const noteB = `Troca de Plantão autorizada pela Líder em ${today}: ${provB.name} ↔ ${provA.name}${data.reason ? ` (${data.reason})` : ''}`;

    if (assignmentA) {
      updated = updated.map(a => a.id === assignmentA.id ? { ...a, shiftTypeId: shiftTypeB, notes: noteA, updatedAt: new Date().toISOString() } : a);
    } else {
      updated.push({
        id: `shift-${Date.now()}-a`,
        providerId: provA.id,
        date: dateA,
        shiftTypeId: shiftTypeB,
        departmentId: 'dept-1',
        status: 'confirmed',
        notes: noteA,
        createdAt: new Date().toISOString(),
      });
    }

    if (assignmentB) {
      updated = updated.map(a => a.id === assignmentB.id ? { ...a, shiftTypeId: shiftTypeA, notes: noteB, updatedAt: new Date().toISOString() } : a);
    } else {
      updated.push({
        id: `shift-${Date.now()}-b`,
        providerId: provB.id,
        date: dateB,
        shiftTypeId: shiftTypeA,
        departmentId: 'dept-1',
        status: 'confirmed',
        notes: noteB,
        createdAt: new Date().toISOString(),
      });
    }

    setAssignments(updated);
    syncToFirebase({ assignments: updated });
  };

  // Future schedule requests (Folgas / Extras)
  const addScheduleRequest = (data: {
    providerId: string;
    type: ScheduleRequestType;
    date: string;
    reason: string;
  }) => {
    const newReq: ScheduleRequest = {
      id: `req-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      providerId: data.providerId,
      type: data.type,
      date: data.date,
      reason: data.reason,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };

    const updated = [...scheduleRequests, newReq];
    setScheduleRequests(updated);
    syncToFirebase({ scheduleRequests: updated });
  };

  const approveScheduleRequest = (requestId: string) => {
    const req = scheduleRequests.find(r => r.id === requestId);
    if (!req) return;

    let updatedAssignments = [...assignments];

    if (req.type === 'day_off') {
      // Ensure provider has 'D' (Descanso) on this date
      const existing = updatedAssignments.find(a => a.date === req.date && a.providerId === req.providerId);
      if (existing) {
        updatedAssignments = updatedAssignments.map(a =>
          a.id === existing.id ? { ...a, shiftTypeId: 'st-d', notes: `Folga aprovada: ${req.reason}` } : a
        );
      } else {
        updatedAssignments.push({
          id: `shift-off-${Date.now()}`,
          date: req.date,
          shiftTypeId: 'st-d',
          departmentId: 'dept-1',
          providerId: req.providerId,
          status: 'confirmed',
          notes: `Folga aprovada: ${req.reason}`,
          createdAt: new Date().toISOString(),
        });
      }
    } else if (req.type === 'extra_shift') {
      // Add extra shift 'T' (Trabalha)
      const existing = updatedAssignments.find(a => a.date === req.date && a.providerId === req.providerId);
      if (existing) {
        updatedAssignments = updatedAssignments.map(a =>
          a.id === existing.id ? { ...a, shiftTypeId: 'st-t', notes: `Extra aprovado: ${req.reason}` } : a
        );
      } else {
        updatedAssignments.push({
          id: `shift-extra-${Date.now()}`,
          date: req.date,
          shiftTypeId: 'st-t',
          departmentId: 'dept-1',
          providerId: req.providerId,
          status: 'confirmed',
          notes: `Extra aprovado: ${req.reason}`,
          createdAt: new Date().toISOString(),
        });
      }
    }

    const updatedRequests = scheduleRequests.map(r =>
      r.id === requestId ? { ...r, status: 'approved' as const, reviewedAt: new Date().toISOString() } : r
    );

    setAssignments(updatedAssignments);
    setScheduleRequests(updatedRequests);
    syncToFirebase({ assignments: updatedAssignments, scheduleRequests: updatedRequests });
  };

  const rejectScheduleRequest = (requestId: string) => {
    const updatedRequests = scheduleRequests.map(r =>
      r.id === requestId ? { ...r, status: 'rejected' as const, reviewedAt: new Date().toISOString() } : r
    );
    setScheduleRequests(updatedRequests);
    syncToFirebase({ scheduleRequests: updatedRequests });
  };

  const toggleAcknowledgeShift = (shiftId: string) => {
    const shift = assignments.find(a => a.id === shiftId);
    if (!shift) return;
    updateAssignment(shiftId, { acknowledgedByProvider: !shift.acknowledgedByProvider });
  };

  const acknowledgeAllMonthlyShifts = (providerId: string, year: number, monthIndex: number) => {
    const updated = assignments.map(a => {
      if (a.providerId !== providerId) return a;
      const [y, m] = a.date.split('-').map(Number);
      if (y === year && m === monthIndex + 1) {
        return { ...a, acknowledgedByProvider: true };
      }
      return a;
    });
    setAssignments(updated);
    syncToFirebase({ assignments: updated });
  };

  // Conflict Checking
  const checkShiftConflicts = (
    providerId: string | null,
    date: string,
    shiftTypeId: string,
    ignoreShiftId?: string
  ): ConflictResult => {
    if (!providerId) return { hasConflict: false, reasons: [] };

    const reasons: string[] = [];
    const sameDayShifts = assignments.filter(
      a => a.date === date && a.providerId === providerId && a.id !== ignoreShiftId
    );

    if (sameDayShifts.length > 0) {
      reasons.push('Plantonista já possui outro plantão alocado no mesmo dia');
    }

    return {
      hasConflict: reasons.length > 0,
      reasons,
    };
  };

  // Helper to find the provider's last working shift (st-t) prior to a target date string
  const findLastWorkingShiftDate = (providerId: string, beforeDateStr: string): Date | null => {
    const pastShifts = assignments.filter(
      a => a.providerId === providerId && a.shiftTypeId === 'st-t' && a.date < beforeDateStr
    );
    if (pastShifts.length === 0) return null;
    pastShifts.sort((a, b) => b.date.localeCompare(a.date));
    const [y, m, d] = pastShifts[0].date.split('-').map(Number);
    return new Date(y, m - 1, d);
  };

  // Auto Generate Schedule (preserves 12x36 continuous cadence from previous month)
  const autoGenerateSchedule = (params: AutoScheduleParams): number => {
    const { year, monthIndex, pattern, teamAProviderIds, teamBProviderIds, departmentIds } = params;
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    const newAssignments: ShiftAssignment[] = [];
    const deptId = departmentIds[0] || 'dept-1';
    let count = 0;

    const firstOfMonthStr = `${year}-${String(monthIndex + 1).padStart(2, '0')}-01`;
    const allProvidersToSchedule = Array.from(new Set([...teamAProviderIds, ...teamBProviderIds]));

    allProvidersToSchedule.forEach(provId => {
      const lastWorkDate = findLastWorkingShiftDate(provId, firstOfMonthStr);

      for (let day = 1; day <= daysInMonth; day++) {
        const date = new Date(year, monthIndex, day);
        const dateStr = formatDateToISO(date);

        let isWorking = false;
        if (lastWorkDate) {
          const diffInDays = Math.round((date.getTime() - lastWorkDate.getTime()) / (1000 * 60 * 60 * 24));
          isWorking = diffInDays % 2 === 0;
        } else {
          const isTeamA = teamAProviderIds.includes(provId);
          isWorking = isTeamA ? day % 2 !== 0 : day % 2 === 0;
        }

        newAssignments.push({
          id: `shift-auto-${Date.now()}-${count++}`,
          date: dateStr,
          shiftTypeId: isWorking ? 'st-t' : 'st-d',
          departmentId: deptId,
          providerId: provId,
          status: 'confirmed',
          acknowledgedByProvider: true,
          createdAt: new Date().toISOString(),
        });
      }
    });

    if(!isLeaderAuthenticated || closed(firstOfMonthStr)) return 0;
    const eligibleTeam=providers.filter(p=>!p.excludedScheduleMonths?.includes(firstOfMonthStr.slice(0,7)));
    const additions=fillBlanks(assignments,newAssignments,eligibleTeam,Object.values(operations));
    if(!additions.length) return 0;
    const combined=[...assignments,...additions];
    setAssignments(combined);
    void syncToFirebase({assignments:combined});
    return additions.length;
  };

  // Month Publish Status
  const isMonthPublished = (year: number, monthIndex: number): boolean => {
    const key = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
    if (key === '2026-10') return publishedMonths[key] !== false;
    return publishedMonths[key] ?? true;
  };

  const setMonthStatus=async(key:string,status:string)=>{
    if(!isLeaderAuthenticated || readPendingScheduleWrite()) return alert('Sincronize as alterações antes de alterar a publicação.');
    const locked=publishedMonths['closed-'+key];
    const reason=locked ? prompt('Justificativa para reabrir o mês')?.trim() : '';
    if(locked && !reason) return;
    const updated={...publishedMonths,[key]:status!=='draft',['closed-'+key]:status==='closed'};
    if(await syncToFirebase({publishedMonths:{[key]:status!=='draft',['closed-'+key]:status==='closed'}},true)){
      recordChanges({['publicação:'+key+'-01']:{before:locked?'Fechado':publishedMonths[key]===false?'Rascunho':'Publicado',
        after:({closed:'Fechado',draft:'Rascunho',published:'Publicado'}[status]||status)+' '+reason,changedAt:new Date().toISOString(),changedBy:leaderName||'Gestor'}});
      setPublishedMonths(updated);
    }else alert('Não foi possível salvar a publicação.');
  };
  const toggleMonthPublishStatus = (year: number, monthIndex: number) => {
    const key = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
    if(!isLeaderAuthenticated || publishedMonths['closed-'+key]) return;
    const current = isMonthPublished(year, monthIndex);
    const updated = { ...publishedMonths, [key]: !current };
    setPublishedMonths(updated);
    try {
      localStorage.setItem(STORAGE_KEYS.PUBLISHED_MONTHS, JSON.stringify(updated));
    } catch (_) {}
    syncToFirebase({ publishedMonths: updated });
  };

  // Clone Previous Month Schedule (Calculates exact 12x36 rotation across month boundaries)
  const clonePreviousMonthSchedule = (
    targetYear: number,
    targetMonthIndex: number,
    mode: 'continue_12x36' | 'exact'
  ): number => {
    let prevYear = targetYear;
    let prevMonthIndex = targetMonthIndex - 1;
    if (prevMonthIndex < 0) {
      prevMonthIndex = 11;
      prevYear--;
    }

    const prevDaysCount = new Date(prevYear, prevMonthIndex + 1, 0).getDate();
    const targetDaysCount = new Date(targetYear, targetMonthIndex + 1, 0).getDate();
    const newAssignments: ShiftAssignment[] = [];
    let count = 1;

    providers.forEach(prov => {
      const firstOfMonthStr = `${targetYear}-${String(targetMonthIndex + 1).padStart(2, '0')}-01`;
      const lastWorkDate = findLastWorkingShiftDate(prov.id, firstOfMonthStr);

      for (let d = 1; d <= targetDaysCount; d++) {
        const dt = new Date(targetYear, targetMonthIndex, d);
        const dateStr = `${targetYear}-${String(targetMonthIndex + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        let shiftCode: 'T' | 'D' = 'D';

        if (mode === 'continue_12x36') {
          if (lastWorkDate) {
            const diffInDays = Math.round((dt.getTime() - lastWorkDate.getTime()) / (1000 * 60 * 60 * 24));
            shiftCode = diffInDays % 2 === 0 ? 'T' : 'D';
          } else {
            shiftCode = d % 2 !== 0 ? 'T' : 'D';
          }
        } else {
          // Exact day clone
          const sourceDay = Math.min(d, prevDaysCount);
          const sourceDateStr = `${prevYear}-${String(prevMonthIndex + 1).padStart(2, '0')}-${String(sourceDay).padStart(2, '0')}`;
          const sourceShift = assignments.find(a => a.providerId === prov.id && a.date === sourceDateStr);
          shiftCode = sourceShift?.shiftTypeId === 'st-t' ? 'T' : 'D';
        }

        newAssignments.push({
          id: `shift-clone-${Date.now()}-${count++}`,
          date: dateStr,
          shiftTypeId: shiftCode === 'T' ? 'st-t' : 'st-d',
          departmentId: 'dept-1',
          providerId: prov.id,
          status: 'confirmed',
          acknowledgedByProvider: true,
          createdAt: new Date().toISOString(),
        });
      }
    });

    const otherMonths = assignments.filter(a => {
      const [y, m] = a.date.split('-').map(Number);
      return !(y === targetYear && m === targetMonthIndex + 1);
    });

    const combined = [...otherMonths, ...newAssignments];
    setAssignments(combined);
    syncToFirebase({ assignments: combined });
    return newAssignments.length;
  };

  // Batch Fill for Single Provider in a Month
  const batchFillProviderMonth = (
    providerId: string,
    year: number,
    monthIndex: number,
    pattern: 'odd_12x36' | 'even_12x36' | 'mon_to_fri_5x2' | 'mon_wed_fri' | 'tue_thu_sat' | 'clear'
  ): number => {
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    const newAssignmentsForProv: ShiftAssignment[] = [];
    let count = 1;

    if (pattern !== 'clear') {
      const firstOfMonthStr = `${year}-${String(monthIndex + 1).padStart(2, '0')}-01`;
      const lastWorkDate = findLastWorkingShiftDate(providerId, firstOfMonthStr);

      for (let d = 1; d <= daysInMonth; d++) {
        const dt = new Date(year, monthIndex, d);
        const dateStr = formatDateToISO(dt);
        const dayOfWeek = dt.getDay(); // 0 = Sun, 1 = Mon...
        let isWorking = false;

        if (pattern === 'odd_12x36' || pattern === 'even_12x36') {
          if (lastWorkDate) {
            const diffInDays = Math.round((dt.getTime() - lastWorkDate.getTime()) / (1000 * 60 * 60 * 24));
            isWorking = diffInDays % 2 === 0;
          } else {
            isWorking = pattern === 'odd_12x36' ? d % 2 !== 0 : d % 2 === 0;
          }
        } else if (pattern === 'mon_to_fri_5x2') {
          isWorking = dayOfWeek >= 1 && dayOfWeek <= 5; // Mon-Fri works, Sat-Sun off
        } else if (pattern === 'mon_wed_fri') {
          isWorking = dayOfWeek === 1 || dayOfWeek === 3 || dayOfWeek === 5;
        } else if (pattern === 'tue_thu_sat') {
          isWorking = dayOfWeek === 2 || dayOfWeek === 4 || dayOfWeek === 6;
        }

        newAssignmentsForProv.push({
          id: `shift-batch-${Date.now()}-${count++}`,
          date: dateStr,
          shiftTypeId: isWorking ? 'st-t' : 'st-d',
          departmentId: 'dept-1',
          providerId: providerId,
          status: 'confirmed',
          acknowledgedByProvider: true,
          createdAt: new Date().toISOString(),
        });
      }
    }

    const updated = assignments.filter(a => {
      const [y, m] = a.date.split('-').map(Number);
      const isTargetMonth = y === year && m === monthIndex + 1;
      return !(isTargetMonth && a.providerId === providerId);
    });

    const combined = [...updated, ...newAssignmentsForProv];
    setAssignments(combined);
    syncToFirebase({ assignments: combined });
    return newAssignmentsForProv.length;
  };

  // Clear Month
  const clearMonthAssignments = (year: number, monthIndex: number) => {
    const updated = assignments.filter(a => {
      const [y, m] = a.date.split('-').map(Number);
      return !(y === year && m === monthIndex + 1);
    });
    setAssignments(updated);
    syncToFirebase({ assignments: updated });
  };

  // Apply Team Groups Schedule (Turma A = Ímpares, Turma B = Pares, 5x2 = Seg-Sex) - Preserves continuous 12x36
  const applyTeamGroupsSchedule = (year: number, monthIndex: number): number => {
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    const newAssignments: ShiftAssignment[] = [];
    let count = 1;

    const currentRegimeProviders = providers.filter(p => (p.regime || '12x36') === activeRegime);
    const firstOfMonthStr = `${year}-${String(monthIndex + 1).padStart(2, '0')}-01`;

    currentRegimeProviders.forEach((prov, provIdx) => {
      const is5x2 = (prov.regime || activeRegime) === '5x2';
      const group = prov.teamGroup || (provIdx % 2 === 0 ? 'turma_a' : 'turma_b');
      const lastWorkDate = findLastWorkingShiftDate(prov.id, firstOfMonthStr);

      for (let d = 1; d <= daysInMonth; d++) {
        const dt = new Date(year, monthIndex, d);
        const dateStr = formatDateToISO(dt);
        const dayOfWeek = dt.getDay(); // 0 = Sun, 1 = Mon...
        let isWorking = false;

        if (is5x2) {
          isWorking = dayOfWeek >= 1 && dayOfWeek <= 5;
        } else {
          if (lastWorkDate) {
            const diffInDays = Math.round((dt.getTime() - lastWorkDate.getTime()) / (1000 * 60 * 60 * 24));
            isWorking = diffInDays % 2 === 0;
          } else {
            isWorking = group === 'turma_a' ? d % 2 !== 0 : d % 2 === 0;
          }
        }

        newAssignments.push({
          id: `shift-team-${Date.now()}-${count++}`,
          date: dateStr,
          shiftTypeId: isWorking ? 'st-t' : 'st-d',
          departmentId: 'dept-1',
          providerId: prov.id,
          status: 'confirmed',
          acknowledgedByProvider: true,
          createdAt: new Date().toISOString(),
        });
      }
    });

    if(!isLeaderAuthenticated || closed(firstOfMonthStr)) return 0;
    const eligibleTeam=providers.filter(p=>!p.excludedScheduleMonths?.includes(firstOfMonthStr.slice(0,7)));
    const additions=fillBlanks(assignments,newAssignments,eligibleTeam,Object.values(operations));
    if(!additions.length) return 0;
    const combined=[...assignments,...additions];
    setAssignments(combined);
    void syncToFirebase({assignments:combined});
    return additions.length;
  };

  // Apply Absence Range (Semana de folga, Atestado, Licença por período)
  const applyAbsenceRange = (data: {
    providerId: string;
    startDate: string;
    endDate: string;
    type: AbsenceType;
    notes?: string;
  }): number => {
    const prov = providers.find(p => p.id === data.providerId);
    if (!prov || !isLeaderAuthenticated || !data.startDate || !data.endDate) return 0;
    if(data.type==='vacation' && data.endDate!==offset(data.startDate,6)) return 0;
    for(let d=data.startDate;d<=data.endDate;d=offset(d,1)){
      const day=assignments.filter(a=>a.providerId===prov.id && a.date===d);
      if(prov.excludedScheduleMonths?.includes(d.slice(0,7)) || day.length>1 || day.some(a=>a.status!=='confirmed')) return 0;
      if(closed(d) || shiftSaleOffers.some(o=>o.providerId===prov.id && o.date===d && o.status==='available') ||
        swapRequests.some(r=>r.status==='pending_supervisor' && [r.requesterProviderId,r.targetProviderId].includes(prov.id) && [r.requesterDate,r.targetDate].includes(d))) return 0;
    }

    const [sy, sm, sd] = data.startDate.split('-').map(Number);
    const [ey, em, ed] = data.endDate.split('-').map(Number);
    const startDt = new Date(sy, sm - 1, sd);
    const endDt = new Date(ey, em - 1, ed);

    const typeLabels: Record<AbsenceType, string> = {
      vacation: '🏖️ Semana de folga',
      medical: '🏥 Atestado Médico',
      maternity: '👶 Licença',
      compensation: '⏳ Folga Compensatória',
      other: '📌 Afastamento',
    };

    const label = typeLabels[data.type] || '📌 Afastamento';
    const noteText = data.notes ? `${label} (${data.notes})` : label;

    let updated = [...assignments];
    let daysCount = 0;

    for (let dt = new Date(startDt); dt <= endDt; dt.setDate(dt.getDate() + 1)) {
      const dateStr = formatDateToISO(dt);
      daysCount++;

      const existingIdx = updated.findIndex(a => a.providerId === data.providerId && a.date === dateStr);
      if (existingIdx >= 0) {
        updated[existingIdx] = {
          ...updated[existingIdx],
          shiftTypeId: 'st-d',
          notes: [updated[existingIdx].notes,noteText].filter(Boolean).join(' · '),
          acknowledgedByProvider:false,
          updatedAt: new Date().toISOString(),
        };
      } else {
        updated.push({
          id: `shift-abs-${Date.now()}-${daysCount}`,
          date: dateStr,
          shiftTypeId: 'st-d',
          departmentId: 'dept-1',
          providerId: data.providerId,
          status: 'confirmed',
          notes: noteText,
          createdAt: new Date().toISOString(),
        });
      }
    }

    setAssignments(updated);
    syncToFirebase({ assignments: updated });
    return daysCount;
  };

  // Batch Add Providers (Colar Lista — Strictly restricted to authenticated Leader!)
  const batchAddProviders = (providersList: Array<Omit<Provider, 'id'>>): number => {
    if (!isLeaderAuthenticated || !providersList.length) return 0;

    const newItems: Provider[] = providersList
      .filter((p) => p.name && p.name.trim().toLowerCase() !== 'macos')
      .map((p, idx) => ({
        ...p,
        name: p.name.trim().toUpperCase(),
        role:
          !p.role || p.role.trim().toLowerCase() === 'gestor da escala'
            ? 'Atendente'
            : p.role.trim(),
        id: `prov-${Date.now()}-${idx + 1}`,
        regime: p.regime || (activeRegime === 'weekend' ? '12x36' : activeRegime),
        teamGroup: p.teamGroup || (idx % 2 === 0 ? 'turma_a' : 'turma_b'),
        entryTime: p.entryTime || (activeRegime === '5x2' ? '08h00' : '07h00'),
        exitTime: p.exitTime || (activeRegime === '5x2' ? '17h00' : '19h00'),
        status: 'active',
        maxMonthlyHours: p.maxMonthlyHours || 180,
      }));

    if (newItems.length === 0) return 0;
    const updated = [...providers, ...newItems];
    setProviders(updated);
    syncToFirebase({ providers: updated });
    return newItems.length;
  };

  // Reset to Demo Data
  const resetToDemoData = () => {
    const initialAssignments = generateInitialAssignments();
    const now = new Date();
    setCurrentYear(now.getFullYear());
    setCurrentMonthIndex(now.getMonth());
    setProviders(INITIAL_PROVIDERS);
    setAssignments(initialAssignments);
    setDepartments(INITIAL_DEPARTMENTS);
    setShiftTypes(INITIAL_SHIFT_TYPES);
    setSwapRequests([]);
    setScheduleRequests([]);
    setLeaderPin('1234');
    syncToFirebase({
      providers: INITIAL_PROVIDERS,
      assignments: initialAssignments,
      swapRequests: [],
      scheduleRequests: [],
      leaderPin: '1234',
    });
  };

  async function saveOperation(item:Operation){
    const actor=isLeaderAuthenticated ? 'Gestor · '+leaderName : authenticatedProviderId;
    if(!actor) throw Error('Entre no seu perfil.');
    const ref=doc(db,'schedule_store','main');
    await runTransaction(db,async tx=>{
      const data=(await tx.get(ref)).data();
      if(!data) throw Error('Escala indisponível.');
      const events:Operations=data.pjOperations||{};
      const previous=events[item.id];
      if(item.kind==='capacity' && (!Number.isSafeInteger(item.amount) || item.amount!<0)) throw Error('Limite inválido.');
      if(previous && (previous.status || !item.status || previous.kind!==item.kind)) throw Error('Este registro já foi atualizado.');
      if(!previous && (item.status || (!isLeaderAuthenticated && (item.owner!==actor || ['rate','hours','capacity'].includes(item.kind))))) throw Error('Ação não permitida.');
      if(item.kind==='rate') throw Error('Simulação disponível apenas localmente.');
      if(previous && (item.status==='cancelled' ? previous.kind!=='preference' || previous.owner!==actor : item.status==='received' ? previous.kind!=='handover' || previous.target!==actor : !isLeaderAuthenticated || !['week','day'].includes(previous.kind))) throw Error('Revisão não permitida.');
      const now=new Date().toISOString();
      const entry=previous?{...previous,status:item.status,reviewer:actor,reviewed:now}:item;
      if(['day','week'].includes(entry.kind) && entry.status!=='rejected'){
        const owner=data.providers?.find((p:Provider)=>p.id===entry.owner);
        if(!owner || owner.status==='inactive' || [entry.date,lastDay(entry)].some(d=>owner.excludedScheduleMonths?.includes(d.slice(0,7))))
          throw Error('Prestador fora da escala nesse período.');
        if(Object.values(events).some(e=>e.id!==entry.id && e.owner===entry.owner && ['week','day'].includes(e.kind) &&
          e.status!=='rejected' && e.date<=lastDay(entry) && lastDay(e)>=entry.date))
          throw Error('Já existe uma folga solicitada ou aprovada neste período.');
      }
      // Keep only the latest receipt per month and latest capacity per technician/day.
      const recordKey=['capacity','read'].includes(item.kind)?[item.kind,item.date,item.owner].join(':'):item.id;
      const update:Record<string,unknown>={pjOperations:{[recordKey]:entry}};
      if(previous && item.status==='approved'){
        if(readPendingScheduleWrite()) throw Error('Sincronize a escala antes de aprovar.');
        const rows:ShiftAssignment[]=data.assignments||[];
        const next=[...rows];
        if(!data.providers?.some((p:Provider)=>p.id===entry.owner)) throw Error('Cadastro indisponível.');
        for(let date=entry.date;date<=lastDay(entry);date=offset(date,1)){
          if(data.publishedMonths?.['closed-'+date.slice(0,7)]) throw Error('Há um mês fechado no período.');
          const day=rows.filter(a=>a.providerId===entry.owner && a.date===date);
          if(day.length>1 || day[0]?.status && day[0].status!=='confirmed' ||
             data.shiftSaleOffers?.some((o:ShiftSaleOffer)=>o.providerId===entry.owner && o.date===date && o.status==='available') ||
             data.swapRequests?.some((r:SwapRequest)=>r.status==='pending_supervisor' && [r.requesterProviderId,r.targetProviderId].includes(entry.owner) && [r.requesterDate,r.targetDate].includes(date)))
            throw Error('Conflito no período. Confira vendas, trocas e duplicidades.');
          const existing=day[0];
          const row:ShiftAssignment={...(existing||{id:crypto.randomUUID(),createdAt:now,departmentId:'dept-1'}),providerId:entry.owner,date,
            updatedAt:now,status:'confirmed',shiftTypeId:'st-d',acknowledgedByProvider:false,
            notes:[existing?.notes,entry.kind==='week'?'Semana de folga':'Folga aprovada'].filter(Boolean).join(' · ')};
          if(existing) next[next.indexOf(existing)]=row;
          else next.push(row);
        }
        update.assignments=next;
        update.cellChanges=collectAssignmentChanges(rows,next,shiftTypes,departments,now,actor);
        update.updatedAt=now;
        update.lastUpdatedBy=actor;
      }
      countSync('reads');
      countSync('writes');
      tx.set(ref,sanitizeForFirestore(update),{merge:true});
    });
  }

  const visibleAssignments=React.useMemo(()=>isLeaderAuthenticated ? assignments :
    assignments.filter(a=>publishedMonths[a.date.slice(0,7)]!==false),[isLeaderAuthenticated,assignments,publishedMonths]);
  return (
    <ScheduleContext.Provider
      value={{
        role,
        setRole,
        activeProviderId,
        setActiveProviderId,
        currentYear,
        currentMonthIndex,
        goToPreviousMonth,
        goToNextMonth,
        goToToday,
        setMonthYear,
        viewMode,
        setViewMode,
        activeRegime,
        setActiveRegime,
        activeModule,
        setActiveModule,
        filters,
        setFilters,
        resetFilters,

        isLeaderAuthenticated,
        leaderPin,
        leaderName,
        leaderAccounts,
        authenticateLeader,
        registerLeader,
        updateLeaderProfile,
        logoutLeader,
        changeLeaderPin,

        authenticatedProviderId,
        authenticateProvider,
        setupProviderPin,
        resetProviderPin,
        logoutProvider,

        isSyncing,
        hasPendingScheduleChanges: pendingScheduleWrite !== null,
        isSavingSchedule,
        scheduleSyncError,
        retryScheduleSync,resolvePending,
        lastUpdatedAt,
        lastUpdatedBy,
        providers,
        shiftTypes,
        departments,
        operations,saveOperation,
        assignments:visibleAssignments,
        cellChanges,
        swapRequests,
        scheduleRequests,
        attendanceIncidents,
        shiftSaleOffers,
        isPublished,
        setIsPublished,
        publishedMonths, setMonthStatus, undoEdit,
        isMonthPublished,
        toggleMonthPublishStatus,

        announcements,
        addAnnouncement,
        deleteAnnouncement,

        createShiftSaleOffer,
        buyShiftSaleOffer,
        cancelShiftSaleOffer,
        updateProviderWhatsapp,

        weekendColumns,
        weekendAssignments:isLeaderAuthenticated?weekendAssignments:Object.fromEntries(Object.entries(weekendAssignments).filter(([date])=>publishedMonths[date.slice(0,7)]!==false)),
        addWeekendColumn,
        renameWeekendColumn,
        deleteWeekendColumn,
        updateWeekendCell,
        clearWeekendCell,
        clonePreviousMonthWeekendSchedule,

        addAssignment,
        updateAssignment,
        deleteAssignment,
        addProvider,
        updateProvider,
        deleteProvider,
        toggleWorkModality,

        addAttendanceIncident,
        updateAttendanceIncident,
        deleteAttendanceIncident,

        teamFeedbacks,
        addTeamFeedback,
        updateTeamFeedback,
        deleteTeamFeedback,

        requestSwap,
        approveSwap,
        rejectSwap,
        directSwap,

        addScheduleRequest,
        approveScheduleRequest,
        rejectScheduleRequest,

        toggleAcknowledgeShift,
        acknowledgeAllMonthlyShifts,
        checkShiftConflicts,
        autoGenerateSchedule,
        clonePreviousMonthSchedule,
        batchFillProviderMonth,
        applyTeamGroupsSchedule,
        applyAbsenceRange,
        batchAddProviders,
        clearMonthAssignments,
        resetToDemoData,
      }}
    >
      {children}
    </ScheduleContext.Provider>
  );
};

export const useSchedule = (): ScheduleContextType => {
  const context = useContext(ScheduleContext);
  if (!context) {
    throw new Error('useSchedule must be used within a ScheduleProvider');
  }
  return context;
};
