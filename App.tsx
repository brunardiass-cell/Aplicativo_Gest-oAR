

// Versão 1.0.1 - Sincronização operacional e gestão de prazos
import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import type { AccountInfo } from "@azure/msal-browser";
import { Task, ViewMode, AppNotification, ActivityLog, Project, ActivityPlanTemplate, TeamMember, AppUser, SyncInfo, TaskNote, Status, MicroActivity, MicroActivityStatus, Prerequisite, RegulatoryStandard, RegulatoryStandardStatus, RegulatorySubject, VaccineCandidate, VaccineComponent, FormulationBatch, VaccineImpurity, RegulatoryEvidence, MacroActivityConfig, RegulatoryInfoItem, RepeatableRecord, RegulatoryNarrative, RegulatoryDocument, Meeting, DossierContribution, ProjectContributionItem, MeetingActionItem, TaskGroup } from './types';
import { DEFAULT_TEAM_MEMBERS, DEFAULT_APP_USERS, DEFAULT_REGULATORY_SUBJECTS, DEFAULT_REGULATORY_STANDARDS, DEFAULT_VACCINE_CANDIDATES, DEFAULT_VACCINE_COMPONENTS, DEFAULT_FORMULATION_BATCHES, DEFAULT_VACCINE_IMPURITIES, DEFAULT_MEETINGS, DEFAULT_ACTIVITY_PLANS, isNameMatch, getAccountEmails, normalizeProfileGroupKey } from './constants';
import { MeetingsManager } from './components/MeetingsManager';
import UserSelectionView from './components/UserSelectionView';
import PasswordModal from './components/PasswordModal';
import Sidebar from './components/Sidebar';
import Dashboard from './components/Dashboard';
import ProjectsDashboard from './components/ProjectsDashboard';
import { VisaoGeral, TaskBoardQuickFilterPreset } from './components/VisaoGeral';
import TaskBoard from './components/TaskBoard';
import ProjectTaskBoard from './components/ProjectTaskBoard';
import TaskModal from './components/TaskModal';
import TaskDetailsModal from './components/TaskDetailsModal';
import DeletionModal from './components/DeletionModal';
import ActivityLogView from './components/ActivityLogView';
import MonthlyReportModal from './components/MonthlyReportModal';
import ExcelReportsModal from './components/ExcelReportsModal';
import ProjectsManager from './components/ProjectsManager';
import AccessControl from './components/AccessControl';
import RegulatoryStandardsManager from './components/RegulatoryStandardsManager';
import RegulatoryStandardsModal from './components/RegulatoryStandardsModal';
import VaccinesComponentsManager from './components/VaccinesComponentsManager';
import ModuleSelectionView from './components/ModuleSelectionView';
import { DossierContributionsManager } from './components/DossierContributionsManager';
import { DossierAssemblerManager } from './components/DossierAssemblerManager';
import { RegulatoryDocManagement } from './components/RegulatoryDocManagement';
import { MicrosoftGraphService, SPMetadataMap } from './services/microsoftGraphService';
import { SupabaseService } from './services/supabaseService';
import { SupabaseMigrationModal } from './components/SupabaseMigrationModal';
import { PlusCircle, Loader2, Bell, FileText, ShieldCheck, ArrowRight, ShieldAlert, AlertTriangle, Activity, FolderKanban, ListTodo, GanttChartSquare, Workflow, X, Menu, Users, ArrowLeft, LayoutGrid, Kanban, Clock, Briefcase, Map as MapIcon, Syringe, Layers, Cloud, FileSpreadsheet, CheckCircle2, Database } from 'lucide-react';
import ProjectsVisualBoard from './components/ProjectsVisualBoard';
import ProjectFlowView from './components/ProjectFlowView';
import ProjectKanbanView from './components/ProjectKanbanView';
import ProjectGanttView from './components/ProjectGanttView';
import ProjectActivityMap from './components/ProjectActivityMap';
import PreSaveConfirmationModal from './components/PreSaveConfirmationModal';
import ComiteGestorView from './components/ComiteGestorView';
import { sendNewProjectEmail, resolveProfileCandidateEmails, sendActivityNotificationEmail } from './services/emailService';
import type { ActivityNotificationConfig } from './components/ActivityNotificationModal';
import { notificationService } from './services/notificationService';
import { pushNotificationService, showLocalNotification } from './services/pushNotificationService';
import { PWAInstallPrompt } from './components/PWAInstallPrompt';
import { PushNotificationSettingsModal } from './components/PushNotificationSettingsModal';

function isEqual(a: any, b: any): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

const getInitials = (name?: string): string => {
  if (!name) return 'G';
  const nameParts = name.split(' ');
  return nameParts[0][0].toUpperCase();
};

export type AugmentedMicroActivity = MicroActivity & {
  projectId: string;
  projectName: string;
  macroId: string;
  macroName: string;
  macroPrerequisites?: Prerequisite[];
  macroDueDate?: string;
};

const LOCAL_STORAGE_DATA_KEY = 'ctvacinas_data_store_v1';

const persistDataLocally = (dataToSave: any) => {
  try {
    localStorage.setItem(LOCAL_STORAGE_DATA_KEY, JSON.stringify(dataToSave));
    fetch('/api/data', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(dataToSave)
    }).catch(err => console.warn('Aviso: backup local no servidor:', err));
  } catch (e) {
    console.warn('Aviso ao salvar localmente no navegador:', e);
  }
};

const App: React.FC = () => {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [activityPlans, setActivityPlans] = useState<ActivityPlanTemplate[]>(DEFAULT_ACTIVITY_PLANS);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [appUsers, setAppUsers] = useState<AppUser[]>([]);
  const [managerEmail, setManagerEmail] = useState<string>('brunadias@ctvacinas.org');
  const [regulatoryStandards, setRegulatoryStandards] = useState<RegulatoryStandard[]>([]);
  const [regulatorySubjects, setRegulatorySubjects] = useState<RegulatorySubject[]>([]);
  const [currentModule, setCurrentModule] = useState<'activities_projects' | 'regulatory_standards' | 'vaccines_components'>('activities_projects');
  const [hasChosenModule, setHasChosenModule] = useState<boolean>(true);
  const [vaccineTab, setVaccineTab] = useState<'dashboard' | 'manual_inclusion' | 'import_spreadsheet' | 'explorer' | 'catalog' | 'impurities'>('dashboard');
  const [vaccineCandidates, setVaccineCandidates] = useState<VaccineCandidate[]>(DEFAULT_VACCINE_CANDIDATES);
  const [vaccineComponents, setVaccineComponents] = useState<VaccineComponent[]>(DEFAULT_VACCINE_COMPONENTS);
  const [formulationBatches, setFormulationBatches] = useState<FormulationBatch[]>(DEFAULT_FORMULATION_BATCHES);
  const [vaccineImpurities, setVaccineImpurities] = useState<VaccineImpurity[]>(DEFAULT_VACCINE_IMPURITIES);
  const [regulatoryEvidence, setRegulatoryEvidence] = useState<RegulatoryEvidence[]>([]);
  const [macroActivityConfigs, setMacroActivityConfigs] = useState<MacroActivityConfig[]>([]);
  const [regulatoryInfoItems, setRegulatoryInfoItems] = useState<RegulatoryInfoItem[]>([]);
  const [repeatableRecords, setRepeatableRecords] = useState<RepeatableRecord[]>([]);
  const [regulatoryNarratives, setRegulatoryNarratives] = useState<RegulatoryNarrative[]>([]);
  const [regulatoryDocs, setRegulatoryDocs] = useState<RegulatoryDocument[]>([]);
  const [meetings, setMeetings] = useState<Meeting[]>(DEFAULT_MEETINGS);
  const [dossierContributions, setDossierContributions] = useState<DossierContribution[]>([]);
  // Grupos de atividades independentes por perfil (fonte primária: Supabase; localStorage apenas como cache)
  const [profileTaskGroupsMap, setProfileTaskGroupsMap] = useState<Record<string, TaskGroup[]>>(() => {
    try {
      const saved = localStorage.getItem('ctvacinas_profile_task_groups');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') {
          const normalized: Record<string, TaskGroup[]> = {};
          Object.entries(parsed).forEach(([k, v]) => {
            if (Array.isArray(v)) {
              normalized[normalizeProfileGroupKey(k)] = v as TaskGroup[];
            }
          });
          return normalized;
        }
      }
    } catch (e) {}
    return {};
  });

  const [taskGroups, setTaskGroups] = useState<TaskGroup[]>([]);
  const [lastSync, setLastSync] = useState<SyncInfo | null>(null);
  const [dataVersion, setDataVersion] = useState<string | null>(null);
  const [isDataDirty, setIsDataDirty] = useState(false);
  const [activeUsers, setActiveUsers] = useState<string[]>([]);
  
  const [baseData, setBaseData] = useState<any>(null);
  const [isPreSaveModalOpen, setIsPreSaveModalOpen] = useState(false);
  const [serverStateOnSave, setServerStateOnSave] = useState<any>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [windowWidth, setWindowWidth] = useState(window.innerWidth);
  const isMobile = windowWidth < 1024;
  
  const [view, setView] = useState<ViewMode>('tasks');
  const [isMsalAuthenticated, setIsMsalAuthenticated] = useState(false);
  const [account, setAccount] = useState<AccountInfo | null>(null);
  const [isAuthorized, setIsAuthorized] = useState<boolean | null>(null);
  const [unauthorizedReason, setUnauthorizedReason] = useState<'not_in_system' | 'no_sharepoint_access' | null>(null);
  const [selectedProfile, setSelectedProfile] = useState<TeamMember | null>(null);
  const [isPasswordAuthenticated, setIsPasswordAuthenticated] = useState(false);
  const [comiteImpersonatingFrom, setComiteImpersonatingFrom] = useState<TeamMember | null>(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [isExcelReportsModalOpen, setIsExcelReportsModalOpen] = useState(false);
  const [isPushModalOpen, setIsPushModalOpen] = useState(false);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [filterMember, setFilterMember] = useState<string | 'Todos'>('Todos');
  const [isSyncingSharePoint, setIsSyncingSharePoint] = useState(false);
  const [syncToastMessage, setSyncToastMessage] = useState<string | null>(null);
  const [isSupabaseMigrationOpen, setIsSupabaseMigrationOpen] = useState(false);
  
  const [isLoading, setIsLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  
  // Filters for Sector Tasks
  const [statusFilter, setStatusFilter] = useState<'Todos' | Status>('Todos');
  const [leadFilter, setLeadFilter] = useState<string>('Todos');
  const [projectFilter, setProjectFilter] = useState<string>('Todos');
  const [dateFilterType, setDateFilterType] = useState<'all' | 'requestDate' | 'completionDate'>('all');
  const [startDateFilter, setStartDateFilter] = useState<string>('');
  const [endDateFilter, setEndDateFilter] = useState<string>('');
  const [searchTerm, setSearchTerm] = useState<string>('');

  // Tabs
  const [dashboardView, setDashboardView] = useState<'activities' | 'projects'>('activities');
  const [taskViewTab, setTaskViewTab] = useState<'sector' | 'projects'>('sector');
  const [initialProjectId, setInitialProjectId] = useState<string | null>(null);
  const [targetMicroId, setTargetMicroId] = useState<string | null>(null);
  const [selectedProjectIdForView, setSelectedProjectIdForView] = useState<string | 'Todos' | null>(null);
  const [projectVisualizationMode, setProjectVisualizationMode] = useState<'gantt' | 'kanban' | 'phases' | 'map'>('phases');
  const [projectSubView, setProjectSubView] = useState<'visual' | 'management'>('management');
  const [isRegulatoryModalOpen, setIsRegulatoryModalOpen] = useState(false);
  const [regulatoryModalData, setRegulatoryModalData] = useState<{ name: string; standards: RegulatoryStandard[] }>({ name: '', standards: [] });

  // Filters for Project Tasks (MicroActivities)
  const [projTask_projectFilter, setProjTask_projectFilter] = useState('Todos');
  const [projTask_statusFilter, setProjTask_statusFilter] = useState<'Todos' | MicroActivityStatus>('Todos');
  const [projTask_assigneeFilter, setProjTask_assigneeFilter] = useState('Todos');
  const [projTask_dateFilterType, setProjTask_dateFilterType] = useState<'all' | 'dueDate'>('all');
  const [projTask_startDateFilter, setProjTask_startDateFilter] = useState('');
  const [projTask_endDateFilter, setProjTask_endDateFilter] = useState('');

  // Navegação contextual a partir da Visão Geral Regulatória (somente estado de UI)
  const [pendingMeetingNav, setPendingMeetingNav] = useState<{ id?: string; tab?: 'previstas' | 'list' | 'decisions' } | null>(null);
  const [pendingTaskBoardQuickFilter, setPendingTaskBoardQuickFilter] = useState<TaskBoardQuickFilterPreset | null>(null);


  const [deleteTarget, setDeleteTarget] = useState<{
    type: 'task' | 'project' | 'macro' | 'micro';
    name: string;
    ids: { taskId?: string; projectId?: string; macroId?: string; microId?: string };
  } | null>(null);

  const isInitialLoad = useRef(true);
  const saveDataTimeout = useRef<number | null>(null);
  const retrySaveTimeoutRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const spMetadataMapRef = useRef<SPMetadataMap>({});
  const clientIdRef = useRef<string>(`tab_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
  const selectedProfileRef = useRef<TeamMember | null>(selectedProfile);
  const isDataDirtyRef = useRef<boolean>(isDataDirty);
  const isAuthorizedRef = useRef<boolean | null>(isAuthorized);
  const isMsalAuthenticatedRef = useRef<boolean>(isMsalAuthenticated);
  const syncDataAutomaticallyRef = useRef<() => Promise<void>>(async () => {});
  const handleSaveChangesRef = useRef<() => Promise<boolean>>(async () => false);
  const lastAutoSyncAtRef = useRef<number>(0);
  const saveInFlightRef = useRef<boolean>(false);
  const pendingResaveRef = useRef<boolean>(false);
  const dirtyRevisionRef = useRef<number>(0);
  const baseDataRef = useRef<any>(null);
  const lastRemoteStampRef = useRef<string | null>(null);
  const [supabaseReadyTick, setSupabaseReadyTick] = useState<number>(0);

  selectedProfileRef.current = selectedProfile;
  isDataDirtyRef.current = isDataDirty;
  isAuthorizedRef.current = isAuthorized;
  isMsalAuthenticatedRef.current = isMsalAuthenticated;

  const latestStateRef = useRef<any>(null);
  latestStateRef.current = {
    tasks,
    projects,
    teamMembers,
    activityPlans,
    notifications,
    logs,
    appUsers,
    regulatoryStandards,
    regulatorySubjects,
    vaccineCandidates,
    vaccineComponents,
    formulationBatches,
    vaccineImpurities,
    regulatoryEvidence,
    macroActivityConfigs,
    regulatoryInfoItems,
    repeatableRecords,
    regulatoryNarratives,
    regulatoryDocs,
    meetings,
    dossierContributions,
    taskGroups,
    profileTaskGroups: profileTaskGroupsMap,
    managerEmail
  };
  const criticalTasksCount = useMemo(() => {
    return tasks.filter(t => Boolean(t.isCritical) && t.status !== 'Concluída' && t.status !== 'Não Aplicável').length;
  }, [tasks]);

  // PWA Service Worker Registration & Notification Routing
  useEffect(() => {
    pushNotificationService.registerServiceWorker();

    const handleMessage = (event: MessageEvent) => {
      if (event.data?.type === 'NAVIGATE_TO_ACTIVITY') {
        setView('tasks');
        if (event.data.activityId) {
          const found = tasks.find(t => t.id === event.data.activityId);
          if (found) {
            setSelectedTask(found);
            setIsDetailsOpen(true);
          }
        }
      }
    };

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', handleMessage);
    }
    return () => {
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', handleMessage);
      }
    };
  }, [tasks]);

  // Sync tasks to backend push evaluator for autonomous 09:00 dispatches
  useEffect(() => {
    if (tasks.length > 0) {
      pushNotificationService.syncTasks(tasks);
    }
  }, [tasks]);

  // Sincronização multiusuário contínua (foco da aba + Supabase Realtime + verificação leve a cada 12s + proteção contra perda ao recarregar)
  useEffect(() => {
    const triggerFocusSync = () => {
      if (isInitialLoad.current || saveInFlightRef.current) return;
      if (document.visibilityState === 'hidden') return;
      const now = Date.now();
      if (now - lastAutoSyncAtRef.current < 3000) return;
      lastAutoSyncAtRef.current = now;
      syncDataAutomaticallyRef.current();
    };

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isDataDirtyRef.current || saveInFlightRef.current) {
        // Dispara salvamento imediato se houver debounce pendente
        if (saveDataTimeout.current) {
          clearTimeout(saveDataTimeout.current);
          saveDataTimeout.current = null;
          handleSaveChangesRef.current();
        }
        e.preventDefault();
        e.returnValue = 'Ainda há alterações sendo salvas no Supabase. Aguarde um instante antes de recarregar.';
        return e.returnValue;
      }
    };

    const handleGlobalClick = async (e: MouseEvent) => {
      if (SupabaseService.isConfigured()) return;
      if (!isMsalAuthenticated || !isAuthorized || !dataVersion) return;

      const target = e.target as HTMLElement;
      if (target.closest('button')) {
        try {
          const cloudVersion = await MicrosoftGraphService.getCloudVersion();
          if (cloudVersion && cloudVersion !== dataVersion) {
            console.log('Remote update detected on click, syncing...');
            syncDataAutomaticallyRef.current();
          }
        } catch (err) {
          console.error("Error checking version on click:", err);
        }
      }
    };

    // Assinatura Supabase Realtime (propaga alterações de qualquer usuário imediatamente quando habilitado)
    let unsubscribeRealtime: () => void = () => {};
    if (SupabaseService.isConfigured()) {
      unsubscribeRealtime = SupabaseService.subscribeToChanges((tableName) => {
        if (isInitialLoad.current || saveInFlightRef.current) return;
        console.log(`[Supabase Realtime] Alteração remota detectada em "${tableName}". Sincronizando...`);
        syncDataAutomaticallyRef.current();
      });
    }

    // Verificação leve multiusuário a cada 12s (garante sincronização mesmo sem WebSocket ou Realtime habilitado)
    const pollInterval = window.setInterval(async () => {
      if (isInitialLoad.current || saveInFlightRef.current) return;
      if (document.visibilityState === 'hidden') return;
      if (!SupabaseService.isConfigured()) return;
      try {
        const remoteStamp = await SupabaseService.getRemoteVersionStamp();
        if (!remoteStamp) return;
        if (lastRemoteStampRef.current && remoteStamp !== lastRemoteStampRef.current) {
          console.log('[Supabase Multi-User Sync] Nova atualização de outro usuário detectada. Sincronizando...');
          lastRemoteStampRef.current = remoteStamp;
          await syncDataAutomaticallyRef.current();
        } else if (!lastRemoteStampRef.current) {
          lastRemoteStampRef.current = remoteStamp;
        }
      } catch {}
    }, 12000);

    window.addEventListener('focus', triggerFocusSync);
    window.addEventListener('beforeunload', handleBeforeUnload);
    document.addEventListener('visibilitychange', triggerFocusSync);
    document.addEventListener('click', handleGlobalClick);
    return () => {
      unsubscribeRealtime();
      clearInterval(pollInterval);
      window.removeEventListener('focus', triggerFocusSync);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      document.removeEventListener('visibilitychange', triggerFocusSync);
      document.removeEventListener('click', handleGlobalClick);
    };
  }, [isMsalAuthenticated, isAuthorized, dataVersion, supabaseReadyTick]);

  useEffect(() => {
    const sendJoinMessage = () => {
      if (wsRef.current?.readyState === WebSocket.OPEN && selectedProfile?.name && selectedProfile.name !== 'Visão Geral da Equipe') {
        console.log('Sending USER_JOINED for:', selectedProfile.name);
        wsRef.current.send(JSON.stringify({ type: 'USER_JOINED', user: selectedProfile.name }));
      }
    };

    // Send immediately when profile changes
    sendJoinMessage();

    // Also send periodically to ensure presence is maintained
    const interval = setInterval(sendJoinMessage, 10000);
    return () => clearInterval(interval);
  }, [selectedProfile]);

  useEffect(() => {
    const wsUrl = window.location.origin.replace(/^http/, 'ws') + '/ws-updates';
    
    const connectWS = () => {
      console.log('Connecting to WebSocket:', wsUrl);
      const socket = new WebSocket(wsUrl);
      wsRef.current = socket;

      socket.onopen = () => {
        console.log('WebSocket connected successfully');
        const activeName = selectedProfileRef.current?.name;
        if (activeName && activeName !== 'Visão Geral da Equipe') {
          socket.send(JSON.stringify({ type: 'USER_JOINED', user: activeName }));
        }
      };

      socket.onmessage = (event) => {
        console.log('WebSocket message received:', event.data);
        try {
          const data = JSON.parse(event.data);
          if (data.type === 'RELOAD_REQUIRED' || data.type === 'DATA_UPDATED') {
            // Ignora apenas o evento originado pela própria aba; outras abas (normal, anônima ou celular) do mesmo usuário DEVEM sincronizar
            if (data.clientId && data.clientId === clientIdRef.current) {
              return;
            }
            console.log('Remote update detected via WebSocket:', data.entity || 'all', '. Syncing from Supabase...');
            syncDataAutomaticallyRef.current();
          } else if (data.type === 'PRESENCE_UPDATE') {
            setActiveUsers(data.users);
          } else if (data.type === 'PUSH_ALERT') {
            showLocalNotification(data.title || '🚨 ATENÇÃO – ATIVIDADE CRÍTICA', {
              body: data.body,
              tag: `push-ws-${Date.now()}`
            });
            setNotifications(prev => [{
              id: `notif_${Date.now()}`,
              userId: selectedProfileRef.current?.name || 'Sistema',
              message: `${data.title || 'Alerta Crítico'}: ${data.body || ''}`,
              timestamp: new Date().toISOString(),
              read: false,
              type: 'TASK_UPDATE',
              refId: `push_${Date.now()}`
            }, ...prev]);
          }
        } catch (e) {
          console.error('Error parsing WS message:', e);
        }
      };

      socket.onclose = (event) => {
        console.log('WebSocket connection closed:', event.code, event.reason);
        console.log('Reconnecting in 5s...');
        setTimeout(connectWS, 5000);
      };

      socket.onerror = (err) => {
        console.error('WebSocket error:', err);
        socket.close();
      };
    };

    connectWS();

    const handleResize = () => setWindowWidth(window.innerWidth);
    window.addEventListener('resize', handleResize);

    return () => {
      if (wsRef.current) {
        wsRef.current.close();
      }
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  const openRegulatoryModal = (activityName: string) => {
    const matchedStandards = regulatoryStandards.filter(s => 
      s.relatedActivities.some((a: string) => a.toLowerCase() === activityName.toLowerCase())
    );
    setRegulatoryModalData({ name: activityName, standards: matchedStandards });
    setIsRegulatoryModalOpen(true);
  };

  const handleAddStandard = (standard: RegulatoryStandard) => {
    setRegulatoryStandards(prev => [...prev, standard]);
    setDataDirty();
  };

  const handleUpdateStandard = (standard: RegulatoryStandard) => {
    setRegulatoryStandards(prev => prev.map(s => s.id === standard.id ? standard : s));
    setDataDirty();
  };

  const handleDeleteStandard = (id: string) => {
    if (window.confirm('Tem certeza que deseja excluir esta norma?')) {
      setRegulatoryStandards(prev => prev.filter(s => s.id !== id));
      setDataDirty();
    }
  };
  const isTablet = windowWidth > 600 && windowWidth <= 1024;
  const isDesktop = windowWidth > 1024;

  const setDataDirty = () => {
    dirtyRevisionRef.current += 1;
    isDataDirtyRef.current = true;
    queueMicrotask(() => {
      setIsDataDirty(true);
      if (SupabaseService.isConfigured()) {
        setLastSync({
          status: 'syncing',
          isCloud: true,
          timestamp: new Date().toISOString(),
          user: selectedProfileRef.current?.name || 'Sistema',
          message: 'Salvando alterações no Supabase...'
        });
      }
    });
  };

  const applyData = (cloudData: any, version: string | null) => {
    if (!cloudData || typeof cloudData !== 'object') return;

    const rawLoadedPlans: any[] = cloudData.activityPlans || [];
    const plansMap = new Map<string, ActivityPlanTemplate>();
    DEFAULT_ACTIVITY_PLANS.forEach((dp: ActivityPlanTemplate) => plansMap.set(dp.id, dp));
    rawLoadedPlans.forEach((plan: any) => {
      let migrated = plan;
      if (plan.macroActivities && plan.macroActivities.length > 0 && typeof plan.macroActivities[0] === 'string') {
        const defaultPhase = (plan.phases && plan.phases.length > 0) ? plan.phases[0] : 'Fase Padrão';
        migrated = {
          ...plan,
          macroActivities: (plan.macroActivities as string[]).map((macroName: string) => ({
            name: macroName,
            phase: defaultPhase
          }))
        };
      }
      if (plansMap.has(migrated.id)) {
        const isOldPhaseStructure = !migrated.phases || migrated.phases.length < 7 || (migrated.phases[0] && migrated.phases[0].includes('FASE 1'));
        if (!isOldPhaseStructure) {
          plansMap.set(migrated.id, migrated);
        }
      } else {
        plansMap.set(migrated.id, migrated);
      }
    });
    const migratedPlans = Array.from(plansMap.values());

    const rawAppUsers = (cloudData.appUsers && cloudData.appUsers.length > 0) ? cloudData.appUsers : DEFAULT_APP_USERS;
    const sanitizedAppUsers = rawAppUsers.map((u: any) => {
      const emailLower = (u.email || '').toLowerCase().trim();
      if (emailLower === 'brunadias@ctvacinas.org' || emailLower === 'brunardias@outlook.com' || emailLower === 'brunardiass@gmail.com') {
        return { ...u, role: 'admin', status: 'active' };
      }
      return u;
    });

    const rawTeamMembers = (cloudData.teamMembers && cloudData.teamMembers.length > 0) ? cloudData.teamMembers : DEFAULT_TEAM_MEMBERS;
    const sanitizedTeamMembers = rawTeamMembers
      .filter((m: any) => {
        const name = (m.name || '').toLowerCase().trim();
        return name !== 'lideranca' && name !== 'liderança';
      })
      .map((m: any) => {
        if (m.id === 'tm_2' || (m.name && m.name.toLowerCase().includes('bruna dias'))) {
          return { ...m, role: 'Líder', isLeader: true };
        }
        return m;
      });

    // Hidrata mapa autoritativo de grupos por perfil (sem nunca ressuscitar DEFAULT_TASK_GROUPS)
    const normalizedProfileGroups: Record<string, TaskGroup[]> = {};
    if (cloudData.profileTaskGroups && typeof cloudData.profileTaskGroups === 'object') {
      Object.entries(cloudData.profileTaskGroups).forEach(([rawKey, val]) => {
        if (Array.isArray(val)) {
          normalizedProfileGroups[normalizeProfileGroupKey(rawKey)] = val as TaskGroup[];
        }
      });
    }
    if (Array.isArray(cloudData.taskGroups) && normalizedProfileGroups['bruna'] === undefined) {
      normalizedProfileGroups['bruna'] = cloudData.taskGroups;
    }

    const activeProfileKey = normalizeProfileGroupKey(selectedProfileRef.current?.name || 'bruna');
    const finalGroups: TaskGroup[] = Array.isArray(normalizedProfileGroups[activeProfileKey])
      ? normalizedProfileGroups[activeProfileKey]
      : [];

    const fullData = {
      tasks: cloudData.tasks || [],
      projects: cloudData.projects || [],
      teamMembers: sanitizedTeamMembers,
      activityPlans: migratedPlans,
      notifications: cloudData.notifications || [],
      logs: cloudData.logs || [],
      appUsers: sanitizedAppUsers,
      managerEmail: cloudData.managerEmail || 'brunadias@ctvacinas.org',
      regulatoryStandards: (cloudData.regulatoryStandards && cloudData.regulatoryStandards.length > 0) ? cloudData.regulatoryStandards : DEFAULT_REGULATORY_STANDARDS,
      regulatorySubjects: (cloudData.regulatorySubjects && cloudData.regulatorySubjects.length > 0) ? cloudData.regulatorySubjects : DEFAULT_REGULATORY_SUBJECTS,
      vaccineCandidates: (cloudData.vaccineCandidates && cloudData.vaccineCandidates.length > 0) ? cloudData.vaccineCandidates : DEFAULT_VACCINE_CANDIDATES,
      vaccineComponents: (cloudData.vaccineComponents && cloudData.vaccineComponents.length > 0) ? cloudData.vaccineComponents : DEFAULT_VACCINE_COMPONENTS,
      formulationBatches: (cloudData.formulationBatches && cloudData.formulationBatches.length > 0) ? cloudData.formulationBatches : DEFAULT_FORMULATION_BATCHES,
      vaccineImpurities: (cloudData.vaccineImpurities && cloudData.vaccineImpurities.length > 0) ? cloudData.vaccineImpurities : DEFAULT_VACCINE_IMPURITIES,
      regulatoryEvidence: cloudData.regulatoryEvidence || [],
      macroActivityConfigs: cloudData.macroActivityConfigs || [],
      regulatoryInfoItems: cloudData.regulatoryInfoItems || [],
      repeatableRecords: cloudData.repeatableRecords || [],
      regulatoryNarratives: cloudData.regulatoryNarratives || [],
      regulatoryDocs: cloudData.regulatoryDocs || [],
      meetings: Array.isArray(cloudData.meetings) ? cloudData.meetings : DEFAULT_MEETINGS,
      dossierContributions: cloudData.dossierContributions || [],
      taskGroups: finalGroups,
      profileTaskGroups: normalizedProfileGroups,
    };

    setTasks(fullData.tasks);
    setProjects(fullData.projects);
    setTeamMembers(fullData.teamMembers);
    setActivityPlans(fullData.activityPlans);
    setNotifications(fullData.notifications);
    setLogs(fullData.logs);
    setAppUsers(fullData.appUsers);
    setManagerEmail(fullData.managerEmail);
    setRegulatoryStandards(fullData.regulatoryStandards);
    setRegulatorySubjects(fullData.regulatorySubjects);
    setVaccineCandidates(fullData.vaccineCandidates);
    setVaccineComponents(fullData.vaccineComponents);
    setFormulationBatches(fullData.formulationBatches);
    setVaccineImpurities(fullData.vaccineImpurities);
    setRegulatoryEvidence(fullData.regulatoryEvidence);
    setMacroActivityConfigs(fullData.macroActivityConfigs);
    setRegulatoryInfoItems(fullData.regulatoryInfoItems);
    setRepeatableRecords(fullData.repeatableRecords);
    setRegulatoryNarratives(fullData.regulatoryNarratives);
    setRegulatoryDocs(fullData.regulatoryDocs);
    setMeetings(fullData.meetings);
    setDossierContributions(fullData.dossierContributions);
    setProfileTaskGroupsMap(normalizedProfileGroups);
    setTaskGroups(finalGroups);
    try {
      localStorage.setItem('ctvacinas_profile_task_groups', JSON.stringify(normalizedProfileGroups));
      localStorage.setItem(`ctvacinas_task_groups_${activeProfileKey}`, JSON.stringify(finalGroups));
      if (activeProfileKey === 'bruna') {
        localStorage.setItem('ctvacinas_task_groups', JSON.stringify(finalGroups));
      }
      if (Array.isArray(cloudData.maintenancePeriods)) {
        localStorage.setItem('ctvacinas_maintenance_periods', JSON.stringify(cloudData.maintenancePeriods));
      }
      if (typeof cloudData.systemRealStartDate === 'string') {
        if (cloudData.systemRealStartDate) {
          localStorage.setItem('ctvacinas_system_real_start_date', cloudData.systemRealStartDate);
        } else {
          localStorage.removeItem('ctvacinas_system_real_start_date');
        }
      }
      if (typeof cloudData.systemRealStartNote === 'string' && cloudData.systemRealStartNote.trim()) {
        localStorage.setItem('ctvacinas_system_real_start_note', cloudData.systemRealStartNote);
      }
      window.dispatchEvent(new CustomEvent('ctvacinas_app_config_updated'));
    } catch (e) {}
    const clonedBase = JSON.parse(JSON.stringify(fullData));
    baseDataRef.current = clonedBase;
    setBaseData(clonedBase);
    persistDataLocally(fullData);
    setDataVersion(version);
    isDataDirtyRef.current = false;
    setIsDataDirty(false);
  };

  // Mantém os grupos exibidos sempre alinhados com o perfil ativo a partir do mapa autoritativo do Supabase
  useEffect(() => {
    if (!selectedProfile?.name) return;
    const canonicalKey = normalizeProfileGroupKey(selectedProfile.name);
    if (Object.prototype.hasOwnProperty.call(profileTaskGroupsMap, canonicalKey)) {
      const profileGroups = profileTaskGroupsMap[canonicalKey] || [];
      setTaskGroups(prev => (isEqual(prev, profileGroups) ? prev : profileGroups));
    } else if (Object.keys(profileTaskGroupsMap).length > 0) {
      setTaskGroups([]);
    }
  }, [selectedProfile, profileTaskGroupsMap]);

  const loadDataFromSharePoint = async () => {
    setIsLoading(true);
    try {
      // 1. Prioridade: Carregar metadados do Supabase (schema ctvacinas)
      if (SupabaseService.isConfigured()) {
        console.log('[Supabase] Carregando metadados do banco de dados (schema ctvacinas)...');
        const supaRes = await SupabaseService.loadAllData();
        if (supaRes.success && supaRes.data && supaRes.hasRemoteRecords) {
          applyData(supaRes.data, 'supabase');
          SupabaseService.getRemoteVersionStamp().then(stamp => {
            if (stamp) lastRemoteStampRef.current = stamp;
          }).catch(() => {});
          const now = new Date();
          const dateStr = now.toLocaleDateString('pt-BR');
          const timeStr = now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
          setLastSync({ 
            status: 'synced', 
            isCloud: true, 
            timestamp: now.toISOString(), 
            user: 'Supabase', 
            message: `Sincronizado com Supabase em ${dateStr} às ${timeStr}` 
          });
          setIsLoading(false);
          isInitialLoad.current = false;

          // Backup diário no SharePoint no primeiro acesso do dia
          try {
            const today = new Date().toISOString().split('T')[0];
            const lastDailyBackup = localStorage.getItem('ct_last_sharepoint_daily_backup');
            if (lastDailyBackup !== today) {
              console.log(`[Backup Diário] Primeiro acesso do dia (${today}): salvando cópia de backup no SharePoint...`);
              MicrosoftGraphService.saveModularToSharePoint(supaRes.data)
                .then(bRes => {
                  if (bRes.success) {
                    localStorage.setItem('ct_last_sharepoint_daily_backup', today);
                    console.log('[Backup Diário] Backup de metadados no SharePoint realizado com sucesso.');
                  }
                })
                .catch(bErr => console.warn('[Backup Diário] Falha silenciosa no backup do SharePoint:', bErr));
            }
          } catch (bErr) {
            console.warn('[Backup Diário] Erro ao verificar backup diário:', bErr);
          }

          return;
        }
      }

      // 2. Fallback durante período de migração ou se Supabase estiver vazio
      const result = await MicrosoftGraphService.loadFromSharePointLists();
      if (result && result.data && (result.data.projects?.length > 0 || result.data.tasks?.length > 0)) {
        if (result.spMetadataMap) {
          spMetadataMapRef.current = result.spMetadataMap;
        }
        applyData(result.data, result.version || null);
      } else {
        if (!baseDataRef.current) {
          setTeamMembers(prev => prev.length > 0 ? prev : DEFAULT_TEAM_MEMBERS);
          setAppUsers(prev => prev.length > 0 ? prev : DEFAULT_APP_USERS);
        }
        setDataVersion(null);
      }
      setLastSync({ status: 'synced', timestamp: new Date().toISOString(), user: 'Cloud' });
    } catch (error) {
      console.warn("Aviso ao carregar dados remotos (usando dados locais persistidos):", error);
      setLastSync({ status: 'synced', timestamp: new Date().toISOString(), user: 'Local' });
    } finally {
      if (isAuthorized !== false) {
        setIsLoading(false);
      }
      isInitialLoad.current = false;
    }
  };

  const syncDataAutomatically = async () => {
    if (saveInFlightRef.current) return;
    try {
      // 1. Banco primário: Supabase (sincronização multiusuário entre todos os usuários, abas e dispositivos)
      if (SupabaseService.isConfigured()) {
        const supaRes = await SupabaseService.loadAllData();
        if (supaRes.success && supaRes.data) {
          const cloudData = supaRes.data;
          SupabaseService.getRemoteVersionStamp().then(stamp => {
            if (stamp) lastRemoteStampRef.current = stamp;
          }).catch(() => {});

          if (!isDataDirtyRef.current) {
            console.log('[Supabase Auto-Sync] Atualizando estado local a partir do Supabase.');
            applyData(cloudData, 'supabase_sync');
            const now = new Date();
            const dateStr = now.toLocaleDateString('pt-BR');
            const timeStr = now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
            setLastSync({
              status: 'synced',
              isCloud: true,
              timestamp: now.toISOString(),
              user: 'Supabase',
              message: `Sincronizado com Supabase em ${dateStr} às ${timeStr}`
            });
          } else {
            // Merge de 3 vias: preserva edições locais pendentes enquanto incorpora alterações de outros usuários!
            console.log('[Supabase Auto-Sync] Alterações locais pendentes: realizando merge seguro de 3 vias.');
            const localSnap = latestStateRef.current || {};
            const baseSnap = baseDataRef.current || {};

            const mergedTasks = mergeArrays(cloudData.tasks || [], localSnap.tasks || [], baseSnap.tasks || []);
            const mergedProjects = mergeArrays(cloudData.projects || [], localSnap.projects || [], baseSnap.projects || []);
            const mergedMeetings = mergeArrays(Array.isArray(cloudData.meetings) ? cloudData.meetings : [], localSnap.meetings || [], baseSnap.meetings || []);
            const mergedTeamMembers = mergeArrays(cloudData.teamMembers || DEFAULT_TEAM_MEMBERS, localSnap.teamMembers || [], baseSnap.teamMembers || []);
            const mergedAppUsers = mergeArrays(cloudData.appUsers || DEFAULT_APP_USERS, localSnap.appUsers || [], baseSnap.appUsers || []);
            const mergedPlans = mergeArrays(cloudData.activityPlans || [], localSnap.activityPlans || [], baseSnap.activityPlans || []);
            const mergedNotifications = mergeArrays(cloudData.notifications || [], localSnap.notifications || [], baseSnap.notifications || []);
            const mergedLogs = mergeArrays(cloudData.logs || [], localSnap.logs || [], baseSnap.logs || []);
            const mergedStandards = mergeArrays(cloudData.regulatoryStandards || DEFAULT_REGULATORY_STANDARDS, localSnap.regulatoryStandards || [], baseSnap.regulatoryStandards || []);
            const mergedSubjects = mergeArrays(cloudData.regulatorySubjects || DEFAULT_REGULATORY_SUBJECTS, localSnap.regulatorySubjects || [], baseSnap.regulatorySubjects || []);
            const mergedEvidence = mergeArrays(cloudData.regulatoryEvidence || [], localSnap.regulatoryEvidence || [], baseSnap.regulatoryEvidence || []);
            const mergedMacroConfigs = mergeArrays(cloudData.macroActivityConfigs || [], localSnap.macroActivityConfigs || [], baseSnap.macroActivityConfigs || []);
            const mergedInfoItems = mergeArrays(cloudData.regulatoryInfoItems || [], localSnap.regulatoryInfoItems || [], baseSnap.regulatoryInfoItems || []);
            const mergedRepeatable = mergeArrays(cloudData.repeatableRecords || [], localSnap.repeatableRecords || [], baseSnap.repeatableRecords || []);
            const mergedNarratives = mergeArrays(cloudData.regulatoryNarratives || [], localSnap.regulatoryNarratives || [], baseSnap.regulatoryNarratives || []);
            const mergedDocs = mergeArrays(cloudData.regulatoryDocs || [], localSnap.regulatoryDocs || [], baseSnap.regulatoryDocs || []);
            const mergedContributions = mergeArrays(cloudData.dossierContributions || [], localSnap.dossierContributions || [], baseSnap.dossierContributions || []);
            const mergedCandidates = mergeArrays(cloudData.vaccineCandidates || DEFAULT_VACCINE_CANDIDATES, localSnap.vaccineCandidates || [], baseSnap.vaccineCandidates || []);
            const mergedComponents = mergeArrays(cloudData.vaccineComponents || DEFAULT_VACCINE_COMPONENTS, localSnap.vaccineComponents || [], baseSnap.vaccineComponents || []);
            const mergedBatches = mergeArrays(cloudData.formulationBatches || DEFAULT_FORMULATION_BATCHES, localSnap.formulationBatches || [], baseSnap.formulationBatches || []);
            const mergedImpurities = mergeArrays(cloudData.vaccineImpurities || DEFAULT_VACCINE_IMPURITIES, localSnap.vaccineImpurities || [], baseSnap.vaccineImpurities || []);

            setTasks(mergedTasks);
            setProjects(mergedProjects);
            setMeetings(mergedMeetings);
            setTeamMembers(mergedTeamMembers);
            setAppUsers(mergedAppUsers);
            setActivityPlans(mergedPlans);
            setNotifications(mergedNotifications);
            setLogs(mergedLogs);
            setRegulatoryStandards(mergedStandards);
            setRegulatorySubjects(mergedSubjects);
            setRegulatoryEvidence(mergedEvidence);
            setMacroActivityConfigs(mergedMacroConfigs);
            setRegulatoryInfoItems(mergedInfoItems);
            setRepeatableRecords(mergedRepeatable);
            setRegulatoryNarratives(mergedNarratives);
            setRegulatoryDocs(mergedDocs);
            setDossierContributions(mergedContributions);
            setVaccineCandidates(mergedCandidates);
            setVaccineComponents(mergedComponents);
            setFormulationBatches(mergedBatches);
            setVaccineImpurities(mergedImpurities);

            if (cloudData.profileTaskGroups && typeof cloudData.profileTaskGroups === 'object') {
              const normalizedMap: Record<string, TaskGroup[]> = {};
              Object.entries(cloudData.profileTaskGroups).forEach(([k, v]) => {
                if (Array.isArray(v)) {
                  normalizedMap[normalizeProfileGroupKey(k)] = v as TaskGroup[];
                }
              });
              const activeKey = normalizeProfileGroupKey(selectedProfileRef.current?.name || 'bruna');
              setProfileTaskGroupsMap(normalizedMap);
              if (Array.isArray(normalizedMap[activeKey])) {
                setTaskGroups(normalizedMap[activeKey]);
              }
            }

            // Atualiza a base para o novo estado do servidor para que o próximo delta envie apenas o que este usuário alterou
            const nextBase = JSON.parse(JSON.stringify({
              ...cloudData,
              teamMembers: cloudData.teamMembers || DEFAULT_TEAM_MEMBERS,
              appUsers: cloudData.appUsers || DEFAULT_APP_USERS,
              regulatoryStandards: cloudData.regulatoryStandards || DEFAULT_REGULATORY_STANDARDS,
              regulatorySubjects: cloudData.regulatorySubjects || DEFAULT_REGULATORY_SUBJECTS,
              vaccineCandidates: cloudData.vaccineCandidates || DEFAULT_VACCINE_CANDIDATES,
              vaccineComponents: cloudData.vaccineComponents || DEFAULT_VACCINE_COMPONENTS,
              formulationBatches: cloudData.formulationBatches || DEFAULT_FORMULATION_BATCHES,
              vaccineImpurities: cloudData.vaccineImpurities || DEFAULT_VACCINE_IMPURITIES,
              meetings: Array.isArray(cloudData.meetings) ? cloudData.meetings : DEFAULT_MEETINGS
            }));
            baseDataRef.current = nextBase;
            setBaseData(nextBase);
          }
          return;
        }
      }

      // 2. Fallback SharePoint apenas se o Supabase não estiver configurado
      if (!isMsalAuthenticatedRef.current || !isAuthorizedRef.current) return;

      const result = await MicrosoftGraphService.loadFromSharePointLists();
      if (!result || !result.data) return;

      const { data: cloudData, spMetadataMap } = result;
      if (spMetadataMap) {
        spMetadataMapRef.current = spMetadataMap;
      }

      if (!isDataDirtyRef.current) {
        console.log('Auto-sync: No local changes, updating state from SharePoint Lists.');
        applyData(cloudData, null);
      } else {
        console.log('Auto-sync: Local changes detected, merging SharePoint Lists data.');
        const loadedPlans = cloudData.activityPlans || [];
        const migratedPlans = loadedPlans.map((plan: any) => {
          if (plan.macroActivities.length > 0 && typeof plan.macroActivities[0] === 'string') {
            const defaultPhase = (plan.phases && plan.phases.length > 0) ? plan.phases[0] : 'Fase Padrão';
            return {
              ...plan,
              macroActivities: (plan.macroActivities as string[]).map((macroName: string) => ({
                name: macroName,
                phase: defaultPhase
              }))
            };
          }
          return plan;
        });

        const merged = {
          tasks: mergeArrays(cloudData.tasks || [], tasks, baseData?.tasks || []),
          projects: mergeArrays(cloudData.projects || [], projects, baseData?.projects || []),
          teamMembers: mergeArrays(cloudData.teamMembers || [], teamMembers, baseData?.teamMembers || []),
          activityPlans: mergeArrays(migratedPlans, activityPlans, baseData?.activityPlans || []),
          notifications: mergeArrays(cloudData.notifications || [], notifications, baseData?.notifications || []),
          logs: mergeArrays(cloudData.logs || [], logs, baseData?.logs || []),
          appUsers: mergeArrays(cloudData.appUsers || [], appUsers, baseData?.appUsers || []),
          regulatoryStandards: mergeArrays(cloudData.regulatoryStandards || [], regulatoryStandards, baseData?.regulatoryStandards || []),
          regulatorySubjects: mergeArrays(cloudData.regulatorySubjects || [], regulatorySubjects, baseData?.regulatorySubjects || [])
        };

        setTasks(merged.tasks);
        setProjects(merged.projects);
        setTeamMembers(merged.teamMembers);
        setActivityPlans(merged.activityPlans);
        setNotifications(merged.notifications);
        setLogs(merged.logs);
        setAppUsers(merged.appUsers);
        setRegulatoryStandards(merged.regulatoryStandards);
        setRegulatorySubjects(merged.regulatorySubjects);

        if (cloudData.managerEmail && cloudData.managerEmail !== managerEmail) {
          setManagerEmail(cloudData.managerEmail);
        }

        const fullCloudData = {
          ...cloudData,
          activityPlans: migratedPlans,
          teamMembers: cloudData.teamMembers || DEFAULT_TEAM_MEMBERS,
          appUsers: cloudData.appUsers || DEFAULT_APP_USERS,
          managerEmail: cloudData.managerEmail || 'brunadias@ctvacinas.org'
        };
        setBaseData(JSON.parse(JSON.stringify(fullCloudData)));
        persistDataLocally(fullCloudData);
      }
      setLastSync({ status: 'synced', timestamp: new Date().toISOString(), user: 'Auto-Sync' });
    } catch (err) {
      console.error('Auto-sync failed:', err);
    }
  };

  syncDataAutomaticallyRef.current = syncDataAutomatically;

  const verifyAndAuthorize = useCallback(async (
    currentAccount: AccountInfo | null,
    currentAppUsers: AppUser[],
    currentTeamMembers: TeamMember[]
  ) => {
    if (!currentAccount) {
      setIsAuthorized(null);
      setUnauthorizedReason(null);
      setIsLoading(false);
      return false;
    }

    const userEmails = getAccountEmails(currentAccount);

    // 1. Verificar se a conta Microsoft está com status 'blocked'
    const isBlocked = currentAppUsers.some(
      (user) => user.status === 'blocked' && userEmails.some(
        email => email === user.email.toLowerCase().trim() ||
                 email.split('@')[0] === user.email.toLowerCase().trim().split('@')[0] ||
                 isNameMatch(user.username, currentAccount.name)
      )
    );

    // 2. Condição A: Acesso liberado no site (Gestão de Usuários ou lista de permissões)
    const authorizedUser = currentAppUsers.find(
      (user) => user.status === 'active' && userEmails.some(
        email => email === user.email.toLowerCase().trim() ||
                 email.split('@')[0] === user.email.toLowerCase().trim().split('@')[0] ||
                 isNameMatch(user.username, currentAccount.name)
      )
    );

    const isWhitelisted = !isBlocked && userEmails.some(email => 
      ['brunardias@outlook.com', 'brunadias@ctvacinas.org', 'brunardiass@gmail.com', 'graziellarivelli@ctvacinas.org', 'priscilapassos@ctvacinas.org', 'marjoriecoimbra@gmail.com', 'tecaester@gmail.com', 'ester@ctvacinas.org', 'analuiza@ctvacinas.org', 'anaterzian@ctvacinas.org'].includes(email)
    );

    const hasAppAccess = !isBlocked && (!!authorizedUser || isWhitelisted);

    if (!hasAppAccess) {
      console.warn('Conta Microsoft autenticada, mas sem cadastro ativo no sistema:', currentAccount.username);
      setUnauthorizedReason('not_in_system');
      setIsAuthorized(false);
      setIsLoading(false);
      return false;
    }

    // 3. Condição B: Acesso ao SharePoint da plataforma de assuntos regulatórios
    const spCheck = await MicrosoftGraphService.checkSharePointRegulatoryAccess();
    if (!spCheck.hasAccess) {
      console.warn('Conta Microsoft sem permissão de acesso ao site do SharePoint:', spCheck.error);
      setUnauthorizedReason('no_sharepoint_access');
      setIsAuthorized(false);
      setIsLoading(false);
      return false;
    }

    // Ambas as condições satisfeitas: autorização direta, sem necessidade de senhas ou autenticadores adicionais
    setUnauthorizedReason(null);
    setIsAuthorized(true);
    setIsPasswordAuthenticated(true);
    setHasChosenModule(true);
    setView('tasks');

    const userName = authorizedUser?.username || currentAccount.name;
    const matchingMember = currentTeamMembers.find(m => isNameMatch(m.name, userName));
    if (matchingMember) {
      setSelectedProfile(matchingMember);
      setFilterMember(matchingMember.name);
    } else {
      const defaultLeader = currentTeamMembers.find(m => m.name.toLowerCase().includes('bruna')) || currentTeamMembers[0];
      if (defaultLeader) {
        setSelectedProfile(defaultLeader);
        setFilterMember(defaultLeader.name);
      }
    }

    try {
      await loadDataFromSharePoint();
    } catch (e) {
      console.warn('Erro ao sincronizar listas do SharePoint:', e);
    } finally {
      setIsLoading(false);
    }

    return true;
  }, []);

  useEffect(() => {
    const initAuth = async () => {
      // 1. Restaurar dados locais imediatamente para zero perda de dados entre recarregamentos
      let currentAppUsers = DEFAULT_APP_USERS;
      let currentTeamMembers = DEFAULT_TEAM_MEMBERS;
      try {
        const localSaved = localStorage.getItem(LOCAL_STORAGE_DATA_KEY);
        if (localSaved) {
          const parsed = JSON.parse(localSaved);
          if (parsed && typeof parsed === 'object') {
            console.log('Restaurando dados persistidos do armazenamento local...');
            applyData(parsed, 'local_storage');
            if (parsed.appUsers && parsed.appUsers.length > 0) {
              currentAppUsers = parsed.appUsers;
            }
            if (parsed.teamMembers && parsed.teamMembers.length > 0) {
              currentTeamMembers = parsed.teamMembers;
            }
          }
        } else {
          const serverRes = await fetch('/api/data').then(r => r.json()).catch(() => null);
          if (serverRes?.success && serverRes?.data) {
            console.log('Restaurando dados persistidos do servidor local...');
            applyData(serverRes.data, 'server_storage');
            if (serverRes.data.appUsers && serverRes.data.appUsers.length > 0) {
              currentAppUsers = serverRes.data.appUsers;
            }
            if (serverRes.data.teamMembers && serverRes.data.teamMembers.length > 0) {
              currentTeamMembers = serverRes.data.teamMembers;
            }
          }
        }
      } catch (e) {
        console.warn('Erro ao inicializar cache local:', e);
      }

      // 1.4 Garantir configuração do Supabase carregada (sincronizada via servidor para abas anônimas e novos acessos)
      try {
        await SupabaseService.ensureConfigLoaded();
      } catch (e) {}

      // 1.5 Carregar do Supabase imediatamente se configurado (metadados sempre disponíveis em todo acesso)
      if (SupabaseService.isConfigured()) {
        setSupabaseReadyTick(t => t + 1);
        try {
          console.log('[Supabase] Inicializando metadados do Supabase (Schema ctvacinas)...');
          const supaRes = await SupabaseService.loadAllData();
          if (supaRes.success && supaRes.data && supaRes.hasRemoteRecords) {
            applyData(supaRes.data, 'supabase_init');
            SupabaseService.getRemoteVersionStamp().then(stamp => {
              if (stamp) lastRemoteStampRef.current = stamp;
            }).catch(() => {});
            const now = new Date();
            const dateStr = now.toLocaleDateString('pt-BR');
            const timeStr = now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
            setLastSync({
              status: 'synced',
              isCloud: true,
              timestamp: now.toISOString(),
              user: 'Supabase',
              message: `Sincronizado com Supabase em ${dateStr} às ${timeStr}`
            });
            if (supaRes.data.appUsers && supaRes.data.appUsers.length > 0) {
              currentAppUsers = supaRes.data.appUsers;
            }
            if (supaRes.data.teamMembers && supaRes.data.teamMembers.length > 0) {
              currentTeamMembers = supaRes.data.teamMembers;
            }
          }
        } catch (supaErr) {
          console.warn('Aviso ao carregar do Supabase no boot:', supaErr);
        }
      }

      // 2. Autenticação estritamente via conta Microsoft (sessão ativa existente ou silent SSO corporativo)
      try {
        let acc = await MicrosoftGraphService.getAccount();
        if (!acc) {
          acc = await MicrosoftGraphService.attemptSilentLogin();
        }

        if (acc) {
          setAccount(acc);
          setIsMsalAuthenticated(true);
          await verifyAndAuthorize(acc, currentAppUsers, currentTeamMembers);
        } else {
          // Se não houver conta Microsoft conectada no momento, seleciona o perfil de liderança (Bruna Dias)
          // para abrir direto o bloco de notas de atividades
          const defaultLeader = currentTeamMembers.find(m => m.name.toLowerCase().includes('bruna')) || currentTeamMembers[0];
          if (defaultLeader) {
            setSelectedProfile(defaultLeader);
            setFilterMember(defaultLeader.name);
            setIsPasswordAuthenticated(true);
            setHasChosenModule(true);
            setView('tasks');
          }
          setIsLoading(false);
        }
      } catch (err) {
        console.error('Erro na verificação de autenticação Microsoft:', err);
        setIsLoading(false);
      } finally {
        // CRÍTICO: garante que o salvamento automático seja SEMPRE habilitado após o boot,
        // independentemente de haver sessão MSAL silenciosa ou acesso direto.
        isInitialLoad.current = false;
      }
    };

    initAuth();
  }, [verifyAndAuthorize]);

  useEffect(() => {
    if (isMsalAuthenticated && account && appUsers.length > 0 && isAuthorized === null) {
      verifyAndAuthorize(account, appUsers, teamMembers);
    }
  }, [isMsalAuthenticated, account, appUsers, teamMembers, isAuthorized, verifyAndAuthorize]);

  // Backup Diário no SharePoint acionado no primeiro acesso do dia com lock centralizado (Requisito 5)
  useEffect(() => {
    if (!isAuthorized || !isMsalAuthenticated) return;

    const checkAndRunDailyBackup = async () => {
      try {
        const lockRes = await fetch('/api/backup-daily-lock', { method: 'POST' }).then(r => r.json()).catch(() => null);
        if (!lockRes?.acquired) {
          return;
        }

        console.log('[Daily Backup] Lock adquirido para o primeiro acesso do dia:', lockRes.date);

        const currentState = {
          tasks, 
          projects, 
          teamMembers, 
          activityPlans, 
          notifications, 
          logs, 
          appUsers,
          regulatoryStandards,
          regulatorySubjects,
          vaccineCandidates,
          vaccineComponents,
          formulationBatches,
          vaccineImpurities,
          regulatoryEvidence,
          macroActivityConfigs,
          regulatoryInfoItems,
          repeatableRecords,
          regulatoryNarratives,
          regulatoryDocs,
          meetings,
          dossierContributions,
          taskGroups,
          profileTaskGroups: profileTaskGroupsMap,
          managerEmail
        };

        const backupRes = await MicrosoftGraphService.saveDailyBackupToSharePoint(currentState);

        await fetch('/api/backup-daily-complete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            date: lockRes.date,
            success: backupRes.success,
            files: backupRes.success ? [
              `backup_${lockRes.date}.json`,
              `gestao_projetos_${lockRes.date}.json`,
              `normas_regulatorias_${lockRes.date}.json`,
              `vacinas_componentes_${lockRes.date}.json`
            ] : [],
            error: backupRes.error,
            timestamp: new Date().toISOString()
          })
        }).catch(err => console.warn('Falha ao registrar conclusão de backup diário:', err));
      } catch (err) {
        console.warn('[Daily Backup] Falha na execução do backup diário:', err);
      }
    };

    const timer = setTimeout(checkAndRunDailyBackup, 4000);
    return () => clearTimeout(timer);
  }, [isAuthorized, isMsalAuthenticated, tasks, projects, teamMembers, meetings]);

  const resolveConflictsAndSave = async () => {
    setIsPreSaveModalOpen(false);
    loadDataFromSharePoint();
    setServerStateOnSave(null);
  };

  const handleUpdateGroups = useCallback(async (newGroups: TaskGroup[]) => {
    const currentUser = selectedProfile?.name || 'Sistema';
    const canonicalKey = normalizeProfileGroupKey(selectedProfile?.name || 'bruna');
    const nextProfileMap: Record<string, TaskGroup[]> = {
      ...profileTaskGroupsMap,
      [canonicalKey]: newGroups
    };

    setTaskGroups(newGroups);
    setProfileTaskGroupsMap(nextProfileMap);

    try {
      localStorage.setItem('ctvacinas_profile_task_groups', JSON.stringify(nextProfileMap));
      localStorage.setItem(`ctvacinas_task_groups_${canonicalKey}`, JSON.stringify(newGroups));
      if (canonicalKey === 'bruna') {
        localStorage.setItem('ctvacinas_task_groups', JSON.stringify(newGroups));
      }
      const cachedRaw = localStorage.getItem(LOCAL_STORAGE_DATA_KEY);
      if (cachedRaw) {
        const cachedData = JSON.parse(cachedRaw);
        if (cachedData && typeof cachedData === 'object') {
          cachedData.profileTaskGroups = nextProfileMap;
          cachedData.taskGroups = newGroups;
          localStorage.setItem(LOCAL_STORAGE_DATA_KEY, JSON.stringify(cachedData));
        }
      }
    } catch (e) {}

    // 1. Armazenamento primário: aguarda confirmação no Supabase ANTES de notificar outras abas/dispositivos
    let savedToSupabase = false;
    if (SupabaseService.isConfigured()) {
      savedToSupabase = await SupabaseService.saveTaskGroupsForProfile(canonicalKey, newGroups, currentUser);
      if (savedToSupabase) {
        const now = new Date();
        const dateStr = now.toLocaleDateString('pt-BR');
        const timeStr = now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
        setLastSync({
          status: 'synced',
          isCloud: true,
          timestamp: now.toISOString(),
          user: currentUser,
          message: `Dados sincronizados com o Supabase em ${dateStr} às ${timeStr}`
        });
      }
    }

    // 2. Atualiza cache no servidor backend e notifica todas as outras abas (normal, anônima e celular)
    fetch(`/api/task-groups?user=${encodeURIComponent(canonicalKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        groups: newGroups,
        user: currentUser,
        profileKey: canonicalKey,
        clientId: clientIdRef.current
      })
    }).catch(() => {});

    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({
        type: 'DATA_UPDATED',
        user: currentUser,
        clientId: clientIdRef.current,
        entity: 'task_groups',
        profileKey: canonicalKey
      }));
    }

    // Só marca dirty para salvamento completo em fallback caso o Supabase não tenha persistido diretamente
    if (!savedToSupabase) {
      setDataDirty();
    }
  }, [selectedProfile, profileTaskGroupsMap]);

  const handleSaveChanges = async (forceFullSave: boolean = false): Promise<boolean> => {
    if (!isDataDirtyRef.current && !forceFullSave) return true;

    if (saveInFlightRef.current) {
      pendingResaveRef.current = true;
      return false;
    }

    if (retrySaveTimeoutRef.current) {
      clearTimeout(retrySaveTimeoutRef.current);
      retrySaveTimeoutRef.current = null;
    }

    saveInFlightRef.current = true;
    const saveStartRevision = dirtyRevisionRef.current;

    const currentUser = selectedProfileRef.current?.name || 'Sistema';
    const activeCanonicalKey = normalizeProfileGroupKey(selectedProfileRef.current?.name || 'bruna');
    const snap = latestStateRef.current || {};
    const syncedProfileGroups: Record<string, TaskGroup[]> = {
      ...(snap.profileTaskGroups || {}),
      [activeCanonicalKey]: snap.taskGroups || []
    };
    const currentState = {
      ...snap,
      profileTaskGroups: syncedProfileGroups,
      lastEditor: currentUser
    };

    // 1. Sempre atualiza cache local imediatamente
    persistDataLocally(currentState);

    try {
      // 2. Armazenamento primário multiusuário: Supabase (Delta Upsert + Delete real)
      if (SupabaseService.isConfigured()) {
        setLastSync({
          status: 'syncing',
          isCloud: true,
          timestamp: new Date().toISOString(),
          user: currentUser,
          message: 'Salvando no Supabase...'
        });

        const supaRes = forceFullSave || !baseDataRef.current
          ? await SupabaseService.saveAllData(currentState, currentUser)
          : await SupabaseService.saveDeltaData(baseDataRef.current, currentState, currentUser);

        if (supaRes.success) {
          const updatedBase = JSON.parse(JSON.stringify(currentState));
          baseDataRef.current = updatedBase;
          setBaseData(updatedBase);

          // Atualiza o stamp remoto para evitar auto-sync redundante da própria escrita
          SupabaseService.getRemoteVersionStamp().then(stamp => {
            if (stamp) lastRemoteStampRef.current = stamp;
          }).catch(() => {});

          if (dirtyRevisionRef.current === saveStartRevision) {
            isDataDirtyRef.current = false;
            setIsDataDirty(false);
            const now = new Date();
            const dateStr = now.toLocaleDateString('pt-BR');
            const timeStr = now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
            setLastSync({
              status: 'synced',
              isCloud: true,
              timestamp: now.toISOString(),
              user: currentUser,
              message: `Salvo no Supabase em ${dateStr} às ${timeStr}`
            });
          }

          if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
            wsRef.current.send(JSON.stringify({ type: 'DATA_UPDATED', user: currentUser, clientId: clientIdRef.current }));
          }
          return true;
        } else {
          // CRÍTICO: mantém isDataDirty = true e exibe erro real para o usuário!
          const errMsg = supaRes.error || 'Falha ao salvar alterações no Supabase';
          console.error('[Supabase] Falha ao salvar no banco:', errMsg);
          setLastSync({
            status: 'error',
            isCloud: false,
            timestamp: new Date().toISOString(),
            user: currentUser,
            error: errMsg,
            message: 'Falha ao salvar no Supabase (tentando novamente...)'
          });
          retrySaveTimeoutRef.current = window.setTimeout(() => {
            if (isDataDirtyRef.current) {
              handleSaveChangesRef.current();
            }
          }, 5000);
          return false;
        }
      }

      // 3. Fallback de persistência no SharePoint apenas se o Supabase NÃO estiver configurado
      if (!isMsalAuthenticatedRef.current || !isAuthorizedRef.current) {
        setLastSync({
          status: 'disconnected',
          isCloud: false,
          timestamp: new Date().toISOString(),
          user: currentUser,
          message: 'Salvo apenas localmente (Supabase não configurado)'
        });
        return false;
      }

      setIsSyncingSharePoint(true);
      setLastSync({ status: 'syncing', isCloud: true, timestamp: new Date().toISOString(), user: 'SharePoint' });
      try {
        const modularRes = await MicrosoftGraphService.saveModularToSharePoint(currentState);
        const effectiveBase = baseDataRef.current || currentState;
        const granularRes = await MicrosoftGraphService.saveGranularToSharePoint(
          effectiveBase,
          currentState,
          spMetadataMapRef.current,
          currentUser
        );

        if (granularRes.spMetadataMap) {
          spMetadataMapRef.current = granularRes.spMetadataMap;
        }

        if (modularRes.success || granularRes.success) {
          const updatedBase = JSON.parse(JSON.stringify(currentState));
          baseDataRef.current = updatedBase;
          setBaseData(updatedBase);
          if (dirtyRevisionRef.current === saveStartRevision) {
            isDataDirtyRef.current = false;
            setIsDataDirty(false);
          }
          setLastSync({
            status: 'synced',
            isCloud: true,
            timestamp: new Date().toISOString(),
            user: currentUser,
            message: 'Sincronizado com SharePoint'
          });
          if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
            wsRef.current.send(JSON.stringify({ type: 'DATA_UPDATED', user: currentUser, clientId: clientIdRef.current }));
          }
          return true;
        } else {
          const errorMsg = modularRes.errors?.join(', ') || granularRes.error || 'Falha ao salvar no SharePoint';
          console.warn('Aviso no salvamento SharePoint:', errorMsg);
          setLastSync({
            status: 'error',
            isCloud: false,
            timestamp: new Date().toISOString(),
            user: currentUser,
            error: errorMsg
          });
          return false;
        }
      } catch (spErr: any) {
        console.error('Erro na sincronização SharePoint:', spErr);
        setLastSync({
          status: 'error',
          isCloud: false,
          timestamp: new Date().toISOString(),
          user: currentUser,
          error: spErr.message || 'Falha de conexão com SharePoint'
        });
        return false;
      } finally {
        setIsSyncingSharePoint(false);
      }
    } finally {
      saveInFlightRef.current = false;
      const hasNewerEdits = pendingResaveRef.current || dirtyRevisionRef.current > saveStartRevision;
      pendingResaveRef.current = false;
      if (hasNewerEdits && isDataDirtyRef.current) {
        window.setTimeout(() => {
          handleSaveChangesRef.current();
        }, 120);
      }
    }
  };

  handleSaveChangesRef.current = () => handleSaveChanges(false);

  const handleForceCloudSync = async () => {
    const currentUser = selectedProfileRef.current?.name || 'Sistema';

    // 1. Se o Supabase estiver configurado: salva alterações pendentes e busca atualizações de outros usuários
    if (SupabaseService.isConfigured()) {
      setIsSyncingSharePoint(true);
      setSyncToastMessage('Sincronizando dados com o Supabase...');
      try {
        if (isDataDirtyRef.current) {
          const ok = await handleSaveChanges(false);
          if (!ok) {
            setSyncToastMessage('Erro ao enviar alterações para o Supabase. Verifique a conexão.');
            setTimeout(() => setSyncToastMessage(null), 5000);
            return;
          }
        }
        await syncDataAutomatically();
        setSyncToastMessage('Dados sincronizados com sucesso no Supabase!');
        setTimeout(() => setSyncToastMessage(null), 3500);
      } catch (e: any) {
        setSyncToastMessage(`Erro na sincronização Supabase: ${e?.message || 'falha desconhecida'}`);
        setTimeout(() => setSyncToastMessage(null), 5000);
      } finally {
        setIsSyncingSharePoint(false);
      }

      // Se também estiver conectado ao Microsoft 365, atualiza o backup modular no SharePoint em segundo plano
      if (isMsalAuthenticatedRef.current && isAuthorizedRef.current) {
        MicrosoftGraphService.saveModularToSharePoint(latestStateRef.current).catch(() => {});
      }
      return;
    }

    // 2. Fallback SharePoint caso Supabase não esteja configurado
    if (!isMsalAuthenticated) {
      await handleLogin();
      return;
    }

    setIsSyncingSharePoint(true);
    setLastSync({ status: 'syncing', isCloud: true, timestamp: new Date().toISOString(), user: 'SharePoint' });
    setSyncToastMessage('Enviando arquivos JSON ao SharePoint...');

    try {
      const currentState = {
        ...(latestStateRef.current || {}),
        lastEditor: currentUser
      };

      const res = await MicrosoftGraphService.saveModularToSharePoint(currentState);
      if (res.success) {
        setLastSync({ 
          status: 'synced', 
          isCloud: true, 
          timestamp: new Date().toISOString(), 
          user: currentUser,
          message: 'Sincronizado com SharePoint' 
        });
        setSyncToastMessage('Todos os módulos e arquivos foram sincronizados no SharePoint!');
        setTimeout(() => setSyncToastMessage(null), 4000);
      } else {
        const errorText = res.errors?.join(', ') || 'Erro ao sincronizar com SharePoint';
        setLastSync({ 
          status: 'error', 
          isCloud: false, 
          timestamp: new Date().toISOString(), 
          user: currentUser,
          error: errorText 
        });
        setSyncToastMessage(`Erro: ${errorText}`);
        setTimeout(() => setSyncToastMessage(null), 5000);
      }
    } catch (e: any) {
      setLastSync({ 
        status: 'error', 
        isCloud: false, 
        timestamp: new Date().toISOString(), 
        user: currentUser,
        error: e.message 
      });
      setSyncToastMessage(`Falha de conexão: ${e.message}`);
      setTimeout(() => setSyncToastMessage(null), 5000);
    } finally {
      setIsSyncingSharePoint(false);
    }
  };

  const handleDownloadContextualExcel = (context: 'profile' | 'projects' | 'regulatory' | 'vaccines') => {
    const fullData = {
      tasks,
      projects,
      teamMembers,
      regulatoryStandards,
      regulatorySubjects,
      regulatoryDocs,
      regulatoryEvidence,
      dossierContributions,
      vaccineCandidates,
      vaccineComponents,
      formulationBatches
    };
    MicrosoftGraphService.downloadContextualExcel(context, fullData, selectedProfile?.name);
  };

  const handleSyncContextualExcel = async (context: 'profile' | 'projects' | 'regulatory' | 'vaccines') => {
    setIsSyncingSharePoint(true);
    try {
      const fullData = {
        tasks,
        projects,
        teamMembers,
        activityPlans,
        appUsers,
        managerEmail,
        notifications,
        logs,
        regulatoryStandards,
        regulatorySubjects,
        regulatoryDocs,
        regulatoryEvidence,
        regulatoryNarratives,
        regulatoryInfoItems,
        repeatableRecords,
        dossierContributions,
        vaccineCandidates,
        vaccineComponents,
        formulationBatches
      };

      // 1. Garante integridade persistindo a estrutura modular JSON por módulo/perfil
      await MicrosoftGraphService.saveModularToSharePoint(fullData, {});

      // 2. Sincroniza a planilha Excel do contexto solicitado
      const res = await MicrosoftGraphService.syncContextualExcelToSharePoint(context, fullData, selectedProfile?.name);
      setSyncToastMessage(res.message);
      setTimeout(() => setSyncToastMessage(null), 4500);
    } catch (err: any) {
      setSyncToastMessage(`Erro na sincronização: ${err.message}`);
      setTimeout(() => setSyncToastMessage(null), 4500);
    } finally {
      setIsSyncingSharePoint(false);
    }
  };

  useEffect(() => {
    if (isInitialLoad.current || !isDataDirty) return;
    if (saveDataTimeout.current) clearTimeout(saveDataTimeout.current);

    saveDataTimeout.current = window.setTimeout(() => {
      saveDataTimeout.current = null;
      handleSaveChangesRef.current();
    }, 400);

    return () => {
      if (saveDataTimeout.current) {
        clearTimeout(saveDataTimeout.current);
      }
    };
  }, [
    tasks,
    projects,
    teamMembers,
    activityPlans,
    notifications,
    logs,
    appUsers,
    regulatoryStandards,
    regulatorySubjects,
    vaccineCandidates,
    vaccineComponents,
    formulationBatches,
    vaccineImpurities,
    regulatoryEvidence,
    macroActivityConfigs,
    regulatoryInfoItems,
    repeatableRecords,
    regulatoryNarratives,
    regulatoryDocs,
    dossierContributions,
    meetings,
    taskGroups,
    profileTaskGroupsMap,
    managerEmail,
    dataVersion,
    isDataDirty
  ]);

  // Agendador de Backup Diário às 00:00 no SharePoint
  useEffect(() => {
    if (!isMsalAuthenticated || !isAuthorized) return;

    const checkAndRunDailyBackup = async () => {
      const todayStr = new Date().toISOString().split('T')[0];
      const lastBackupDate = localStorage.getItem('ct_last_daily_backup_date');

      if (lastBackupDate !== todayStr) {
        console.log(`[Backup Diário] Gerando snapshot consolidado de ${todayStr} no SharePoint...`);
        const fullData = {
          tasks,
          projects,
          teamMembers,
          activityPlans,
          appUsers,
          managerEmail,
          notifications,
          logs,
          regulatoryStandards,
          regulatorySubjects,
          regulatoryDocs,
          regulatoryEvidence,
          regulatoryNarratives,
          regulatoryInfoItems,
          repeatableRecords,
          dossierContributions,
          vaccineCandidates,
          vaccineComponents,
          formulationBatches,
          vaccineImpurities,
          meetings,
          taskGroups,
          profileTaskGroups: profileTaskGroupsMap
        };

        const res = await MicrosoftGraphService.saveDailyBackupToSharePoint(fullData);
        if (res.success) {
          localStorage.setItem('ct_last_daily_backup_date', todayStr);
          await SupabaseService.recordDailyBackupSuccess(todayStr, {
            projetos: (fullData.projects || []).length,
            tarefas: (fullData.tasks || []).length
          }, `Sistema/Backups_Diarios/backup_${todayStr}.json`, currentUserRole || 'Sistema');
          console.log(`[Backup Diário] Snapshot de ${todayStr} salvo com sucesso no SharePoint e registrado no Supabase.`);
        }
      }
    };

    checkAndRunDailyBackup();
    const interval = setInterval(checkAndRunDailyBackup, 60000);
    return () => clearInterval(interval);
  }, [isMsalAuthenticated, isAuthorized, tasks, projects, teamMembers, regulatoryStandards, vaccineCandidates]);

  const currentUserRole = useMemo(() => {
    // If authenticated via Microsoft Account
    if (account) {
      const userEmails = getAccountEmails(account);
      const isKnownAdmin = userEmails.some(email => 
        ['brunardias@outlook.com', 'brunadias@ctvacinas.org', 'brunardiass@gmail.com', 'graziellarivelli@ctvacinas.org', 'priscilapassos@ctvacinas.org'].includes(email.toLowerCase().trim())
      );
      if (isKnownAdmin) return 'admin';

      const authorizedUser = appUsers.find(
        (user) => user.status === 'active' && userEmails.some(
          email => email === user.email.toLowerCase().trim() ||
                   email.split('@')[0] === user.email.toLowerCase().trim().split('@')[0] ||
                   isNameMatch(user.username, account.name)
        )
      );
      if (authorizedUser) return authorizedUser.role;

      if (userEmails.some(email => email.includes('marjorie'))) return 'user_team_3';
      if (userEmails.some(email => email.includes('ester') || email.includes('tecaester'))) return 'user_team_2';
      if (userEmails.some(email => email.includes('analuiza'))) return 'user_team_4';
      if (userEmails.some(email => email.includes('anaterzian'))) return 'user_team_5';
    }

    // Profile selection / impersonation mode
    if (selectedProfile) {
      if (selectedProfile.id === 'tm_2' || selectedProfile.name?.toLowerCase().includes('bruna dias') || selectedProfile.isLeader) {
        return 'admin';
      }
    }

    return null;
  }, [account, appUsers, selectedProfile]);

  const hasFullAccess = useMemo(() => currentUserRole === 'admin', [currentUserRole]);
  const canCreate = useMemo(() => {
    if(selectedProfile?.id === 'team_view_user' && currentUserRole !== 'admin') {
        return false;
    }
    return isPasswordAuthenticated;
  }, [isPasswordAuthenticated, selectedProfile, currentUserRole]);

  const handleLogin = async () => {
    setIsLoading(true);
    setAuthError(null);
    setUnauthorizedReason(null);
    const result = await MicrosoftGraphService.login();
    if (result.success && result.account) {
      setAccount(result.account);
      setIsMsalAuthenticated(true);
      await verifyAndAuthorize(result.account, appUsers, teamMembers);
    } else {
      if (result.error) {
        setAuthError("Falha na autenticação com a conta Microsoft.");
      }
      setIsLoading(false);
    }
  };
  
  const handleLogout = async () => {
    await MicrosoftGraphService.logout();
    localStorage.removeItem('ct_sharepoint_active_user');
    sessionStorage.removeItem('ct_sharepoint_active_user');
    setIsMsalAuthenticated(false);
    setHasChosenModule(false);
    setSelectedProfile(null);
    setIsPasswordAuthenticated(false);
    setAccount(null);
    setIsAuthorized(null);
    setUnauthorizedReason(null);
  };
  
  const handleSaveLocalBackup = () => {
    const dataToSave = { 
      tasks, 
      projects, 
      teamMembers, 
      activityPlans, 
      notifications, 
      logs, 
      appUsers, 
      managerEmail,
      regulatoryStandards, 
      regulatorySubjects, 
      vaccineCandidates, 
      vaccineComponents, 
      formulationBatches,
      vaccineImpurities,
      regulatoryEvidence,
      macroActivityConfigs,
      regulatoryInfoItems,
      repeatableRecords,
      regulatoryNarratives,
      regulatoryDocs,
      meetings,
      dossierContributions,
      taskGroups,
      profileTaskGroups: profileTaskGroupsMap,
      exportDate: new Date().toISOString()
    };
    const blob = new Blob([JSON.stringify(dataToSave, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'db.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleLoadLocalBackup = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const content = e.target?.result;
          if (typeof content === 'string') {
            const data = JSON.parse(content);
            applyData(data, 'backup_' + Date.now());
            persistDataLocally(data);
            setDataDirty();
            setTimeout(() => {
              handleSaveChanges(true);
            }, 150);
            alert("Backup local carregado com sucesso! Todas as informações e projetos foram restaurados e salvos.");
          }
        } catch (error) {
          console.error("Erro ao ler backup:", error);
          alert("Erro ao ler o arquivo de backup. Verifique se o arquivo JSON é válido.");
        }
      };
      reader.readAsText(file);
    }
    if(fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleProfileSelect = (user: TeamMember) => {
    setSelectedProfile(user);
    setFilterMember(user.name);
    setLeadFilter('Todos');
    // Usuários ativos autenticados no SharePoint / sistema acessam sem requisição de senha
    setIsPasswordAuthenticated(true);

    // Carregar grupos deste perfil específico a partir do mapa do Supabase (ou iniciar zerado se for novo perfil)
    const canonicalKey = normalizeProfileGroupKey(user.name);
    if (Object.prototype.hasOwnProperty.call(profileTaskGroupsMap, canonicalKey)) {
      setTaskGroups(profileTaskGroupsMap[canonicalKey] || []);
    } else {
      try {
        const saved = localStorage.getItem(`ctvacinas_task_groups_${canonicalKey}`);
        if (saved) {
          const parsed = JSON.parse(saved);
          setTaskGroups(Array.isArray(parsed) ? parsed : []);
        } else {
          setTaskGroups([]);
        }
      } catch {
        setTaskGroups([]);
      }
    }

    if (user.isComiteGestor) {
      setProjectSubView('visual');
      setProjectVisualizationMode('phases');
    } else {
      setProjectSubView('management');
    }
  };

  const handleTeamViewSelect = () => {
    const teamViewerProfile: TeamMember = { id: 'team_view_user', name: 'Visão Geral da Equipe', role: 'Visualizador', isLeader: false };
    setSelectedProfile(teamViewerProfile);
    setFilterMember('Todos');
    setIsPasswordAuthenticated(true);
    setProjectSubView('management');
  };
  
  const handlePasswordConfirm = (password: string) => {
    if (password === selectedProfile?.password) {
      setIsPasswordAuthenticated(true);
      setPasswordError(null);
    } else {
      setPasswordError('Senha incorreta.');
    }
  };

  const handleSwitchProfile = () => {
    setSelectedProfile(null);
    setIsPasswordAuthenticated(false);
    setPasswordError(null);
    setIsSidebarOpen(false);
    setComiteImpersonatingFrom(null);
  };

  const handleStopImpersonation = () => {
    if (comiteImpersonatingFrom) {
      setSelectedProfile(comiteImpersonatingFrom);
      setComiteImpersonatingFrom(null);
      if (comiteImpersonatingFrom.isComiteGestor) {
        setProjectSubView('visual');
        setProjectVisualizationMode('phases');
      } else {
        setProjectSubView('management');
      }
    }
  };

  const handleImpersonate = (member: TeamMember) => {
    setComiteImpersonatingFrom(selectedProfile);
    setSelectedProfile(member);
    setIsPasswordAuthenticated(true);
    if (member.isComiteGestor) {
      setProjectSubView('visual');
      setProjectVisualizationMode('phases');
    } else {
      setProjectSubView('management');
    }
  };

  const mergeArrays = (serverArr: any[], localArr: any[], baseArr: any[]) => {
    if (!Array.isArray(serverArr)) return Array.isArray(localArr) ? localArr : [];
    if (!Array.isArray(localArr)) return serverArr;
    if (!Array.isArray(baseArr)) return localArr;

    const getKey = (item: any) => String(item?.id || item?.email || item?.name || '');
    const serverMap = new Map<string, any>();
    const localMap = new Map<string, any>();
    const baseMap = new Map<string, any>();

    serverArr.forEach(item => { const k = getKey(item); if (k) serverMap.set(k, item); });
    localArr.forEach(item => { const k = getKey(item); if (k) localMap.set(k, item); });
    baseArr.forEach(item => { const k = getKey(item); if (k) baseMap.set(k, item); });

    const orderedKeys = new Set<string>([
      ...localArr.map(getKey).filter(Boolean),
      ...serverArr.map(getKey).filter(Boolean)
    ]);

    const merged: any[] = [];

    orderedKeys.forEach((key) => {
      const sItem = serverMap.get(key);
      const lItem = localMap.get(key);
      const bItem = baseMap.get(key);

      if (!bItem) {
        // Criado localmente ou por outro usuário
        if (lItem) merged.push(lItem);
        else if (sItem) merged.push(sItem);
        return;
      }

      if (lItem && sItem) {
        const localChanged = JSON.stringify(lItem) !== JSON.stringify(bItem);
        merged.push(localChanged ? lItem : sItem);
        return;
      }

      if (!lItem && sItem) {
        // Excluído localmente: só mantém se outro usuário editou no servidor
        const serverChanged = JSON.stringify(sItem) !== JSON.stringify(bItem);
        if (serverChanged) merged.push(sItem);
        return;
      }

      if (lItem && !sItem) {
        // Excluído no servidor por outro usuário: só restaura se este usuário alterou localmente
        const localChanged = JSON.stringify(lItem) !== JSON.stringify(bItem);
        if (localChanged) merged.push(lItem);
      }
    });

    return merged;
  };

  const handleSaveTask = (task: Task) => {
    const isEditing = !!task.id && tasks.some(t => t.id === task.id);
    const taskToSave = { ...task };
    
    if (!isEditing) {
        taskToSave.id = `task_${Date.now()}`;
    }

    const oldTask = isEditing ? tasks.find(t => t.id === task.id) : null;
    
    if (isEditing && oldTask) {
        const updates: TaskNote[] = taskToSave.updates ? [...taskToSave.updates] : [];
        if(selectedProfile) {
            const createNote = (noteText: string) => {
                updates.unshift({
                    id: `note_${Date.now()}_${Math.random()}`,
                    date: new Date().toISOString(),
                    user: selectedProfile.name,
                    note: noteText,
                });
            };

            if (oldTask.status !== taskToSave.status) {
                createNote(`Status alterado de "${oldTask.status}" para "${taskToSave.status}".`);
            }
            if (oldTask.priority !== taskToSave.priority) {
                createNote(`Prioridade alterada de "${oldTask.priority || 'Sem prioridade'}" para "${taskToSave.priority}".`);
                const prioLog: ActivityLog = {
                  id: `log_${Date.now()}`,
                  action: 'EDIÇÃO',
                  taskTitle: taskToSave.activity,
                  user: selectedProfile.name,
                  timestamp: new Date().toISOString(),
                  reason: `Prioridade alterada de "${oldTask.priority || 'Sem prioridade'}" para "${taskToSave.priority}".`,
                  refId: taskToSave.id,
                  refType: 'task'
                };
                setLogs(prev => { setDataDirty(); return [prioLog, ...prev]; });
            }
            if (oldTask.completionDate !== taskToSave.completionDate) {
                createNote(`Prazo alterado de "${oldTask.completionDate || 'Sem prazo'}" para "${taskToSave.completionDate || 'Sem prazo'}".`);
                
                // Garantir histórico de alteração de prazo
                const hasDlRecord = taskToSave.deadlineHistory?.some(dh => dh.newDate === taskToSave.completionDate);
                if (!hasDlRecord && taskToSave.completionDate) {
                  taskToSave.deadlineHistory = [
                    {
                      id: `dl_${Date.now()}`,
                      previousDate: oldTask.completionDate || '',
                      newDate: taskToSave.completionDate,
                      changedBy: selectedProfile.name,
                      changedAt: new Date().toISOString(),
                      reason: 'Alteração de prazo na edição da atividade'
                    },
                    ...(taskToSave.deadlineHistory || [])
                  ];
                }

                const dlLog: ActivityLog = {
                  id: `log_${Date.now()}`,
                  action: 'EDIÇÃO',
                  taskTitle: taskToSave.activity,
                  user: selectedProfile.name,
                  timestamp: new Date().toISOString(),
                  reason: `Prazo alterado de "${oldTask.completionDate || 'Sem prazo'}" para "${taskToSave.completionDate || 'Sem prazo'}".`,
                  refId: taskToSave.id,
                  refType: 'task'
                };
                setLogs(prev => { setDataDirty(); return [dlLog, ...prev]; });
            }
            if (oldTask.projectLead !== taskToSave.projectLead) {
                createNote(`Responsável alterado de "${oldTask.projectLead}" para "${taskToSave.projectLead}".`);
                const leadLog: ActivityLog = {
                  id: `log_${Date.now()}`,
                  action: 'EDIÇÃO',
                  taskTitle: taskToSave.activity,
                  user: selectedProfile.name,
                  timestamp: new Date().toISOString(),
                  reason: `Responsável alterado para "${taskToSave.projectLead}".`,
                  refId: taskToSave.id,
                  refType: 'task'
                };
                setLogs(prev => { setDataDirty(); return [leadLog, ...prev]; });
            }
            if (oldTask.reportStage !== taskToSave.reportStage) {
                createNote(`Etapa do fluxo de revisão alterada para "${taskToSave.reportStage}".`);
            }
            if (oldTask.currentReviewer !== taskToSave.currentReviewer) {
                if (taskToSave.currentReviewer) {
                    createNote(`Novo revisor atribuído: "${taskToSave.currentReviewer}".`);
                } else if (oldTask.currentReviewer) {
                    createNote(`Revisor "${oldTask.currentReviewer}" foi removido.`);
                }
                taskToSave.completedCollaborators = []; // Limpa o status de conclusão se o revisor mudar
            }
            if (oldTask.isReport && !taskToSave.isReport) {
                createNote('Fluxo de revisão desativado.');
                taskToSave.completedCollaborators = []; // Limpa o status se o fluxo for desativado
            }
        }
        taskToSave.updates = updates;

        if (oldTask.isReport && !taskToSave.isReport) {
            taskToSave.currentReviewer = undefined;
            taskToSave.reportStage = 'Em Elaboração';
        }
    } else {
      // Nova atividade criada
      if (selectedProfile) {
        const createLog: ActivityLog = {
          id: `log_${Date.now()}`,
          action: 'CRIAÇÃO',
          taskTitle: taskToSave.activity,
          user: selectedProfile.name,
          timestamp: new Date().toISOString(),
          reason: `Atividade criada no projeto ${taskToSave.project}.`,
          refId: taskToSave.id,
          refType: 'task'
        };
        setLogs(prev => { setDataDirty(); return [createLog, ...prev]; });
      }
    }
    
    const wasJustCompleted = (taskToSave.status === 'Concluída' && oldTask?.status !== 'Concluída') || 
                             (taskToSave.isReport && (taskToSave.reportStage === 'Concluído' || taskToSave.reportStage === 'Concluído e Assinado') && 
                              (!oldTask?.isReport || (oldTask.reportStage !== 'Concluído' && oldTask.reportStage !== 'Concluído e Assinado')));

    if (wasJustCompleted) {
      const today = new Date();
      const year = today.getFullYear();
      const month = String(today.getMonth() + 1).padStart(2, '0');
      const day = String(today.getDate()).padStart(2, '0');
      const todayStr = `${year}-${month}-${day}`;
      
      // Se o status mudou para concluída e a data de entrega não foi alterada manualmente nesta edição, define como hoje
      if (taskToSave.completionDate === oldTask?.completionDate || !taskToSave.completionDate) {
        taskToSave.completionDate = todayStr;
      }
      
      // Define o progresso como 100% automaticamente ao concluir
      taskToSave.progress = 100;
      
      // Garante que o status também seja 'Concluída' se o fluxo de revisão foi finalizado
      if (taskToSave.isReport && (taskToSave.reportStage === 'Concluído' || taskToSave.reportStage === 'Concluído e Assinado')) {
        taskToSave.status = 'Concluída';
      }
    }

    if (
      taskToSave.isReport &&
      taskToSave.reportStage === 'Próximo Revisor (equipe AR)' &&
      taskToSave.currentReviewer &&
      (!oldTask || oldTask.currentReviewer !== taskToSave.currentReviewer || oldTask.reportStage !== 'Próximo Revisor (equipe AR)')
    ) {
      const newNotification: AppNotification = {
        id: `notif_${Date.now()}`,
        userId: taskToSave.currentReviewer,
        message: `Revisão: ${taskToSave.activity}`,
        timestamp: new Date().toISOString(),
        read: false,
        type: 'REVIEW_ASSIGNED',
        refId: taskToSave.id,
      };
      setNotifications(prev => { setDataDirty(); return [...prev, newNotification]; });
    }

    setTasks(prev => { setDataDirty(); return isEditing ? prev.map(t => t.id === taskToSave.id ? taskToSave : t) : [taskToSave, ...prev]; });

    // Encaminhar atividade com impacto/contribuição regulatória para a Central de Validação do Projeto (Item 1)
    if (taskToSave.isRegulatoryContribution || taskToSave.generatesRegulatoryContent) {
      const projNameOrId = taskToSave.project;
      if (projNameOrId && projNameOrId !== 'Geral') {
        setProjects(prevProjects => {
          const targetProj = prevProjects.find(p => 
            p.id === projNameOrId || 
            p.name === projNameOrId || 
            p.name.toLowerCase().trim() === projNameOrId.toLowerCase().trim()
          );

          if (!targetProj) return prevProjects;

          const contribId = `contrib_task_${taskToSave.id}`;
          const currentContribs = targetProj.contributions || [];
          const existingIdx = currentContribs.findIndex(c => c.id === contribId || c.originDetails === taskToSave.id);

          const contribItem: ProjectContributionItem = {
            id: contribId,
            projectId: targetProj.id,
            title: `Atividade: ${taskToSave.activity}`,
            origin: 'Atividade',
            originDetails: taskToSave.id,
            source: 'atividade',
            content: (taskToSave.description || taskToSave.activity || '').trim(),
            evidenceLink: taskToSave.fileLocation || undefined,
            date: taskToSave.completionDate || taskToSave.requestDate || new Date().toISOString().split('T')[0],
            createdAt: existingIdx >= 0 ? currentContribs[existingIdx].createdAt : new Date().toISOString(),
            author: taskToSave.projectLead || selectedProfile?.name || 'Equipe',
            status: existingIdx >= 0 ? currentContribs[existingIdx].status : 'pendente',
            linkedPhase: targetProj.phases?.[0] || 'Descoberta / Prova de Conceito',
            justification: existingIdx >= 0 ? currentContribs[existingIdx].justification : taskToSave.regulatoryNotes
          };

          let updatedContribs: ProjectContributionItem[];
          if (existingIdx >= 0) {
            updatedContribs = currentContribs.map((c, idx) => idx === existingIdx ? { ...c, ...contribItem, status: c.status } : c);
          } else {
            updatedContribs = [contribItem, ...currentContribs];
          }

          return prevProjects.map(p => p.id === targetProj.id ? { ...p, contributions: updatedContribs } : p);
        });
      }
    }

    setIsModalOpen(false);
    setSelectedTask(null);
  };

  const handleConvertToActivity = useCallback((
    targetProjectId: string,
    targetMacroId: string,
    actionItem: MeetingActionItem,
    targetMicroId?: string,
    customMicroName?: string,
    assigneeOverride?: string,
    dueDateOverride?: string
  ) => {
    let finalMicroId = targetMicroId;
    let finalMicroName = customMicroName || actionItem.action;

    setProjects(prevProjects => {
      const targetProject = prevProjects.find(p => p.id === targetProjectId);
      if (!targetProject) return prevProjects;

      const targetMacro = targetProject.macroActivities.find(m => m.id === targetMacroId);
      if (!targetMacro) return prevProjects;

      const updatedMacroActivities = targetProject.macroActivities.map(m => {
        if (m.id === targetMacroId) {
          if (targetMicroId) {
            return {
              ...m,
              microActivities: m.microActivities.map(mic => {
                if (mic.id === targetMicroId) {
                  const prevObs = mic.observations ? mic.observations + '\n' : '';
                  return {
                    ...mic,
                    observations: `${prevObs}[Encaminhamento de Reunião]: ${actionItem.action} (Responsável: ${assigneeOverride || actionItem.responsible || mic.assignee}, Prazo: ${dueDateOverride || actionItem.dueDate || mic.dueDate})`,
                    assignee: assigneeOverride || actionItem.responsible || mic.assignee,
                    dueDate: dueDateOverride || actionItem.dueDate || mic.dueDate
                  };
                }
                return mic;
              })
            };
          } else {
            const generatedId = 'micro_' + Math.random().toString(36).substring(2, 9);
            finalMicroId = generatedId;
            const newMicro = {
              id: generatedId,
              name: finalMicroName,
              assignee: assigneeOverride || actionItem.responsible || 'Usuário',
              dueDate: dueDateOverride || actionItem.dueDate || new Date().toISOString().split('T')[0],
              status: 'Planejado' as const,
              observations: `Atividade originada do encaminhamento de reunião: "${actionItem.action}".`,
              progress: 0
            };
            return {
              ...m,
              microActivities: [...m.microActivities, newMicro]
            };
          }
        }
        return m;
      });

      const updatedProject = {
        ...targetProject,
        macroActivities: updatedMacroActivities
      };

      return prevProjects.map(p => p.id === targetProjectId ? updatedProject : p);
    });

    setDataDirty();

    return {
      success: true,
      microId: finalMicroId,
      microName: finalMicroName
    };
  }, []);

  const handleCompleteCollaboration = (taskId: string) => {
    if (!selectedProfile) return;
    const collaboratorName = selectedProfile.name;

    setTasks(currentTasks => { 
      setDataDirty();
      return currentTasks.map(task => {
        if (task.id === taskId) {
            const completed = task.completedCollaborators || [];
            if (!completed.includes(collaboratorName)) {
                const newNote: TaskNote = {
                    id: `note_collab_${Date.now()}`,
                    date: new Date().toISOString(),
                    user: collaboratorName,
                    note: 'Colaboração/Revisão finalizada.'
                };
                return {
                    ...task,
                    completedCollaborators: [...completed, collaboratorName],
                    updates: [newNote, ...task.updates]
                };
            }
        }
        return task;
    })});
  };

  const handleOpenDeleteItemModal = (item: { type: 'task' | 'project' | 'macro' | 'micro', ids: { taskId?: string; projectId?: string; macroId?: string; microId?: string; }, name: string }) => {
    setDeleteTarget({
      type: item.type,
      name: item.name,
      ids: item.ids,
    });
    setIsDeleteModalOpen(true);
  };

  const handleConfirmDeletion = (reason: string) => {
    if (!deleteTarget || !selectedProfile) return;
    
    const { type, ids } = deleteTarget;
    let refId: string | undefined;
    let refType: 'task' | 'project' | undefined;

    if (type === 'task' && ids.taskId) {
        refId = ids.taskId;
        refType = 'task';
    } else if (type === 'project' && ids.projectId) {
        refId = ids.projectId;
        refType = 'project';
    }

    const newLog: ActivityLog = {
      id: `log_${Date.now()}`,
      action: 'EXCLUSÃO',
      taskTitle: deleteTarget.name,
      user: selectedProfile.name,
      timestamp: new Date().toISOString(),
      reason: reason,
      refId: refId,
      refType: refType,
    };
    setLogs(prev => { setDataDirty(); return [newLog, ...prev]; });


    if (type === 'task' && ids.taskId) {
      setTasks(prev => { setDataDirty(); return prev.map(t =>
        t.id === ids.taskId ? { ...t, deleted: true, deletionReason: reason, deletionDate: new Date().toISOString() } : t
      ); });
    } else if (type === 'project' && ids.projectId) {
       setProjects(prev => { setDataDirty(); return prev.map(p =>
        p.id === ids.projectId ? { ...p, deleted: true, deletionReason: reason, deletionDate: new Date().toISOString() } : p
      ); });
    } else if (type === 'macro' && ids.projectId && ids.macroId) {
      setProjects(prev => { setDataDirty(); return prev.map(p =>
        p.id === ids.projectId
          ? { ...p, macroActivities: p.macroActivities.filter(m => m.id !== ids.macroId) }
          : p
      ); });
    } else if (type === 'micro' && ids.projectId && ids.macroId && ids.microId) {
      setProjects(prev => { setDataDirty(); return prev.map(p => {
        if (p.id !== ids.projectId) return p;
        return {
          ...p,
          macroActivities: p.macroActivities.map(m => {
            if (m.id !== ids.macroId) return m;
            return {
              ...m,
              microActivities: m.microActivities.filter(mi => mi.id !== ids.microId)
            };
          })
        };
      }); });
    }

    setIsDeleteModalOpen(false);
    setDeleteTarget(null);
  };

  const handleRestoreItem = (refId: string, refType: 'task' | 'project') => {
    if (!selectedProfile) return;

    let itemName = '';
    if (refType === 'task') {
      const taskToRestore = tasks.find(t => t.id === refId);
      if (taskToRestore) {
        itemName = taskToRestore.activity;
        setTasks(prev => { setDataDirty(); return prev.map(t => t.id === refId ? { ...t, deleted: false, deletionReason: undefined, deletionDate: undefined } : t); });
      }
    } else if (refType === 'project') {
      const projectToRestore = projects.find(p => p.id === refId);
      if (projectToRestore) {
        itemName = projectToRestore.name;
        setProjects(prev => { setDataDirty(); return prev.map(p => p.id === refId ? { ...p, deleted: false, deletionReason: undefined, deletionDate: undefined } : p); });
      }
    }

    const newLog: ActivityLog = {
      id: `log_${Date.now()}`,
      action: 'RESTAURAÇÃO',
      taskTitle: itemName,
      user: selectedProfile.name,
      timestamp: new Date().toISOString(),
      reason: 'Item restaurado via painel de auditoria.',
      refId,
      refType,
    };
    setLogs(prev => { setDataDirty(); return [newLog, ...prev]; });
  };

  const handleClearLog = (logId: string) => {
    if (confirm('Tem certeza que deseja remover este registro de log permanentemente?')) {
      setLogs(prev => { setDataDirty(); return prev.filter(log => log.id !== logId); });
    }
  };

  const handleClearAllLogs = () => {
    if (confirm('ATENÇÃO: Isso removerá TODOS os registros de auditoria permanentemente. Deseja continuar?')) {
      setLogs(() => { setDataDirty(); return []; });
    }
  };


  const handleNotificationClick = (notification: AppNotification) => {
    const task = tasks.find(t => t.id === notification.refId);
    if (task) {
      setSelectedTask(task);
      setIsDetailsOpen(true);
      setNotifications(current => { setDataDirty(); return current.map(n => n.id === notification.id ? { ...n, read: true } : n); });
    }
  };
  
  const handleClearSingleNotification = (notificationId: string) => {
    setNotifications(current => { setDataDirty(); return current.map(n => n.id === notificationId ? { ...n, read: true } : n); });
  };

  const handleClearAllReviewNotifications = () => {
    if (!selectedProfile) return;
    setNotifications(current => { setDataDirty(); return current.map(n => 
      (n.userId === selectedProfile.name && n.type === 'REVIEW_ASSIGNED') ? { ...n, read: true } : n
    ); });
  };
  
  const handleNavigateToProject = (projectId: string) => {
    setInitialProjectId(projectId);
    setView('projects');
    setProjectSubView('management');
  };

  const handleNavigateToMicroActivity = (projectId: string, microId: string) => {
    setInitialProjectId(projectId);
    setTargetMicroId(microId);
    setView('projects');
    setProjectSubView('management');
  };

  useEffect(() => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN && selectedProfile?.name && selectedProfile.name !== 'Visão Geral da Equipe') {
      wsRef.current.send(JSON.stringify({ type: 'USER_JOINED', user: selectedProfile.name }));
    }
  }, [selectedProfile]);

  const pendingReviewCount = useMemo(() => {
    const user = selectedProfile?.name;
    if (!user || user === 'Visão Geral da Equipe') return 0;
    return notifications.filter(n => n.userId === user && !n.read && n.type === 'REVIEW_ASSIGNED').length;
  }, [notifications, selectedProfile]);

  const activeProjects = useMemo(() => {
    const normalizeKey = (val?: string) =>
      (val || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\s+/g, ' ')
        .trim();

    const deletedTestProjectNames = new Set(['teste', 'teste_final', 'teste final']);

    // Track latest deletion/restoration log timestamps per project id and normalized name
    const latestDeleteById: Record<string, number> = {};
    const latestRestoreById: Record<string, number> = {};
    const latestDeleteByName: Record<string, number> = {};
    const latestRestoreByName: Record<string, number> = {};

    (logs || []).forEach(log => {
      if (!log || (log.action !== 'EXCLUSÃO' && log.action !== 'RESTAURAÇÃO')) return;
      const ts = log.timestamp ? new Date(log.timestamp).getTime() : 0;
      const safeTs = Number.isNaN(ts) ? 0 : ts;
      const titleKey = normalizeKey(log.taskTitle);

      if (log.action === 'EXCLUSÃO') {
        if (log.refType === 'project' && log.refId) {
          latestDeleteById[log.refId] = Math.max(latestDeleteById[log.refId] || 0, safeTs);
        }
        if (log.refType === 'project' && titleKey) {
          latestDeleteByName[titleKey] = Math.max(latestDeleteByName[titleKey] || 0, safeTs);
        }
      } else if (log.action === 'RESTAURAÇÃO') {
        if (log.refId) {
          latestRestoreById[log.refId] = Math.max(latestRestoreById[log.refId] || 0, safeTs);
        }
        if (titleKey) {
          latestRestoreByName[titleKey] = Math.max(latestRestoreByName[titleKey] || 0, safeTs);
        }
      }
    });

    return projects.filter(p => {
      if (!p) return false;
      const rawDeleted = (p as any).deleted;
      const isFlagDeleted =
        rawDeleted === true ||
        String(rawDeleted).toLowerCase() === 'true' ||
        (p as any).isDeleted === true ||
        Boolean(p.deletionDate) ||
        Boolean(p.deletionReason) ||
        normalizeKey(p.status) === 'excluido';
      if (isFlagDeleted) return false;

      const nameKey = normalizeKey(p.name);
      if (deletedTestProjectNames.has(nameKey)) return false;

      const delTs = Math.max(latestDeleteById[p.id] || 0, latestDeleteByName[nameKey] || 0);
      if (delTs > 0) {
        const resTs = Math.max(latestRestoreById[p.id] || 0, latestRestoreByName[nameKey] || 0);
        if (delTs >= resTs) return false;
      }

      return true;
    });
  }, [projects, logs]);

  useEffect(() => {
    if (!selectedProjectIdForView && activeProjects.length > 0) {
      setSelectedProjectIdForView(activeProjects[0].id);
    }
  }, [activeProjects, selectedProjectIdForView]);

  const uniqueLeads = useMemo(() => {
    const leads = new Set(tasks.filter(t => !t.deleted).map(t => t.projectLead));
    return ['Todos', ...Array.from(leads).sort()];
  }, [tasks]);

  const uniqueProjects = useMemo(() => {
    const projectsList = new Set(activeProjects.map(p => p.name));
    return ['Todos', 'Geral', ...Array.from(projectsList).sort()];
  }, [activeProjects]);

  const tasksForBoard = useMemo(() => {
    return tasks.filter(t => {
      if (t.deleted) return false;

      const memberMatch =
        filterMember === 'Todos' ||
        isNameMatch(t.projectLead, filterMember) ||
        (Array.isArray(t.collaborators) && t.collaborators.some(c => isNameMatch(c, filterMember))) ||
        isNameMatch(t.currentReviewer, filterMember);

      const statusMatch = statusFilter === 'Todos' || t.status === statusFilter;
      const leadMatch = leadFilter === 'Todos' || isNameMatch(t.projectLead, leadFilter);
      const projectMatch = projectFilter === 'Todos' || t.project === projectFilter;

      const dateFilterMatch = (() => {
        if (dateFilterType === 'all' || (!startDateFilter && !endDateFilter)) {
          return true;
        }

        const dateField = dateFilterType === 'requestDate' ? t.requestDate : t.completionDate;
        if (!dateField) return false;

        const taskDate = new Date(dateField + 'T00:00:00');
        
        const start = startDateFilter ? new Date(startDateFilter + 'T00:00:00') : null;
        const end = endDateFilter ? new Date(endDateFilter + 'T00:00:00') : null;

        if (start && taskDate < start) return false;
        if (end && taskDate > end) return false;
        
        return true;
      })();

      return memberMatch && statusMatch && leadMatch && projectMatch && dateFilterMatch;
    });
  }, [tasks, filterMember, statusFilter, leadFilter, projectFilter, dateFilterType, startDateFilter, endDateFilter]);
  
  const allMicroTasksForUser = useMemo(() => {
    if (!selectedProfile) return [];

    const isComiteGestor = selectedProfile.isComiteGestor || selectedProfile.name === 'Comitê Gestor' || selectedProfile.name === 'Visão Geral da Equipe';
    const profileName = selectedProfile.name;

    const relevantProjects = activeProjects.filter(p => 
      isComiteGestor || isNameMatch(p.responsible, profileName)
    );
    
    const allMicroTasks: AugmentedMicroActivity[] = [];
    for (const project of relevantProjects) {
        const canSeeAllInProject = isComiteGestor || isNameMatch(project.responsible, profileName);
        for (const macro of project.macroActivities || []) {
            for (const micro of macro.microActivities || []) {
                if (canSeeAllInProject || isNameMatch(micro.assignee, profileName)) {
                    allMicroTasks.push({
                        ...micro,
                        projectId: project.id,
                        projectName: project.name,
                        macroId: macro.id,
                        macroName: macro.name,
                        macroPrerequisites: macro.prerequisites,
                        macroDueDate: macro.dueDate,
                    });
                }
            }
        }
    }
    return allMicroTasks;
  }, [activeProjects, selectedProfile]);

  const microTasksForBoard = useMemo(() => {
    return allMicroTasksForUser.filter(micro => {
        const projectMatch = projTask_projectFilter === 'Todos' || micro.projectName === projTask_projectFilter;
        const statusMatch = projTask_statusFilter === 'Todos' || micro.status === projTask_statusFilter;
        const assigneeMatch = projTask_assigneeFilter === 'Todos' || micro.assignee === projTask_assigneeFilter;
        
        const dateFilterMatch = (() => {
            if (projTask_dateFilterType === 'all' || (!projTask_startDateFilter && !projTask_endDateFilter)) return true;
            if (!micro.dueDate) return false;
            
            const taskDate = new Date(micro.dueDate + 'T00:00:00');
            const start = projTask_startDateFilter ? new Date(projTask_startDateFilter + 'T00:00:00') : null;
            const end = projTask_endDateFilter ? new Date(projTask_endDateFilter + 'T00:00:00') : null;

            if (start && taskDate < start) return false;
            if (end && taskDate > end) return false;
            
            return true;
        })();

        return projectMatch && statusMatch && assigneeMatch && dateFilterMatch;
    });
  }, [allMicroTasksForUser, projTask_projectFilter, projTask_statusFilter, projTask_assigneeFilter, projTask_dateFilterType, projTask_startDateFilter, projTask_endDateFilter]);
  
  const normalizeProjectMatchKey = (value?: string): string =>
    (value || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[–—]/g, '-')
      .replace(/\s+/g, ' ')
      .trim();

  const responsibleProjectsForUser = useMemo(() => {
    if (!selectedProfile) return [];
    const isComite =
      selectedProfile.isComiteGestor ||
      selectedProfile.name === 'Comitê Gestor' ||
      selectedProfile.name === 'Visão Geral da Equipe';
    return activeProjects.filter(
      p => isComite || isNameMatch(p.responsible, selectedProfile.name)
    );
  }, [activeProjects, selectedProfile]);

  const projectLinkedMemberTasks = useMemo(() => {
    if (responsibleProjectsForUser.length === 0) return [];
    const projectKeys = new Set<string>();
    responsibleProjectsForUser.forEach(p => {
      const nameKey = normalizeProjectMatchKey(p.name);
      const idKey = normalizeProjectMatchKey(p.id);
      if (nameKey) projectKeys.add(nameKey);
      if (idKey) projectKeys.add(idKey);
    });

    return tasks.filter(t => {
      if (t.deleted) return false;
      const taskProjKey = normalizeProjectMatchKey(t.project);
      if (!taskProjKey || taskProjKey === 'geral') return false;
      return projectKeys.has(taskProjKey);
    });
  }, [tasks, responsibleProjectsForUser]);

  const uniqueProjectsForMicroTasks = useMemo(
    () => [
      'Todos',
      ...Array.from(
        new Set([
          ...allMicroTasksForUser.map(m => m.projectName),
          ...responsibleProjectsForUser.map(p => p.name)
        ])
      )
    ],
    [allMicroTasksForUser, responsibleProjectsForUser]
  );
  const uniqueAssigneesForMicroTasks = useMemo(() => ['Todos', ...Array.from(new Set(allMicroTasksForUser.map(m => m.assignee)))], [allMicroTasksForUser]);

  const activeProfileOwnerName = selectedProfile?.name || account?.name || 'Usuário';
  const activeProfileEmailOptions = useMemo(
    () => resolveProfileCandidateEmails(selectedProfile?.name, appUsers, account?.username),
    [selectedProfile?.name, appUsers, account?.username]
  );
  const activeProfileOwnerEmail = activeProfileEmailOptions.suggestedEmail;

  const handleSaveMicroNotification = useCallback((
    projectId: string,
    macroId: string,
    microId: string,
    config: ActivityNotificationConfig
  ) => {
    const targetProject = projects.find(p => p.id === projectId);
    const targetMacro = targetProject?.macroActivities?.find(m => m.id === macroId);
    const targetMicro = targetMacro?.microActivities?.find(mic => mic.id === microId);
    if (!targetProject || !targetMacro || !targetMicro) return;

    const nowIso = new Date().toISOString();
    setProjects(prev =>
      prev.map(p => {
        if (p.id !== projectId) return p;
        return {
          ...p,
          macroActivities: (p.macroActivities || []).map(macro => {
            if (macro.id !== macroId) return macro;
            return {
              ...macro,
              microActivities: (macro.microActivities || []).map(mic =>
                mic.id === microId
                  ? {
                      ...mic,
                      emailNotificationEnabled: config.enabled,
                      emailNotificationLeadDays: config.leadDays,
                      emailNotificationRecipient: config.enabled ? config.recipientEmail : mic.emailNotificationRecipient,
                      emailNotificationProfileName: config.enabled ? activeProfileOwnerName : mic.emailNotificationProfileName,
                      emailNotificationEnabledAt: config.enabled ? nowIso : undefined
                    }
                  : mic
              )
            };
          })
        };
      })
    );
    setDataDirty();

    if (config.enabled) {
      void sendActivityNotificationEmail({
        activityId: targetMicro.id,
        activityTitle: targetMicro.name,
        sourceType: 'microactivity',
        projectName: targetProject.name,
        macroName: targetMacro.name,
        dueDate: targetMicro.dueDate,
        status: targetMicro.status,
        leadDays: config.leadDays,
        recipientEmail: config.recipientEmail,
        recipientName: activeProfileOwnerName,
        mode: 'enabled'
      });
    }
  }, [projects, activeProfileOwnerName]);

  // Lembretes automáticos diários para atividades/microatividades marcadas com o sininho pelo dono do perfil
  useEffect(() => {
    if (!selectedProfile) return;
    const ownerEmailsLower = new Set(
      [...activeProfileEmailOptions.profileEmails, ...activeProfileEmailOptions.allRegisteredEmails]
        .filter(Boolean)
        .map(e => e.toLowerCase())
    );
    if (ownerEmailsLower.size === 0) return;

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    tasks.forEach(t => {
      if (t.deleted || !t.emailNotificationEnabled || t.status === 'Concluída' || t.status === 'Não Aplicável') return;
      const recipient = t.emailNotificationRecipient || activeProfileOwnerEmail;
      if (!recipient || !ownerEmailsLower.has(recipient.toLowerCase())) return;
      if (!t.completionDate) return;
      const leadDays = typeof t.emailNotificationLeadDays === 'number' ? t.emailNotificationLeadDays : 1;
      const triggerLimit = new Date(today.getTime() + Math.max(0, leadDays) * 24 * 60 * 60 * 1000);
      const due = new Date(t.completionDate + 'T00:00:00');
      if (!Number.isNaN(due.getTime()) && due <= triggerLimit) {
        void sendActivityNotificationEmail({
          activityId: t.id,
          activityTitle: t.activity,
          sourceType: 'task',
          projectName: t.project,
          dueDate: t.completionDate,
          status: t.status,
          leadDays,
          recipientEmail: recipient,
          recipientName: t.emailNotificationProfileName || activeProfileOwnerName,
          mode: 'reminder'
        });
      }
    });

    activeProjects.forEach(p => {
      (p.macroActivities || []).forEach(macro => {
        (macro.microActivities || []).forEach(mic => {
          if (!mic.emailNotificationEnabled || mic.status === 'Concluído e aprovado') return;
          const recipient = mic.emailNotificationRecipient || activeProfileOwnerEmail;
          if (!recipient || !ownerEmailsLower.has(recipient.toLowerCase())) return;
          if (!mic.dueDate) return;
          const leadDays = typeof mic.emailNotificationLeadDays === 'number' ? mic.emailNotificationLeadDays : 1;
          const triggerLimit = new Date(today.getTime() + Math.max(0, leadDays) * 24 * 60 * 60 * 1000);
          const due = new Date(mic.dueDate + 'T00:00:00');
          if (!Number.isNaN(due.getTime()) && due <= triggerLimit) {
            void sendActivityNotificationEmail({
              activityId: mic.id,
              activityTitle: mic.name,
              sourceType: 'microactivity',
              projectName: p.name,
              macroName: macro.name,
              dueDate: mic.dueDate,
              status: mic.status,
              leadDays,
              recipientEmail: recipient,
              recipientName: mic.emailNotificationProfileName || activeProfileOwnerName,
              mode: 'reminder'
            });
          }
        });
      });
    });
  }, [selectedProfile, activeProfileEmailOptions, activeProfileOwnerEmail, activeProfileOwnerName, tasks, activeProjects]);


  if (isLoading) {
    return <div className="flex h-screen w-screen items-center justify-center bg-brand-light"><Loader2 size={48} className="animate-spin text-brand-primary" /></div>;
  }
  
  const handleSelectModule = (mod: 'activities_projects' | 'regulatory_standards' | 'vaccines_components') => {
    setCurrentModule(mod);
    setHasChosenModule(true);

    setSelectedTask(null);
    setIsModalOpen(false);
    setIsDetailsOpen(false);

    if (mod === 'activities_projects') {
      setView('dashboard');
      setSelectedProjectIdForView(null);
      setTaskViewTab('sector');
      setDashboardView('activities');
      setProjectSubView('management');
    } else if (mod === 'vaccines_components') {
      setVaccineTab('dashboard');
      if (!selectedProfile) {
        setSelectedProfile(DEFAULT_TEAM_MEMBERS[0]);
        setIsPasswordAuthenticated(true);
      }
    } else if (mod === 'regulatory_standards') {
      setView('regulatory');
      if (!selectedProfile) {
        setSelectedProfile(DEFAULT_TEAM_MEMBERS[0]);
        setIsPasswordAuthenticated(true);
      }
    }
  };

  const handleSwitchModule = () => {
    setHasChosenModule(false);
    setSelectedTask(null);
    setIsModalOpen(false);
    setIsDetailsOpen(false);
  };

  const renderEarlyScreen = () => {
    if (!isMsalAuthenticated) {
      return (
        <div className="min-h-screen bg-white flex flex-col items-center justify-center p-4 font-sans relative">
          <main className="w-full max-w-md mx-auto text-center animate-in-slow">
            <div className="mb-8 inline-block"><div className="bg-slate-100 p-5 rounded-3xl shadow-sm"><FileText size={36} className="text-brand-primary" strokeWidth={2.5}/></div></div>
            <h1 className="text-5xl font-black tracking-tighter"><span className="text-slate-900">GESTÃO</span><span className="text-brand-primary"> REGULATÓRIA</span></h1>
            <p className="mt-4 text-xs font-bold text-slate-400 uppercase tracking-[0.2em] flex items-center justify-center gap-2"><ShieldCheck size={14} className="text-emerald-500"/>Portal de Atividades • CTVacinas</p>
            <div className="mt-12 bg-slate-50/70 p-8 sm:p-10 rounded-[2.5rem] border border-slate-200/80 shadow-sm text-center">
              <h2 className="font-black text-slate-800 uppercase tracking-wider">Bem-vindo ao sistema</h2>
              <p className="mt-2 text-slate-500 text-sm">Para continuar, autentique-se usando sua conta Microsoft corporativa.</p>
              <button onClick={handleLogin} className="mt-8 w-full flex items-center justify-center gap-3 bg-slate-800 text-white py-4 rounded-2xl font-bold uppercase text-sm tracking-widest hover:bg-black transition cursor-pointer">Entrar com Microsoft <ArrowRight size={16}/></button>
              {authError && <p className="mt-4 text-sm text-red-500">{authError}</p>}

              <div className="mt-8 pt-4 border-t border-slate-200/80 text-center">
                <p className="text-xs text-slate-400 leading-relaxed flex items-center justify-center gap-1.5">
                  <ShieldCheck size={14} className="text-emerald-500 shrink-0" />
                  Acesso direto automático para contas Microsoft com permissão no SharePoint regulatório e cadastro ativo.
                </p>
              </div>
            </div>
          </main>
        </div>
      );
    }
    
    if (isAuthorized === false) {
      const userEmails = getAccountEmails(account);
      const displayedEmail = userEmails[0] || account?.username || 'sua conta';
      return (
        <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4 font-sans text-center">
          <div className="w-full max-w-md mx-auto bg-white p-8 sm:p-10 rounded-[2.5rem] border border-slate-200/80 shadow-sm">
              <div className="mb-6 inline-block"><div className="bg-amber-50 p-5 rounded-3xl border border-amber-100 shadow-sm"><ShieldAlert size={36} className="text-amber-500" strokeWidth={2.5}/></div></div>
              <h1 className="text-2xl font-black text-slate-800 uppercase tracking-tight">Acesso Pendente de Liberação</h1>
              
              {unauthorizedReason === 'not_in_system' ? (
                <p className="mt-3 text-slate-500 text-sm leading-relaxed">
                  Sua conta Microsoft (<strong className="text-slate-800">{displayedEmail}</strong>) foi autenticada, mas ainda não possui cadastro ativo em <strong>Controle de Acesso &gt; Gestão de Usuários</strong>. Solicite a liberação ao administrador da plataforma.
                </p>
              ) : unauthorizedReason === 'no_sharepoint_access' ? (
                <p className="mt-3 text-slate-500 text-sm leading-relaxed">
                  Sua conta Microsoft (<strong className="text-slate-800">{displayedEmail}</strong>) está cadastrada no sistema, mas não possui permissão de acesso ao site do SharePoint da plataforma de <strong>Assuntos Regulatórios</strong>.
                </p>
              ) : (
                <p className="mt-3 text-slate-500 text-sm leading-relaxed">
                  O e-mail conectado (<strong className="text-slate-800">{displayedEmail}</strong>) precisa estar cadastrado e ativo em <strong>Controle de Acesso &gt; Gestão de Usuários</strong> e possuir permissão no site do SharePoint da plataforma.
                </p>
              )}

              <div className="mt-8 flex flex-col gap-3">
                <button 
                  onClick={async () => {
                    setIsLoading(true);
                    if (account) {
                      await verifyAndAuthorize(account, appUsers, teamMembers);
                    } else {
                      await handleLogin();
                    }
                  }} 
                  className="w-full bg-brand-primary text-white py-3.5 rounded-2xl font-bold uppercase text-xs tracking-widest hover:bg-brand-accent transition shadow-lg shadow-teal-500/20"
                >
                  Reverificar Acesso
                </button>
                <button 
                  onClick={handleLogout} 
                  className="w-full bg-slate-100 text-slate-600 py-3.5 rounded-2xl font-bold uppercase text-xs tracking-widest hover:bg-slate-200 transition"
                >
                  Entrar com Outra Conta / Sair
                </button>
              </div>
          </div>
        </div>
      );
    }

    if (!hasChosenModule) {
      return (
        <ModuleSelectionView
          onSelectModule={handleSelectModule}
          onLogout={handleLogout}
          accountName={account?.name}
          accountEmail={account?.username}
        />
      );
    }

    if (!selectedProfile || !isPasswordAuthenticated) {
      if (!selectedProfile) {
        return (
          <UserSelectionView 
            teamMembers={teamMembers} 
            onSelectUser={handleProfileSelect} 
            onSelectTeamView={handleTeamViewSelect} 
            onLogout={handleLogout} 
            currentUserRole={currentUserRole}
            onBackToModules={() => setHasChosenModule(false)}
          />
        );
      }
      if (selectedProfile && !isPasswordAuthenticated) {
        if (isAuthorized) {
          setIsPasswordAuthenticated(true);
        } else {
          return (<PasswordModal isOpen={true} onClose={handleSwitchProfile} onConfirm={handlePasswordConfirm} userName={selectedProfile.name} error={passwordError}/>);
        }
      }
    }

    return null;
  };

  const earlyScreen = renderEarlyScreen();
  if (earlyScreen) {
    return (
      <>
        {earlyScreen}

        <SupabaseMigrationModal 
          isOpen={isSupabaseMigrationOpen}
          onClose={() => setIsSupabaseMigrationOpen(false)}
          fullData={{
            tasks,
            projects,
            teamMembers,
            activityPlans,
            notifications,
            logs,
            appUsers,
            regulatoryStandards,
            regulatorySubjects,
            vaccineCandidates,
            vaccineComponents,
            formulationBatches,
            vaccineImpurities,
            regulatoryEvidence,
            macroActivityConfigs,
            regulatoryInfoItems,
            repeatableRecords,
            regulatoryNarratives,
            regulatoryDocs,
            meetings,
            dossierContributions,
            managerEmail
          }}
          currentUser={selectedProfile?.name || account?.name || 'Sistema'}
          isAdmin={hasFullAccess}
          lastSync={lastSync}
          onDataMigrated={() => {
            setIsDataDirty(false);
            const now = new Date();
            const dateStr = now.toLocaleDateString('pt-BR');
            const timeStr = now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
            setLastSync({ 
              status: 'synced', 
              isCloud: true, 
              timestamp: now.toISOString(), 
              user: selectedProfile?.name || account?.name || 'Sistema', 
              message: `Dados sincronizados com o Supabase em ${dateStr} às ${timeStr}` 
            });
          }}
        />
      </>
    );
  }

  return (
    <>
      <div className={`flex ${isMobile ? 'min-h-screen' : 'h-screen'} bg-slate-100 font-sans ${isMobile ? '' : 'overflow-hidden'} ${isMobile ? 'flex-col' : ''}`}>
      {currentModule !== 'regulatory_standards' && (
        <Sidebar 
          currentModule={currentModule}
          onSwitchModule={handleSwitchModule}
          currentView={view} 
          onViewChange={(v) => { setView(v); setIsSidebarOpen(false); }} 
          vaccineTab={vaccineTab}
          onVaccineTabChange={(tab) => { setVaccineTab(tab); setIsSidebarOpen(false); }}
          onGoHome={() => { 
            if (currentModule === 'vaccines_components') {
              setVaccineTab('dashboard');
            } else {
              setView('dashboard'); 
            }
            setIsSidebarOpen(false); 
          }} 
          onLogout={handleLogout} 
          onSwitchProfile={handleSwitchProfile} 
          selectedProfile={selectedProfile} 
          hasFullAccess={hasFullAccess} 
          lastSync={lastSync} 
          onSaveBackup={handleSaveLocalBackup} 
          onLoadBackup={() => fileInputRef.current?.click()}
          isOpen={isSidebarOpen}
          onClose={() => setIsSidebarOpen(false)}
          isMobile={isMobile || isTablet}
          activeProjects={activeProjects}
          selectedProjectId={selectedProjectIdForView}
          onSelectProjectId={setSelectedProjectIdForView}
          visualizationMode={projectVisualizationMode}
          onSelectVisualizationMode={setProjectVisualizationMode}
          projectSubView={projectSubView}
          onSelectProjectSubView={setProjectSubView}
          onOpenExcelReports={() => setIsExcelReportsModalOpen(true)}
          onOpenPushSettings={() => setIsPushModalOpen(true)}
          isMsalAuthenticated={isMsalAuthenticated}
          onConnectMsal={handleLogin}
          onForceCloudSync={handleForceCloudSync}
          isSyncingSharePoint={isSyncingSharePoint}
          onOpenSupabaseMigration={() => setIsSupabaseMigrationOpen(true)}
        />
      )}
      <input type="file" ref={fileInputRef} onChange={handleLoadLocalBackup} accept=".json" className="hidden" />

      <main className={`flex-1 overflow-y-auto transition-all duration-300 ${
        currentModule === 'regulatory_standards' 
          ? (isDesktop ? 'p-6 sm:p-8' : 'p-4 pt-6') 
          : (isDesktop ? 'ml-64 p-6 sm:p-8' : 'ml-0 p-4 pt-20')
      }`}>



        {syncToastMessage && (
          <div className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white px-5 py-3.5 rounded-2xl shadow-xl border border-slate-700 flex items-center gap-3 animate-in fade-in slide-in-from-bottom-3 duration-300">
            <Cloud size={18} className="text-teal-400 shrink-0" />
            <span className="text-xs font-bold">{syncToastMessage}</span>
            <button onClick={() => setSyncToastMessage(null)} className="ml-2 text-slate-400 hover:text-white">
              <X size={15} />
            </button>
          </div>
        )}

        {comiteImpersonatingFrom && (
          <div className="mb-4 bg-teal-50 border border-teal-200 p-3.5 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm animate-in fade-in duration-300">
            <div className="flex items-center gap-3">
              <div className="bg-teal-100 p-2 rounded-xl text-teal-700 animate-pulse">
                <Users size={18} />
              </div>
              <div>
                <p className="text-xs font-black text-teal-800 uppercase tracking-tight">Visitação de Perfil Ativa</p>
                <p className="text-[10px] font-bold text-teal-600 uppercase tracking-widest mt-0.5">Você está visualizando o portal com o perfil de: <span className="font-extrabold text-teal-800">{selectedProfile?.name}</span></p>
              </div>
            </div>
            <button 
              onClick={handleStopImpersonation}
              className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-[10px] font-black uppercase tracking-wider transition flex items-center gap-1.5 self-start sm:self-auto"
            >
              <ArrowLeft size={14} /> Voltar ao Comitê Gestor
            </button>
          </div>
        )}

        {currentModule === 'vaccines_components' ? (
          <>
            {!isDesktop && (
              <div className="mb-4 flex items-center justify-between bg-white p-3 rounded-2xl border border-slate-200 shadow-xs">
                <button 
                  onClick={() => setIsSidebarOpen(true)}
                  className="p-2.5 bg-slate-900 text-white rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-2"
                >
                  <Menu size={18} /> Menu Lateral
                </button>
                <span className="text-xs font-black uppercase text-teal-700 bg-teal-50 px-3 py-1 rounded-full border border-teal-100">
                  {vaccineTab.replace('_', ' ')}
                </span>
              </div>
            )}
            <VaccinesComponentsManager
              candidates={vaccineCandidates}
              onUpdateCandidates={(c) => { setVaccineCandidates(c); setDataDirty(); }}
              components={vaccineComponents}
              onUpdateComponents={(comp) => { setVaccineComponents(comp); setDataDirty(); }}
              impurities={vaccineImpurities}
              onUpdateImpurities={(imp) => { setVaccineImpurities(imp); setDataDirty(); }}
              formulationBatches={formulationBatches}
              onUpdateBatches={(b) => { setFormulationBatches(b); setDataDirty(); }}
              projects={activeProjects}
              currentUser={selectedProfile}
              activeTab={vaccineTab}
              onTabChange={setVaccineTab}
              onSwitchModule={handleSwitchModule}
            />
          </>
        ) : currentModule === 'regulatory_standards' ? (
          <RegulatoryStandardsManager 
            standards={regulatoryStandards} 
            onAddStandard={handleAddStandard} 
            onUpdateStandard={handleUpdateStandard} 
            onDeleteStandard={handleDeleteStandard} 
            activityPlans={activityPlans}
            projects={activeProjects}
            subjects={regulatorySubjects}
            onUpdateSubjects={(newSubjects) => { setRegulatorySubjects(newSubjects); setDataDirty(); }}
            onSwitchModule={handleSwitchModule}
            currentUserName={activeProfileOwnerName}
          />
        ) : (
          <>
            <header className={`flex justify-between items-center mb-4 ${isDesktop ? '' : 'fixed top-0 left-0 right-0 bg-slate-100/80 backdrop-blur-md z-40 p-4 border-b border-slate-200'}`}>
            <div className="flex items-center gap-4">
              {!isDesktop && (
                <button 
                  onClick={() => setIsSidebarOpen(true)}
                  className="p-3 bg-white rounded-2xl shadow-sm text-brand-primary hover:bg-slate-50 transition active:scale-95"
                >
                  <Menu size={24} />
                </button>
              )}
              <div>
                <h1 className={`${isMobile ? 'text-lg' : 'text-2xl sm:text-3xl'} font-black text-slate-800 uppercase tracking-tighter leading-none`}>
                  {view === 'dashboard' && 'Visão Geral'}
                  {view === 'tasks' && 'Atividades'}
                  {view === 'projects' && 'Projetos'}
                  {view === 'quality' && 'Controle de Acesso'}
                  {view === 'traceability' && 'Auditoria'}
                  {view === 'regulatory' && 'Normas Regulatórias'}
                  {view === 'dossier_contributions' && 'Contribuições do Dossiê'}
                  {view === 'dossier_assembler' && 'Dossiê (DDCM)'}
                  {view === 'regulatory_docs' && 'Doc. Regulatórios'}
                </h1>
                <p className="text-[9px] sm:text-xs font-bold text-slate-400 mt-0.5">{selectedProfile?.name}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 sm:gap-3">
                {activeUsers.length > 0 && (
                  <div className="flex items-center -space-x-2 mr-1">
                    {activeUsers.slice(0, 3).map((user, idx) => (
                      <div 
                        key={user} 
                        className="w-7 h-7 sm:w-8 sm:h-8 rounded-full border-2 border-white bg-brand-primary flex items-center justify-center text-[8px] sm:text-[10px] font-black text-white uppercase shadow-sm"
                        title={user}
                        style={{ zIndex: activeUsers.length - idx }}
                      >
                        {getInitials(user)}
                      </div>
                    ))}
                    {activeUsers.length > 3 && (
                      <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full border-2 border-white bg-slate-200 flex items-center justify-center text-[8px] sm:text-[10px] font-black text-slate-500 uppercase z-0">
                        +{activeUsers.length - 3}
                      </div>
                    )}
                  </div>
                )}
                <PWAInstallPrompt variant="button" />
                <button
                  type="button"
                  onClick={() => setIsPushModalOpen(true)}
                  className="relative p-1.5 sm:p-2 bg-white rounded-xl shadow-sm border border-slate-100 hover:border-teal-300 hover:text-teal-600 transition cursor-pointer"
                  title="Notificações Push / PWA (Alertas de Atividades Críticas às 09h00)"
                >
                    <Bell size={isMobile ? 16 : 20} className={criticalTasksCount > 0 ? "text-teal-600" : "text-slate-400 hover:text-teal-600"}/>
                    {criticalTasksCount > 0 ? (
                      <span className="absolute -top-1 -right-1 w-4 h-4 bg-teal-600 text-white text-[8px] font-bold rounded-full flex items-center justify-center shadow-sm">
                        {criticalTasksCount}
                      </span>
                    ) : (
                      pendingReviewCount > 0 && <span className="absolute -top-1 -right-1 w-4 h-4 bg-red-500 text-white text-[8px] font-bold rounded-full flex items-center justify-center animate-pulse">{pendingReviewCount}</span>
                    )}
                </button>
                {view === 'tasks' && (
                  <>
                    <button onClick={() => setIsReportModalOpen(true)} className="p-2 sm:p-3 bg-white border border-slate-200 rounded-full text-slate-500 hover:bg-slate-100 transition"><FileText size={isMobile ? 18 : 20}/></button>
                    {canCreate && (<button onClick={() => setIsModalOpen(true)} className="flex items-center gap-2 px-3 sm:px-5 py-2 sm:py-3 bg-brand-primary text-white rounded-xl font-bold text-[10px] sm:text-xs uppercase tracking-wider shadow-lg hover:bg-brand-accent transition"><PlusCircle size={isMobile ? 14 : 16}/> {isMobile ? 'Novo' : 'Nova Atividade'}</button>)}
                  </>
                )}
            </div>
        </header>

        {view === 'dashboard' && (
          selectedProfile?.isComiteGestor ? (
            <ComiteGestorView 
              key="comite-dashboard"
              defaultTab="dashboard"
              tasks={tasks}
              projects={activeProjects}
              teamMembers={teamMembers}
              activityPlans={activityPlans}
              regulatoryStandards={regulatoryStandards}
              onImpersonate={handleImpersonate}
              onOpenRegulatoryModal={openRegulatoryModal}
              onViewTask={(task) => { setSelectedTask(task); setIsDetailsOpen(true); }}
            />
          ) : (
            <VisaoGeral 
              tasks={tasks}
              projects={activeProjects}
              meetings={meetings}
              currentUser={selectedProfile?.name || 'Todos'}
              selectedProfile={selectedProfile}
              onEditTask={(task) => { setSelectedTask(task); setIsModalOpen(true); }}
              onViewTask={(task) => { setSelectedTask(task); setIsDetailsOpen(true); }}
              onSaveTask={handleSaveTask}
              onNavigateToProject={handleNavigateToProject}
              onNavigateToView={(targetView) => setView(targetView)}
              onOpenMeeting={(meetingId, tab) => {
                setPendingMeetingNav({ id: meetingId, tab });
                setView('meetings');
              }}
              onNewTask={canCreate ? () => { setSelectedTask(null); setIsModalOpen(true); } : undefined}
              onOpenTasksWithFilter={(preset) => {
                setPendingTaskBoardQuickFilter(preset);
                setTaskViewTab('sector');
                setView('tasks');
              }}
            />
          )
        )}
        {view === 'tasks' && (
          <div className="space-y-6">
            <div className={`bg-white p-2 rounded-2xl border border-slate-200 shadow-sm flex gap-2 w-full sm:w-fit overflow-x-auto`}>
              <button onClick={() => setTaskViewTab('sector')} className={`whitespace-nowrap px-4 sm:px-6 py-2 sm:py-2.5 rounded-xl text-[9px] sm:text-[10px] font-black uppercase tracking-widest transition flex items-center gap-2 ${taskViewTab === 'sector' ? 'bg-brand-primary text-white shadow-lg' : 'text-slate-400 hover:bg-slate-50'}`}><ListTodo size={14} /> Minhas Atividades</button>
              <button onClick={() => setTaskViewTab('projects')} className={`whitespace-nowrap px-4 sm:px-6 py-2 sm:py-2.5 rounded-xl text-[9px] sm:text-[10px] font-black uppercase tracking-widest transition flex items-center gap-2 ${taskViewTab === 'projects' ? 'bg-brand-primary text-white shadow-lg' : 'text-slate-400 hover:bg-slate-50'}`}><FolderKanban size={14} /> Projeto</button>
            </div>
            
            {taskViewTab === 'sector' ? (
              <TaskBoard 
                tasks={tasksForBoard} 
                projects={activeProjects}
                teamMembers={teamMembers}
                appUsers={appUsers}
                currentUser={selectedProfile?.name || 'Todos'} 
                selectedProfile={selectedProfile}
                onEdit={(task) => { setSelectedTask(task); setIsModalOpen(true); }} 
                onView={(task) => { setSelectedTask(task); setIsDetailsOpen(true); }} 
                onDelete={(task) => {handleOpenDeleteItemModal({ type: 'task', name: task.activity, ids: { taskId: task.id } });}} 
                onNewTask={canCreate ? () => { setSelectedTask(null); setIsModalOpen(true); } : undefined}
                onAssignReview={() => {}} 
                notifications={notifications.filter(n => !n.read)} 
                onNotificationClick={handleNotificationClick} 
                onClearSingleNotification={handleClearSingleNotification} 
                onClearAllNotifications={handleClearAllReviewNotifications} 
                statusFilter={statusFilter} 
                leadFilter={leadFilter} 
                onStatusFilterChange={setStatusFilter} 
                onLeadFilterChange={setLeadFilter} 
                uniqueLeads={uniqueLeads} 
                projectFilter={projectFilter} 
                onProjectFilterChange={setProjectFilter} 
                uniqueProjects={uniqueProjects} 
                dateFilterType={dateFilterType} 
                onDateFilterTypeChange={setDateFilterType} 
                startDateFilter={startDateFilter} 
                onStartDateFilterChange={setStartDateFilter} 
                endDateFilter={endDateFilter} 
                onEndDateFilterChange={setEndDateFilter} 
                onCompleteCollaboration={handleCompleteCollaboration}
                searchTerm={searchTerm}
                onSearchTermChange={setSearchTerm}
                onSaveTask={handleSaveTask}
                onBatchImportTasks={(newTasks) => {
                  setTasks(prev => [...newTasks, ...prev]);
                  setDataDirty();
                }}
                onAddMeeting={(newMeeting) => {
                  setMeetings(prev => [newMeeting, ...prev]);
                  setDataDirty();
                }}
                onNavigateTab={(tab) => {
                  setView(tab);
                }}
                onDownloadExcel={() => handleDownloadContextualExcel('profile')}
                onSyncSharePoint={() => handleSyncContextualExcel('profile')}
                isSyncingSharePoint={isSyncingSharePoint}
                hasFullAccess={hasFullAccess}
                isLeader={hasFullAccess || Boolean(selectedProfile?.isComiteGestor) || currentUserRole === 'admin'}
                regulatoryStandards={regulatoryStandards}
                onConvertToActivity={handleConvertToActivity}
                groups={taskGroups}
                onUpdateGroups={handleUpdateGroups}
                initialQuickFilter={pendingTaskBoardQuickFilter}
                onConsumeInitialQuickFilter={() => setPendingTaskBoardQuickFilter(null)}
                activeUserEmail={activeProfileOwnerEmail}
              />
            ) : (
              <ProjectTaskBoard 
                microTasks={microTasksForBoard} 
                memberTasks={projectLinkedMemberTasks}
                responsibleProjects={responsibleProjectsForUser}
                onViewTask={(task) => { setSelectedTask(task); setIsDetailsOpen(true); }}
                onNavigateToProject={handleNavigateToProject}
                onSaveMicroNotification={handleSaveMicroNotification}
                profileOwnerEmail={activeProfileOwnerEmail}
                profileEmails={activeProfileEmailOptions.profileEmails}
                allRegisteredEmails={activeProfileEmailOptions.allRegisteredEmails}
                projectFilter={projTask_projectFilter}
                onProjectFilterChange={setProjTask_projectFilter}
                uniqueProjects={uniqueProjectsForMicroTasks}
                statusFilter={projTask_statusFilter}
                onStatusFilterChange={setProjTask_statusFilter}
                assigneeFilter={projTask_assigneeFilter}
                onAssigneeFilterChange={setProjTask_assigneeFilter}
                uniqueAssignees={uniqueAssigneesForMicroTasks}
                dateFilterType={projTask_dateFilterType}
                onDateFilterTypeChange={setProjTask_dateFilterType}
                startDateFilter={projTask_startDateFilter}
                onStartDateFilterChange={setProjTask_startDateFilter}
                endDateFilter={projTask_endDateFilter}
                onEndDateFilterChange={setProjTask_endDateFilter}
                regulatoryStandards={regulatoryStandards}
                onOpenRegulatoryModal={openRegulatoryModal}
              />
            )}
          </div>
        )}
        {view === 'projects' && (
          selectedProfile?.isComiteGestor ? (
            <ComiteGestorView 
              key="comite-projects"
              defaultTab="projects"
              tasks={tasks}
              projects={activeProjects}
              teamMembers={teamMembers}
              activityPlans={activityPlans}
              regulatoryStandards={regulatoryStandards}
              onImpersonate={handleImpersonate}
              onOpenRegulatoryModal={openRegulatoryModal}
              onViewTask={(task) => { setSelectedTask(task); setIsDetailsOpen(true); }}
            />
          ) : (
            <ProjectsManager 
              projects={activeProjects} 
              onUpdateProjects={(p) => { 
                if (p.length > activeProjects.length) {
                  const newProj = p.find(proj => !activeProjects.some(old => old.id === proj.id));
                  if (newProj) {
                    sendNewProjectEmail(newProj.id, newProj.name, selectedProfile?.name || newProj.responsible || 'Administrador', managerEmail);
                  }
                }
                const activeIds = new Set(activeProjects.map(ap => ap.id));
                const preservedHidden = projects.filter(old => !activeIds.has(old.id) && !p.some(updated => updated.id === old.id));
                const mergedProjects = [...p, ...preservedHidden];
                setProjects(mergedProjects); 
                setDataDirty(); 
              }} 
              activityPlans={activityPlans} 
              onUpdateActivityPlans={(ap) => { setActivityPlans(ap); setDataDirty(); }} 
              onOpenDeletionModal={(item) => handleOpenDeleteItemModal(item as any)} 
              teamMembers={teamMembers} 
              appUsers={appUsers}
              managerEmail={managerEmail}
              currentUserRole={currentUserRole} 
              initialProjectId={initialProjectId} 
              targetMicroId={targetMicroId}
              onClearTargetMicroId={() => setTargetMicroId(null)}
              regulatoryStandards={regulatoryStandards}
              onOpenRegulatoryModal={openRegulatoryModal}
              currentUser={selectedProfile}
              activeUserEmail={activeProfileOwnerEmail}
              meetings={meetings}
              tasks={tasks}
              regulatoryEvidence={regulatoryEvidence}
              macroActivityConfigs={macroActivityConfigs}
              regulatoryInfoItems={regulatoryInfoItems}
              repeatableRecords={repeatableRecords}
              regulatoryNarratives={regulatoryNarratives}
              regulatoryDocs={regulatoryDocs}
              onUpdateEvidence={(ev) => { setRegulatoryEvidence(ev); setDataDirty(); }}
              onUpdateMacroConfigs={(mc) => { setMacroActivityConfigs(mc); setDataDirty(); }}
              onUpdateInfoItems={(info) => { setRegulatoryInfoItems(info); setDataDirty(); }}
              onUpdateRepeatableRecords={(rep) => { setRepeatableRecords(rep); setDataDirty(); }}
              onUpdateNarratives={(nar) => { setRegulatoryNarratives(nar); setDataDirty(); }}
              onUpdateDocs={(docs) => { setRegulatoryDocs(docs); setDataDirty(); }}
            />
          )
        )}
        {view === 'quality' && (
          <AccessControl 
            teamMembers={teamMembers} 
            onUpdateTeamMembers={(tm) => { setTeamMembers(tm); setDataDirty(); }} 
            appUsers={appUsers} 
            onUpdateAppUsers={(u) => { setAppUsers(u); setDataDirty(); }} 
            managerEmail={managerEmail}
            onUpdateManagerEmail={(email) => { setManagerEmail(email); setDataDirty(); }}
          />
        )}
        {view === 'traceability' && <ActivityLogView logs={logs} onRestoreItem={handleRestoreItem} onClearLog={handleClearLog} onClearAllLogs={handleClearAllLogs} />}
        {view === 'regulatory' && (
          <RegulatoryStandardsManager 
            standards={regulatoryStandards} 
            onAddStandard={handleAddStandard} 
            onUpdateStandard={handleUpdateStandard} 
            onDeleteStandard={handleDeleteStandard} 
            activityPlans={activityPlans}
            projects={activeProjects}
            subjects={regulatorySubjects}
            onUpdateSubjects={(newSubjects) => { setRegulatorySubjects(newSubjects); setDataDirty(); }}
            currentUserName={activeProfileOwnerName}
          />
        )}
        {(view === 'regulatory_docs' || view === 'dossier_assembler' || view === 'dossier_contributions') && (
          <RegulatoryDocManagement
            projects={activeProjects}
            tasks={tasks}
            regulatoryEvidence={regulatoryEvidence}
            macroActivityConfigs={macroActivityConfigs}
            regulatoryInfoItems={regulatoryInfoItems}
            repeatableRecords={repeatableRecords}
            regulatoryNarratives={regulatoryNarratives}
            regulatoryDocs={regulatoryDocs}
            onUpdateEvidence={(ev) => { setRegulatoryEvidence(ev); setDataDirty(); }}
            onUpdateMacroConfigs={(mc) => { setMacroActivityConfigs(mc); setDataDirty(); }}
            onUpdateInfoItems={(info) => { setRegulatoryInfoItems(info); setDataDirty(); }}
            onUpdateRepeatableRecords={(rep) => { setRepeatableRecords(rep); setDataDirty(); }}
            onUpdateNarratives={(nar) => { setRegulatoryNarratives(nar); setDataDirty(); }}
            onUpdateDocs={(docs) => { setRegulatoryDocs(docs); setDataDirty(); }}
            onUpdateProjects={(p) => {
              setProjects(prev => {
                const activeIds = new Set(activeProjects.map(ap => ap.id));
                const preservedHidden = prev.filter(old => !activeIds.has(old.id) && !p.some(updated => updated.id === old.id));
                return [...p, ...preservedHidden];
              });
              setDataDirty();
            }}
            currentUser={selectedProfile?.name || 'Usuário'}
            hasAdminAccess={hasFullAccess}
          />
        )}
        {view === 'meetings' && (
          <MeetingsManager
            meetings={meetings}
            projects={activeProjects}
            teamMembers={teamMembers}
            regulatoryStandards={regulatoryStandards}
            regulatorySubjects={regulatorySubjects}
            initialMeetingId={pendingMeetingNav?.id || null}
            initialTab={pendingMeetingNav?.tab || null}
            onConsumeInitialSelection={() => setPendingMeetingNav(null)}
            onUpdateMeetings={(mList) => { 
              setMeetings(mList); 
              setDataDirty(); 

              // Encaminhar pautas com impacto regulatório para a Central de Validação do Projeto (Item 1)
              setProjects(prevProjects => {
                let anyProjectChanged = false;
                const nextProjects = prevProjects.map(proj => {
                  const linkedMeetings = mList.filter(m => 
                    m.projectId === proj.id || 
                    m.projectName === proj.name || 
                    (m.projectName && proj.name && m.projectName.toLowerCase().trim() === proj.name.toLowerCase().trim())
                  );

                  if (linkedMeetings.length === 0) return proj;

                  let projContribs = [...(proj.contributions || [])];
                  let projChanged = false;

                  linkedMeetings.forEach(mtg => {
                    (mtg.agendaItems || []).forEach(ag => {
                      if (ag.hasRegulatoryImpact) {
                        const contribId = `contrib_agenda_${ag.id}`;
                        const existingIdx = projContribs.findIndex(c => c.id === contribId || c.originDetails === ag.id);

                        const contentText = [
                          ag.decisions ? `Decisão: ${ag.decisions}` : '',
                          ag.description ? `Pauta: ${ag.description}` : '',
                          ag.discussions ? `Discussão: ${ag.discussions}` : '',
                          ag.regulatoryImpactDetails ? `Detalhes Regulatórios: ${ag.regulatoryImpactDetails}` : ''
                        ].filter(Boolean).join('\n\n') || `Pauta de reunião com impacto regulatório: ${ag.title}`;

                        const evidenceLink = (ag.attachedFiles && ag.attachedFiles[0]?.dataUrl) || mtg.presentationLink || mtg.presentationUrl || undefined;

                        const contribItem: ProjectContributionItem = {
                          id: contribId,
                          projectId: proj.id,
                          title: `Pauta: ${ag.title} (${mtg.title})`,
                          origin: 'Reunião',
                          originDetails: ag.id,
                          source: 'reunião',
                          content: contentText,
                          evidenceLink: evidenceLink,
                          date: mtg.date,
                          createdAt: existingIdx >= 0 ? projContribs[existingIdx].createdAt : new Date().toISOString(),
                          author: mtg.moderator || selectedProfile?.name || 'Coordenação',
                          status: existingIdx >= 0 ? projContribs[existingIdx].status : 'pendente',
                          linkedPhase: ag.phase || proj.phases?.[0] || 'Descoberta / Prova de Conceito',
                          linkedMacroId: ag.macroActivityId,
                          justification: existingIdx >= 0 ? projContribs[existingIdx].justification : ag.regulatoryImpactDetails
                        };

                        if (existingIdx >= 0) {
                          projContribs[existingIdx] = {
                            ...projContribs[existingIdx],
                            ...contribItem,
                            status: projContribs[existingIdx].status
                          };
                        } else {
                          projContribs.unshift(contribItem);
                        }
                        projChanged = true;
                      }
                    });
                  });

                  if (projChanged) {
                    anyProjectChanged = true;
                    return { ...proj, contributions: projContribs };
                  }
                  return proj;
                });

                return anyProjectChanged ? nextProjects : prevProjects;
              });
            }}
            onUpdateProjects={(p) => {
              setProjects(prev => {
                const activeIds = new Set(activeProjects.map(ap => ap.id));
                const preservedHidden = prev.filter(old => !activeIds.has(old.id) && !p.some(updated => updated.id === old.id));
                return [...p, ...preservedHidden];
              });
              setDataDirty();
            }}
            onAddDossierContribution={(contrib) => {
              setDossierContributions(prev => [contrib, ...prev]);
              setDataDirty();
            }}
            onConvertToActivity={handleConvertToActivity}
            onSaveTask={handleSaveTask}
            currentUser={selectedProfile}
            currentUserRole={currentUserRole}
          />
        )}
          </>
        )}
      </main>
      
      {isModalOpen && (<TaskModal isOpen={isModalOpen} onClose={() => { setIsModalOpen(false); setSelectedTask(null); }} onSave={handleSaveTask} projects={['Geral', ...activeProjects.map(p => p.name)]} initialData={selectedTask} teamMembers={teamMembers} hasFullAccess={hasFullAccess} currentProfileName={selectedProfile?.name}/>)}
      {isDetailsOpen && selectedTask && (<TaskDetailsModal task={selectedTask} onClose={() => setIsDetailsOpen(false)}/>)}
      {isDeleteModalOpen && deleteTarget && (<DeletionModal itemName={deleteTarget.name} onClose={() => { setIsDeleteModalOpen(false); setDeleteTarget(null); }} onConfirm={handleConfirmDeletion}/>)}
      {isReportModalOpen && (<MonthlyReportModal isOpen={isReportModalOpen} onClose={() => setIsReportModalOpen(false)} tasks={tasksForBoard} filteredUser={filterMember} filters={{dateFilterType, startDateFilter, endDateFilter, projectFilter, statusFilter, leadFilter}}/>)}

      <PreSaveConfirmationModal 
        isOpen={isPreSaveModalOpen}
        onConfirm={resolveConflictsAndSave}
        onCancel={() => {
          setIsPreSaveModalOpen(false);
          setServerStateOnSave(null);
          setLastSync({ status: 'cancelled', timestamp: new Date().toISOString(), user: 'System' });
        }}
      />

      <RegulatoryStandardsModal 
        isOpen={isRegulatoryModalOpen}
        onClose={() => setIsRegulatoryModalOpen(false)}
        activityName={regulatoryModalData.name}
        standards={regulatoryModalData.standards}
      />

      <ExcelReportsModal
        isOpen={isExcelReportsModalOpen}
        onClose={() => setIsExcelReportsModalOpen(false)}
        teamMembers={teamMembers}
        tasks={tasks}
        projects={activeProjects}
        regulatoryEvidence={regulatoryEvidence}
        regulatoryStandards={regulatoryStandards}
        regulatoryDocs={regulatoryDocs}
        dossierContributions={dossierContributions}
        currentProfileName={selectedProfile?.name}
      />

      <SupabaseMigrationModal 
        isOpen={isSupabaseMigrationOpen}
        onClose={() => setIsSupabaseMigrationOpen(false)}
        fullData={{
          tasks,
          projects,
          teamMembers,
          activityPlans,
          notifications,
          logs,
          appUsers,
          regulatoryStandards,
          regulatorySubjects,
          vaccineCandidates,
          vaccineComponents,
          formulationBatches,
          vaccineImpurities,
          regulatoryEvidence,
          macroActivityConfigs,
          regulatoryInfoItems,
          repeatableRecords,
          regulatoryNarratives,
          regulatoryDocs,
          meetings,
          dossierContributions,
          taskGroups,
          profileTaskGroups: profileTaskGroupsMap,
          managerEmail
        }}
        currentUser={selectedProfile?.name || 'Sistema'}
        isAdmin={hasFullAccess}
        lastSync={lastSync}
        onDataMigrated={() => {
          setSupabaseReadyTick(t => t + 1);
          const updatedBase = JSON.parse(JSON.stringify(latestStateRef.current || {}));
          baseDataRef.current = updatedBase;
          setBaseData(updatedBase);
          isDataDirtyRef.current = false;
          setIsDataDirty(false);
          const now = new Date();
          const dateStr = now.toLocaleDateString('pt-BR');
          const timeStr = now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
          setLastSync({ 
            status: 'synced', 
            isCloud: true, 
            timestamp: now.toISOString(), 
            user: selectedProfile?.name || 'Sistema', 
            message: `Salvo no Supabase em ${dateStr} às ${timeStr}` 
          });
        }}
      />

      <PushNotificationSettingsModal 
        isOpen={isPushModalOpen}
        onClose={() => setIsPushModalOpen(false)}
        currentUser={selectedProfile?.name || 'Bruna'}
        criticalTasksCount={criticalTasksCount}
      />
    </div>
    </>
  );
};
export default App;