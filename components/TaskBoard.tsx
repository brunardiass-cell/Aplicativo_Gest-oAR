import React, { useState, useMemo, useEffect } from 'react';
import { 
  Task, 
  AppNotification, 
  Status, 
  Priority, 
  TaskNote, 
  ActivityType, 
  TaskGroup, 
  Project, 
  TeamMember,
  Meeting,
  ViewMode,
  AppUser,
  RegulatoryStandard,
  MeetingAgendaItem,
  MeetingActionItem,
  MeetingAgendaFile,
  MeetingFileLink
} from '../types';
import { normalizeProfileGroupKey } from '../constants';
import { TaskNotesModal } from './TaskNotesModal';
import { RetroactiveImportModal } from './RetroactiveImportModal';
import { TaskCompletionModal } from './TaskCompletionModal';
import { CriticalAlertModal } from './CriticalAlertModal';
import { RegisterActionAsActivityModal } from './RegisterActionAsActivityModal';
import { ActivityNotificationModal, ActivityNotificationConfig } from './ActivityNotificationModal';
import {
  sendCriticalActivityAlert,
  cancelCriticalAlert,
  calculateAlertDate,
  resolveProfileCandidateEmails,
  sendActivityNotificationEmail
} from '../services/emailService';
import { 
  Check, 
  X, 
  Plus, 
  Search, 
  Filter, 
  Clock, 
  Calendar as CalendarIcon, 
  AlertTriangle, 
  CheckCircle, 
  FileText, 
  Users, 
  StickyNote, 
  MoreVertical, 
  Edit2, 
  Trash2, 
  Printer, 
  Download, 
  Upload, 
  ShieldCheck, 
  ShieldAlert, 
  FolderKanban, 
  MessageSquare, 
  ChevronRight, 
  ChevronDown, 
  Layers, 
  Menu, 
  Sparkles,
  ArrowRight,
  UserCheck,
  Paperclip,
  Link as LinkIcon,
  BookOpen,
  Folder,
  ExternalLink,
  ListOrdered,
  CheckSquare,
  Eye,
  Bell,
  BellRing
} from 'lucide-react';
import * as XLSX from 'xlsx';

interface TaskBoardProps {
  tasks: Task[];
  projects?: Project[];
  teamMembers?: TeamMember[];
  appUsers?: AppUser[];
  regulatoryStandards?: RegulatoryStandard[];
  currentUser: string | 'Todos';
  selectedProfile?: TeamMember | null;
  onEdit: (task: Task) => void;
  onView: (task: Task) => void;
  onDelete: (task: Task) => void;
  onSaveTask: (task: Task) => void;
  onBatchImportTasks?: (tasks: Task[]) => void;
  onAddMeeting?: (meeting: Meeting) => void;
  onNavigateTab?: (tab: ViewMode) => void;
  onConvertToActivity?: (
    projectId: string,
    macroActivityId: string,
    actionItem: MeetingActionItem,
    targetMicroId?: string,
    customMicroName?: string,
    assigneeOverride?: string,
    dueDateOverride?: string
  ) => any;
  hasFullAccess?: boolean;
  isLeader?: boolean;
  // Props mantidas para retrocompatibilidade
  statusFilter?: 'Todos' | Status;
  leadFilter?: string;
  projectFilter?: string;
  onStatusFilterChange?: (status: 'Todos' | Status) => void;
  onLeadFilterChange?: (lead: string) => void;
  onProjectFilterChange?: (project: string) => void;
  uniqueLeads?: string[];
  uniqueProjects?: string[];
  dateFilterType?: 'all' | 'requestDate' | 'completionDate';
  onDateFilterTypeChange?: (type: 'all' | 'requestDate' | 'completionDate') => void;
  startDateFilter?: string;
  onStartDateFilterChange?: (date: string) => void;
  endDateFilter?: string;
  onEndDateFilterChange?: (date: string) => void;
  searchTerm?: string;
  onSearchTermChange?: (term: string) => void;
  onNewTask?: () => void;
  onDownloadExcel?: () => void;
  onSyncSharePoint?: () => void;
  isSyncingSharePoint?: boolean;
  notifications?: AppNotification[];
  onNotificationClick?: (n: AppNotification) => void;
  onClearSingleNotification?: (id: string) => void;
  onClearAllNotifications?: () => void;
  onCompleteCollaboration?: (taskId: string) => void;
  onAssignReview?: (taskId: string, reviewer: string) => void;
  groups?: TaskGroup[];
  onUpdateGroups?: (newGroups: TaskGroup[]) => void;
  initialQuickFilter?: 'open' | 'week' | 'month' | 'pending' | 'completed' | null;
  onConsumeInitialQuickFilter?: () => void;
  activeUserEmail?: string;
}

export const TaskBoard: React.FC<TaskBoardProps> = ({
  tasks,
  projects = [],
  teamMembers = [],
  appUsers = [],
  regulatoryStandards = [],
  currentUser,
  selectedProfile,
  onEdit,
  onView,
  onDelete,
  onSaveTask,
  onBatchImportTasks,
  onAddMeeting,
  onNavigateTab,
  onConvertToActivity,
  hasFullAccess = true,
  isLeader = true,
  groups: groupsProp,
  onUpdateGroups,
  initialQuickFilter,
  onConsumeInitialQuickFilter,
  activeUserEmail
}) => {
  // ---------------------------------------------------------------------------
  // 1. GERENCIAMENTO DE GRUPOS (Sincronizado via Supabase e Servidor)
  // ---------------------------------------------------------------------------
  const [internalGroups, setInternalGroups] = useState<TaskGroup[]>(() => {
    if (groupsProp !== undefined) return groupsProp;
    try {
      const profileKey = normalizeProfileGroupKey(currentUser || 'bruna');
      const saved =
        localStorage.getItem(`ctvacinas_task_groups_${profileKey}`) ||
        localStorage.getItem('ctvacinas_task_groups');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (e) {
      console.error('Erro ao carregar grupos:', e);
    }
    return [];
  });

  const groups = useMemo(() => {
    if (groupsProp !== undefined) return groupsProp;
    return internalGroups;
  }, [groupsProp, internalGroups]);

  // Salvar grupos localmente e sincronizar com o banco de dados Supabase
  const saveGroupsToStorage = (newGroups: TaskGroup[]) => {
    setInternalGroups(newGroups);
    const profileKey = normalizeProfileGroupKey(currentUser || 'bruna');
    try {
      localStorage.setItem(`ctvacinas_task_groups_${profileKey}`, JSON.stringify(newGroups));
      if (profileKey === 'bruna') {
        localStorage.setItem('ctvacinas_task_groups', JSON.stringify(newGroups));
      }
    } catch (e) {
      console.error('Erro ao salvar grupos:', e);
    }
    if (onUpdateGroups) {
      onUpdateGroups(newGroups);
    }
  };
  // Grupo selecionado ('all' para todos os grupos)
  const [selectedGroupId, setSelectedGroupId] = useState<string>('all');
  const [isMobileGroupDrawerOpen, setIsMobileGroupDrawerOpen] = useState(false);

  // Modal para criar novo grupo
  const [isNewGroupModalOpen, setIsNewGroupModalOpen] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupProject, setNewGroupProject] = useState('');
  const [newGroupColor, setNewGroupColor] = useState('#0d9488');

  // Gerenciamento de Grupos (Renomear e Excluir)
  const [activeGroupMenuId, setActiveGroupMenuId] = useState<string | null>(null);
  const [renamingGroup, setRenamingGroup] = useState<TaskGroup | null>(null);
  const [renameGroupName, setRenameGroupName] = useState('');
  const [renameGroupProject, setRenameGroupProject] = useState('');

  const [deletingGroup, setDeletingGroup] = useState<TaskGroup | null>(null);
  const [transferTargetGroupId, setTransferTargetGroupId] = useState<string>('');

  const handleCreateGroup = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGroupName.trim()) return;

    const newGroup: TaskGroup = {
      id: `group_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      name: newGroupName.trim(),
      projectName: newGroupProject || undefined,
      color: newGroupColor,
      createdAt: new Date().toISOString(),
      createdBy: currentUser || 'Usuário'
    };

    const updated = [...groups, newGroup];
    saveGroupsToStorage(updated);
    setSelectedGroupId(newGroup.id);
    setNewGroupName('');
    setNewGroupProject('');
    setIsNewGroupModalOpen(false);
  };

  // Iniciar renomeação de grupo
  const handleOpenRenameGroup = (group: TaskGroup) => {
    setRenamingGroup(group);
    setRenameGroupName(group.name);
    setRenameGroupProject(group.projectName || '');
  };

  // Salvar renomeação de grupo (mantendo registros e vínculos de projetos)
  const handleSaveRenameGroup = (e: React.FormEvent) => {
    e.preventDefault();
    if (!renamingGroup || !renameGroupName.trim()) return;

    const oldName = renamingGroup.name;
    const newName = renameGroupName.trim();
    const newProject = renameGroupProject.trim() || undefined;

    const updatedGroups = groups.map(g => 
      g.id === renamingGroup.id 
        ? { ...g, name: newName, projectName: newProject }
        : g
    );
    saveGroupsToStorage(updatedGroups);

    // Renomear deve atualizar o nome do grupo sem perder seus registros ou vínculos com projetos
    tasks.forEach(t => {
      if (!t.deleted && (t.groupId === renamingGroup.id || t.group === oldName)) {
        onSaveTask({
          ...t,
          groupId: renamingGroup.id,
          group: newName,
          project: t.project || newProject || 'Geral'
        });
      }
    });

    setRenamingGroup(null);
  };

  // Iniciar exclusão de grupo
  const handleOpenDeleteGroup = (group: TaskGroup) => {
    setDeletingGroup(group);
    const other = groups.find(g => g.id !== group.id);
    setTransferTargetGroupId(other ? other.id : '');
  };

  // Atividades vinculadas ao grupo em processo de exclusão
  const tasksInDeletingGroup = useMemo(() => {
    if (!deletingGroup) return [];
    return tasks.filter(t => !t.deleted && (t.groupId === deletingGroup.id || t.group === deletingGroup.name));
  }, [tasks, deletingGroup]);

  // Confirmar exclusão com opção de transferir atividades
  const handleConfirmDeleteGroup = () => {
    if (!deletingGroup) return;

    // Se existirem atividades associadas, transferir ou desvincular do grupo SEM alterar o projeto original de nenhuma atividade
    if (tasksInDeletingGroup.length > 0) {
      const targetGroup = transferTargetGroupId 
        ? groups.find(g => g.id === transferTargetGroupId && g.id !== deletingGroup.id)
        : null;

      tasksInDeletingGroup.forEach(t => {
        if (targetGroup) {
          onSaveTask({
            ...t,
            groupId: targetGroup.id,
            group: targetGroup.name
            // Mantém t.project original intacto! Se apagar de um projeto/grupo não afeta o projeto de outro
          });
        } else {
          onSaveTask({
            ...t,
            groupId: undefined,
            group: undefined
            // Mantém t.project original intacto!
          });
        }
      });
    }

    const updatedGroups = groups.filter(g => g.id !== deletingGroup.id);
    saveGroupsToStorage(updatedGroups);

    if (selectedGroupId === deletingGroup.id) {
      setSelectedGroupId('all');
    }
    setDeletingGroup(null);
  };

  // ---------------------------------------------------------------------------
  // 2. CRIAÇÃO RÁPIDA (Bloco de Notas Rápidas)
  // ---------------------------------------------------------------------------
  const [quickText, setQuickText] = useState('');
  const [quickType, setQuickType] = useState<ActivityType>('general');
  const [isSavingQuick, setIsSavingQuick] = useState(false);

  // Campos específicos para Relatório no salvamento rápido
  const [quickReportReviewer, setQuickReportReviewer] = useState('');
  const [quickReportInReview, setQuickReportInReview] = useState(true);
  const [quickNotifyConfig, setQuickNotifyConfig] = useState<{
    enabled: boolean;
    leadDays: number;
    recipientEmail: string;
  }>({ enabled: false, leadDays: 1, recipientEmail: '' });
  const [notificationModalTarget, setNotificationModalTarget] = useState<
    | { mode: 'quick' }
    | { mode: 'task'; task: Task }
    | null
  >(null);

  const profileOwnerName = selectedProfile?.name || (currentUser !== 'Todos' ? currentUser : 'Usuário');
  const candidateEmails = useMemo(
    () => resolveProfileCandidateEmails(profileOwnerName, appUsers, activeUserEmail),
    [profileOwnerName, appUsers, activeUserEmail]
  );
  const profileOwnerEmail = candidateEmails.suggestedEmail;

  const handleSaveNotificationModal = (config: ActivityNotificationConfig) => {
    if (!notificationModalTarget) return;

    if (notificationModalTarget.mode === 'quick') {
      setQuickNotifyConfig({
        enabled: config.enabled,
        leadDays: config.leadDays,
        recipientEmail: config.recipientEmail
      });
      setNotificationModalTarget(null);
      return;
    }

    const task = notificationModalTarget.task;
    const nowIso = new Date().toISOString();
    const updatedTask: Task = {
      ...task,
      emailNotificationEnabled: config.enabled,
      emailNotificationLeadDays: config.leadDays,
      emailNotificationRecipient: config.enabled ? config.recipientEmail : task.emailNotificationRecipient,
      emailNotificationProfileName: config.enabled ? profileOwnerName : task.emailNotificationProfileName,
      emailNotificationEnabledAt: config.enabled ? nowIso : undefined
    };

    onSaveTask(updatedTask);
    setNotificationModalTarget(null);

    if (config.enabled) {
      void sendActivityNotificationEmail({
        activityId: updatedTask.id,
        activityTitle: updatedTask.activity,
        sourceType: 'task',
        projectName: updatedTask.project,
        dueDate: updatedTask.completionDate,
        status: updatedTask.status,
        leadDays: config.leadDays,
        recipientEmail: config.recipientEmail,
        recipientName: profileOwnerName,
        mode: 'enabled'
      });
    }
  };

  // Campos específicos para Reunião no salvamento rápido (requisitos CTVacinas)
  const [quickMeetingRole, setQuickMeetingRole] = useState<'organizer' | 'participant' | 'recorder'>('organizer');
  const [quickMeetingProjectMode, setQuickMeetingProjectMode] = useState<'existing' | 'other'>('existing');
  const [quickMeetingProjectId, setQuickMeetingProjectId] = useState<string>('');
  const [quickMeetingCustomProject, setQuickMeetingCustomProject] = useState<string>('');
  const [quickMeetingResponsible, setQuickMeetingResponsible] = useState<string>('');
  const [quickMeetingParticipants, setQuickMeetingParticipants] = useState<string[]>([]);
  const [quickMeetingNewParticipant, setQuickMeetingNewParticipant] = useState<string>('');
  const [quickMeetingCallLink, setQuickMeetingCallLink] = useState<string>('');
  const [quickMeetingDate, setQuickMeetingDate] = useState<string>(() => new Date().toISOString().split('T')[0]);
  const [quickMeetingTime, setQuickMeetingTime] = useState<string>('10:00');
  const [quickMeetingFileLinks, setQuickMeetingFileLinks] = useState<MeetingFileLink[]>([]);
  const [quickMeetingNewLinkName, setQuickMeetingNewLinkName] = useState<string>('');
  const [quickMeetingNewLinkUrl, setQuickMeetingNewLinkUrl] = useState<string>('');
  const [quickMeetingAttachedFiles, setQuickMeetingAttachedFiles] = useState<MeetingAgendaFile[]>([]);
  const [quickMeetingLinkedStandards, setQuickMeetingLinkedStandards] = useState<string[]>([]);
  
  // Pautas e Encaminhamentos da Reunião Rápida
  const [quickMeetingPautas, setQuickMeetingPautas] = useState<Array<{
    id: string;
    title: string;
    linkedRegulatoryStandardIds?: string[];
    discussions?: string;
    decisions?: string;
    actionItems: Array<MeetingActionItem>;
  }>>([
    {
      id: 'pauta_init_1',
      title: 'Pauta Principal',
      linkedRegulatoryStandardIds: [],
      actionItems: []
    }
  ]);

  // Modal de registro de encaminhamento no projeto
  const [actionForRegisterModal, setActionForRegisterModal] = useState<{
    agendaId: string;
    action: MeetingActionItem;
  } | null>(null);

  // Modal Nova Reunião Simplificada (Imagem de referência)
  const [isSimpleMeetingModalOpen, setIsSimpleMeetingModalOpen] = useState(false);
  const [quickMeetingTitle, setQuickMeetingTitle] = useState('');
  const [isMeetingTitleHidden, setIsMeetingTitleHidden] = useState(false);
  const [isMeetingDateTimeHidden, setIsMeetingDateTimeHidden] = useState(false);
  const [quickMeetingFreeNotes, setQuickMeetingFreeNotes] = useState('');
  const [meetingStartMode, setMeetingStartMode] = useState(false);
  const [activeMeetingQuickSections, setActiveMeetingQuickSections] = useState<{
    participants: boolean;
    pauta: boolean;
    actions: boolean;
    links: boolean;
    standards: boolean;
  }>({
    participants: false,
    pauta: false,
    actions: false,
    links: false,
    standards: false
  });

  // Popover placement detector (Evita que o popover abra para baixo forçando rolagem de tela)
  const [popoverPlacement, setPopoverPlacement] = useState<Record<string, 'up' | 'down'>>({});

  const handleOpenPopover = (id: string, e: React.MouseEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const placement = spaceBelow < 240 && rect.top > 180 ? 'up' : 'down';
    setPopoverPlacement(prev => ({ ...prev, [id]: placement }));
  };

  // Identificar grupo ativo atual
  const activeGroup = useMemo(() => {
    if (selectedGroupId === 'all') return null;
    return groups.find(g => g.id === selectedGroupId) || null;
  }, [groups, selectedGroupId]);

  // Combined regulatory members and app users
  const regulatoryNames = useMemo(() => {
    const names = new Set<string>();
    teamMembers.forEach(tm => { if (tm.name) names.add(tm.name.trim()); });
    appUsers.forEach(au => { if (au.username) names.add(au.username.trim()); });
    return Array.from(names);
  }, [teamMembers, appUsers]);

  const handleAddFileLink = () => {
    const url = quickMeetingNewLinkUrl.trim();
    if (!url) return;
    const name = quickMeetingNewLinkName.trim() || 'Link do Documento';
    const newLink: MeetingFileLink = {
      id: 'link_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
      name,
      url: url.startsWith('http') ? url : `https://${url}`,
      addedAt: new Date().toISOString()
    };
    setQuickMeetingFileLinks(prev => [...prev, newLink]);
    setQuickMeetingNewLinkName('');
    setQuickMeetingNewLinkUrl('');
  };

  const handleRemoveFileLink = (linkId: string) => {
    setQuickMeetingFileLinks(prev => prev.filter(l => l.id !== linkId));
  };

  const handleAttachLocalFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    Array.from(files).forEach(file => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const dataUrl = reader.result as string;
        const sizeFormatted = file.size > 1024 * 1024
          ? `${(file.size / (1024 * 1024)).toFixed(1)} MB`
          : `${Math.round(file.size / 1024)} KB`;

        const newFileObj: MeetingAgendaFile = {
          id: 'file_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
          name: file.name,
          size: sizeFormatted,
          type: file.type || file.name.split('.').pop() || 'documento',
          dataUrl: dataUrl
        };

        setQuickMeetingAttachedFiles(prev => [...prev, newFileObj]);
      };
      reader.readAsDataURL(file);
    });
    e.target.value = '';
  };

  const handleRemoveAttachedFile = (fileId: string) => {
    setQuickMeetingAttachedFiles(prev => prev.filter(f => f.id !== fileId));
  };

  const handleAddQuickParticipant = (nameToAdd: string) => {
    const clean = nameToAdd.trim();
    if (!clean) return;
    if (!quickMeetingParticipants.includes(clean)) {
      setQuickMeetingParticipants(prev => [...prev, clean]);
    }
    setQuickMeetingNewParticipant('');
  };

  const handleRemoveQuickParticipant = (nameToRemove: string) => {
    setQuickMeetingParticipants(prev => prev.filter(p => p !== nameToRemove));
  };

  const handleAddQuickPauta = () => {
    const newPauta = {
      id: 'pauta_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
      title: 'Pauta ' + (quickMeetingPautas.length + 1),
      linkedRegulatoryStandardIds: [],
      actionItems: []
    };
    setQuickMeetingPautas(prev => [...prev, newPauta]);
  };

  const handleRemoveQuickPauta = (pautaId: string) => {
    if (quickMeetingPautas.length <= 1) return;
    setQuickMeetingPautas(prev => prev.filter(p => p.id !== pautaId));
  };

  const handleRemoveQuickActionItem = (pautaId: string, actionId: string) => {
    setQuickMeetingPautas(prev => prev.map(p => {
      if (p.id === pautaId) {
        return { ...p, actionItems: (p.actionItems || []).filter(a => a.id !== actionId) };
      }
      return p;
    }));
  };

  const handleAddQuickActionItem = (
    pautaId: string, 
    actionText: string, 
    resp: string, 
    dueDate: string, 
    destination: 'project' | 'task' | 'meeting_only'
  ) => {
    if (!actionText.trim()) return;
    const cleanAction = actionText.trim();
    const actionId = 'act_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5);
    const deterministicTaskId = `task_enc_${actionId}`;

    const newAct: MeetingActionItem = {
      id: actionId,
      action: cleanAction,
      responsible: resp.trim() || currentUser || 'Responsável',
      dueDate: dueDate || quickMeetingDate || new Date().toISOString().split('T')[0],
      status: 'Pendente',
      actionDestination: destination,
      convertedToTask: destination === 'task',
      convertedToActivity: destination === 'project',
      convertedTaskId: destination === 'task' ? deterministicTaskId : undefined,
      taskId: destination === 'task' ? deterministicTaskId : undefined
    };

    setQuickMeetingPautas(prev => prev.map(p => {
      if (p.id === pautaId) {
        const alreadyExists = (p.actionItems || []).some(a => a.action.trim().toLowerCase() === cleanAction.toLowerCase());
        if (alreadyExists) return p;
        return {
          ...p,
          actionItems: [...p.actionItems, newAct]
        };
      }
      return p;
    }));

    // Se a opção for registrar nas atividades da nota rápida imediatamente:
    if (destination === 'task') {
      const targetGroup = activeGroup || groups[0] || { id: 'group_geral', name: 'Geral' };
      const projectAssociated = quickMeetingProjectMode === 'other'
        ? (quickMeetingCustomProject.trim() || 'Outros Projetos')
        : (projects.find(p => p.id === quickMeetingProjectId)?.name || targetGroup.projectName || 'Geral');

      // Prevenir duplicidade se já houver uma tarefa idêntica
      const alreadyInTasks = tasks.some(t => 
        !t.deleted && 
        (t.id === deterministicTaskId || (t.activity.trim().toLowerCase() === cleanAction.toLowerCase() && t.project === projectAssociated))
      );
      if (alreadyInTasks) return;

      const newTaskFromAction: Task = {
        id: deterministicTaskId,
        activity: cleanAction,
        description: `Encaminhamento de reunião: "${cleanAction}"`,
        project: projectAssociated,
        group: targetGroup.name,
        groupId: targetGroup.id,
        activityType: 'general',
        isReport: false,
        priority: 'Sem prioridade',
        status: 'Em Andamento',
        requestDate: new Date().toISOString().split('T')[0],
        plannedStartDate: new Date().toISOString().split('T')[0],
        completionDate: dueDate || quickMeetingDate || '',
        progress: 0,
        nextStep: '',
        projectLead: resp.trim() || currentUser || 'Responsável',
        collaborators: [],
        updates: [
          {
            id: `note_${Date.now()}`,
            date: new Date().toISOString(),
            user: currentUser || 'Usuário',
            note: 'Encaminhamento registrado via Notas Rápidas / Reunião.'
          }
        ],
        isRegulatoryContribution: false
      };
      onSaveTask(newTaskFromAction);
    }
  };

  const handleSaveSimpleMeeting = () => {
    const title = quickMeetingTitle.trim() || quickText.trim() || 'Nova Reunião';
    const targetGroup = activeGroup || groups[0] || { id: 'group_geral', name: 'Geral' };

    let finalProjectId = targetGroup.projectName || 'geral';
    let finalProjectName = targetGroup.projectName || 'Geral';

    if (quickMeetingProjectMode === 'other') {
      finalProjectId = 'outros';
      finalProjectName = quickMeetingCustomProject.trim() || 'Outros Projetos';
    } else if (quickMeetingProjectId) {
      const foundProj = projects.find(p => p.id === quickMeetingProjectId);
      if (foundProj) {
        finalProjectId = foundProj.id;
        finalProjectName = foundProj.name;
      }
    }

    const now = new Date();
    const todayStr = now.toISOString().split('T')[0];
    const sevenDaysFromNow = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();

    const meetingTask: Task = {
      id: `task_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      activity: title,
      description: quickMeetingFreeNotes.trim() 
        ? quickMeetingFreeNotes.trim() 
        : `Reunião: ${title} • Data: ${quickMeetingDate} às ${quickMeetingTime}`,
      project: finalProjectName,
      group: targetGroup.name,
      groupId: targetGroup.id,
      activityType: 'meeting',
      isReport: false,
      isMeetingOrganizer: quickMeetingRole === 'organizer',
      priority: 'Sem prioridade',
      status: 'Concluída',
      requestDate: todayStr,
      plannedStartDate: todayStr,
      completionDate: quickMeetingDate || todayStr,
      completedAt: now.toISOString(),
      showInActivitiesUntil: sevenDaysFromNow,
      completionDisplayChoice: 'keep_7_days',
      progress: 100,
      nextStep: '',
      projectLead: quickMeetingResponsible.trim() || (currentUser !== 'Todos' ? currentUser : (teamMembers[0]?.name || 'Usuário')),
      collaborators: quickMeetingParticipants,
      updates: [],
      isRegulatoryContribution: quickMeetingLinkedStandards.length > 0,
      fileLinks: quickMeetingFileLinks,
      meetingPautas: quickMeetingPautas
    };

    onSaveTask(meetingTask);

    // Salvar encaminhamentos gerados para o projeto ou para as atividades
    quickMeetingPautas.forEach(p => {
      (p.actionItems || []).forEach(ai => {
        if (ai.actionDestination === 'project' && onConvertToActivity && finalProjectId && finalProjectId !== 'outros') {
          if (!ai.convertedToActivity) {
            onConvertToActivity(finalProjectId, '', ai, undefined, undefined, ai.responsible, ai.dueDate);
            ai.convertedToActivity = true;
          }
        } else if (ai.actionDestination === 'task') {
          // Se já foi convertido na criação do item pelo botão "Adicionar nas Atividades", NÃO DUPLICAR!
          if (ai.convertedToTask) {
            return;
          }
          const taskDeterministicId = `task_enc_${ai.id}`;
          const alreadyExists = tasks.some(t => 
            !t.deleted && 
            (t.id === taskDeterministicId || (t.activity.trim().toLowerCase() === ai.action.trim().toLowerCase() && t.project === finalProjectName))
          );
          if (alreadyExists) {
            ai.convertedToTask = true;
            return;
          }

          const newTaskFromAction: Task = {
            id: taskDeterministicId,
            activity: ai.action.trim(),
            description: `Encaminhamento da pauta: ${p.title} (${title})`,
            project: finalProjectName,
            group: targetGroup.name,
            groupId: targetGroup.id,
            activityType: 'general',
            isReport: false,
            priority: 'Sem prioridade',
            status: 'Em Andamento',
            requestDate: todayStr,
            plannedStartDate: todayStr,
            completionDate: ai.dueDate || quickMeetingDate || '',
            progress: 0,
            nextStep: '',
            projectLead: ai.responsible || (currentUser !== 'Todos' ? currentUser : 'Responsável'),
            collaborators: [],
            updates: [
              {
                id: `note_${Date.now()}`,
                date: new Date().toISOString(),
                user: currentUser || 'Usuário',
                note: 'Encaminhamento registrado via Notas Rápidas / Reunião.'
              }
            ],
            isRegulatoryContribution: false
          };
          ai.convertedToTask = true;
          onSaveTask(newTaskFromAction);
        }
      });
    });

    // Sempre registrar na central de reuniões com status Concluída (publicada)
    if (onAddMeeting) {
      const cleanFreeNotes = quickMeetingFreeNotes.trim();
      const mappedPautas: MeetingAgendaItem[] = quickMeetingPautas.map((p, idx) => ({
        id: p.id || `agenda_${Date.now()}_${idx}`,
        title: p.title || title,
        discussions: p.discussions || '',
        decisions: p.decisions || '',
        linkedRegulatoryStandardIds: p.linkedRegulatoryStandardIds && p.linkedRegulatoryStandardIds.length > 0
          ? p.linkedRegulatoryStandardIds
          : quickMeetingLinkedStandards,
        actionItems: p.actionItems || [],
        attachedFiles: quickMeetingAttachedFiles,
        fileLinks: quickMeetingFileLinks,
        presentationLink: quickMeetingFileLinks[0]?.url || undefined,
        presentationUrl: quickMeetingFileLinks[0]?.url || undefined
      }));

      onAddMeeting({
        id: `meet_${Date.now()}`,
        title,
        date: quickMeetingDate || todayStr,
        time: quickMeetingTime || '10:00',
        location: quickMeetingCallLink || 'MS Teams / Sala',
        type: 'Alinhamento',
        status: 'Concluída',
        projectId: finalProjectId,
        projectName: finalProjectName,
        moderator: quickMeetingResponsible || currentUser || 'Responsável',
        participants: quickMeetingParticipants,
        presentationLink: quickMeetingFileLinks[0]?.url || undefined,
        presentationUrl: quickMeetingFileLinks[0]?.url || undefined,
        linkedRegulatoryStandardIds: quickMeetingLinkedStandards,
        attachedFiles: quickMeetingAttachedFiles,
        fileLinks: quickMeetingFileLinks,
        agendaItems: mappedPautas,
        freeNotes: cleanFreeNotes || undefined,
        generalConclusions: cleanFreeNotes || undefined,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });
    }

    if (meetingStartMode && onNavigateTab) {
      onNavigateTab('meetings');
    }

    setQuickMeetingTitle('');
    setQuickMeetingFreeNotes('');
    setQuickText('');
    setQuickMeetingFileLinks([]);
    setQuickMeetingAttachedFiles([]);
    setQuickMeetingLinkedStandards([]);
    setQuickMeetingParticipants([]);
    setQuickMeetingCallLink('');
    setQuickMeetingPautas([
      {
        id: 'pauta_init_1',
        title: 'Pauta Principal',
        linkedRegulatoryStandardIds: [],
        actionItems: []
      }
    ]);
    setIsSimpleMeetingModalOpen(false);
  };

  const handleQuickSave = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!quickText.trim()) return;

    setIsSavingQuick(true);
    const now = new Date();
    const todayStr = now.toISOString().split('T')[0];
    const sevenDaysFromNow = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();

    const targetGroup = activeGroup || groups[0] || { id: 'group_geral', name: 'Geral' };

    // Determinar projeto associado
    let finalProjectId = targetGroup.projectName || 'geral';
    let finalProjectName = targetGroup.projectName || 'Geral';

    if (quickType === 'meeting') {
      if (quickMeetingProjectMode === 'other') {
        finalProjectId = 'outros';
        finalProjectName = quickMeetingCustomProject.trim() || 'Outros Projetos';
      } else if (quickMeetingProjectId) {
        const foundProj = projects.find(p => p.id === quickMeetingProjectId);
        if (foundProj) {
          finalProjectId = foundProj.id;
          finalProjectName = foundProj.name;
        }
      }
    }

    const isNote = quickType === 'note';
    const isMeeting = quickType === 'meeting';
    const isReport = quickType === 'report';

    const newTask: Task = {
      id: `task_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      activity: quickText.trim(),
      description: isMeeting 
        ? `Reunião: ${quickText.trim()} • Local/Link: ${quickMeetingCallLink || 'Presencial/MS Teams'}` 
        : `Criado via Notas Rápidas no grupo ${targetGroup.name}`,
      project: finalProjectName,
      group: targetGroup.name,
      groupId: targetGroup.id,
      activityType: quickType,
      isReport: isReport,
      reportReviewer: isReport ? (quickReportReviewer.trim() || undefined) : undefined,
      currentReviewer: isReport ? (quickReportReviewer.trim() || undefined) : undefined,
      reportStage: isReport ? (quickReportInReview ? 'Revisão Colaboradores' : 'Em Elaboração') : undefined,
      isMeetingOrganizer: isMeeting ? (quickMeetingRole === 'organizer') : undefined,
      priority: 'Sem prioridade',
      status: isNote ? 'Concluída' : 'Em Andamento',
      requestDate: todayStr,
      plannedStartDate: todayStr,
      completionDate: isMeeting ? (quickMeetingDate || todayStr) : '',
      completedAt: isNote ? now.toISOString() : undefined,
      showInActivitiesUntil: (isNote || isMeeting) ? sevenDaysFromNow : undefined,
      completionDisplayChoice: isNote ? 'keep_7_days' : undefined,
      progress: isNote ? 100 : 0,
      nextStep: '',
      projectLead: isMeeting && quickMeetingResponsible.trim() 
        ? quickMeetingResponsible.trim() 
        : (currentUser !== 'Todos' ? currentUser : (teamMembers[0]?.name || 'Usuário')),
      collaborators: isMeeting ? quickMeetingParticipants : [],
      updates: [],
      isRegulatoryContribution: isMeeting ? (quickMeetingLinkedStandards.length > 0) : false,
      fileLinks: isMeeting ? quickMeetingFileLinks : undefined,
      linkedRegulatoryStandardIds: isMeeting ? quickMeetingLinkedStandards : undefined,
      emailNotificationEnabled: quickNotifyConfig.enabled && Boolean(quickNotifyConfig.recipientEmail || profileOwnerEmail),
      emailNotificationLeadDays: quickNotifyConfig.enabled ? quickNotifyConfig.leadDays : undefined,
      emailNotificationRecipient: quickNotifyConfig.enabled ? (quickNotifyConfig.recipientEmail || profileOwnerEmail) : undefined,
      emailNotificationProfileName: quickNotifyConfig.enabled ? profileOwnerName : undefined,
      emailNotificationEnabledAt: quickNotifyConfig.enabled ? now.toISOString() : undefined
    };

    onSaveTask(newTask);

    if (quickNotifyConfig.enabled) {
      void sendActivityNotificationEmail({
        activityId: newTask.id,
        activityTitle: newTask.activity,
        sourceType: 'task',
        projectName: newTask.project,
        dueDate: newTask.completionDate,
        status: newTask.status,
        leadDays: quickNotifyConfig.leadDays,
        recipientEmail: quickNotifyConfig.recipientEmail || profileOwnerEmail,
        recipientName: profileOwnerName,
        mode: 'enabled'
      });
    }

    // Se for reunião: SEMPRE salvar na central de reuniões, independente de ser ou não participante/organizador!
    if (isMeeting) {
      const moderatorName = quickMeetingResponsible.trim() || (currentUser !== 'Todos' ? currentUser : 'Usuário');
      const participantsList = quickMeetingParticipants.length > 0 
        ? quickMeetingParticipants 
        : [moderatorName];

      const mappedAgendaItems: MeetingAgendaItem[] = quickMeetingPautas.map((p, idx) => ({
        id: p.id || `agenda_${Date.now()}_${idx}`,
        title: p.title || quickText.trim(),
        discussions: p.discussions || '',
        decisions: p.decisions || '',
        linkedRegulatoryStandardIds: p.linkedRegulatoryStandardIds || [],
        actionItems: p.actionItems || [],
        attachedFiles: quickMeetingAttachedFiles,
        fileLinks: quickMeetingFileLinks,
        presentationLink: quickMeetingFileLinks[0]?.url || undefined,
        presentationUrl: quickMeetingFileLinks[0]?.url || undefined
      }));

      const newMeeting: Meeting = {
        id: `meeting_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        title: quickText.trim(),
        projectId: finalProjectId,
        projectName: finalProjectName,
        date: quickMeetingDate || todayStr,
        time: quickMeetingTime || '10:00',
        location: quickMeetingCallLink.trim() || 'MS Teams / CTVacinas',
        type: 'Alinhamento',
        status: 'Concluída',
        moderator: moderatorName,
        participants: participantsList,
        presentParticipants: [],
        absentParticipants: [],
        presentationLink: quickMeetingFileLinks[0]?.url || undefined,
        presentationUrl: quickMeetingFileLinks[0]?.url || undefined,
        linkedRegulatoryStandardIds: quickMeetingLinkedStandards,
        attachedFiles: quickMeetingAttachedFiles,
        fileLinks: quickMeetingFileLinks,
        agendaItems: mappedAgendaItems,
        freeNotes: quickMeetingFreeNotes.trim() || undefined,
        generalConclusions: quickMeetingFreeNotes.trim() || undefined,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString()
      };

      if (onAddMeeting) {
        onAddMeeting(newMeeting);
      }

      // Se for organizador, navega opcionalmente para a aba reuniões
      if (quickMeetingRole === 'organizer' && onNavigateTab) {
        onNavigateTab('meetings');
      }
    }

    // Resetar campos
    setQuickText('');
    setQuickReportReviewer('');
    setQuickMeetingFileLinks([]);
    setQuickMeetingAttachedFiles([]);
    setQuickMeetingLinkedStandards([]);
    setQuickMeetingParticipants([]);
    setQuickMeetingCallLink('');
    setQuickMeetingPautas([
      {
        id: 'pauta_init_1',
        title: 'Pauta Principal',
        linkedRegulatoryStandardIds: [],
        actionItems: []
      }
    ]);
    setQuickNotifyConfig({ enabled: false, leadDays: 1, recipientEmail: '' });
    setIsSavingQuick(false);
  };

  // ---------------------------------------------------------------------------
  // 3. FILTROS RÁPIDOS, RESUMO DA AGENDA E LISTA PRINCIPAL
  // ---------------------------------------------------------------------------
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | ActivityType>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | Priority>('all');
  const [boardProjectFilter, setBoardProjectFilter] = useState<string>('Todos');
  const [quickFilterTab, setQuickFilterTab] = useState<'open' | 'week' | 'month' | 'pending' | 'completed'>('open');

  useEffect(() => {
    if (initialQuickFilter) {
      setQuickFilterTab(initialQuickFilter);
      onConsumeInitialQuickFilter?.();
    }
  }, [initialQuickFilter, onConsumeInitialQuickFilter]);

  const dateBoundaries = useMemo(() => {
    const now = new Date();
    const toLocalISO = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const today = toLocalISO(now);
    const monthPrefix = today.slice(0, 7);
    const weekStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay());
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekStart.getDate() + 6);
    return {
      today,
      monthPrefix,
      weekStartStr: toLocalISO(weekStart),
      weekEndStr: toLocalISO(weekEnd)
    };
  }, []);

  const getTaskDateForFilter = (t: Task): string => {
    const candidates = [t.completionDate, t.plannedStartDate, t.requestDate, t.completedAt ? t.completedAt.slice(0, 10) : ''];
    for (const c of candidates) {
      if (c && /^\d{4}-\d{2}-\d{2}/.test(c)) return c.slice(0, 10);
    }
    return '';
  };

  const matchesSelectedGroup = (t: Task) => {
    if (selectedGroupId === 'all') return true;
    const grp = groups.find(g => g.id === selectedGroupId);
    if (!grp) return true;
    const grpNameLower = (grp.name || '').trim().toLowerCase();
    const taskGroupLower = (t.group || '').trim().toLowerCase();
    const matchId = Boolean(t.groupId && t.groupId === grp.id);
    const matchName = Boolean(taskGroupLower && taskGroupLower === grpNameLower);

    if (taskGroupLower && !matchName && !matchId) return false;
    if (!taskGroupLower && !t.groupId) {
      const matchProject = Boolean(
        grp.projectName &&
        grp.projectName.trim().toLowerCase() !== 'geral' &&
        t.project === grp.projectName
      );
      return matchProject;
    }
    return matchName || matchId;
  };

  const boardProjectOptions = useMemo(() => {
    const names = new Set<string>();
    projects.forEach(p => { if (p.name) names.add(p.name); });
    tasks.forEach(t => { if (!t.deleted && t.project) names.add(t.project); });
    return Array.from(names).sort();
  }, [projects, tasks]);

  // Resumo da agenda (lateral esquerda) e contadores das abas de filtro rápido
  const agendaQuickStats = useMemo(() => {
    const nonDeleted = tasks.filter(t => !t.deleted);
    const inGroup = nonDeleted.filter(matchesSelectedGroup);

    const isOpenItem = (t: Task) => t.status !== 'Concluída' && t.status !== 'Não Aplicável';
    const isCriticalOrOverdue = (t: Task) =>
      isOpenItem(t) &&
      (Boolean(t.isCritical) ||
        t.priority === 'Urgente' ||
        Boolean(t.completionDate && t.completionDate.slice(0, 10) < dateBoundaries.today));
    const isThisWeek = (t: Task) => {
      if (!isOpenItem(t)) return false;
      const d = getTaskDateForFilter(t);
      return Boolean(d && d >= dateBoundaries.weekStartStr && d <= dateBoundaries.weekEndStr);
    };
    const isThisMonth = (t: Task) => {
      if (!isOpenItem(t)) return false;
      const d = getTaskDateForFilter(t);
      const req = (t.requestDate || '').slice(0, 10);
      return d.startsWith(dateBoundaries.monthPrefix) || req.startsWith(dateBoundaries.monthPrefix);
    };

    // Resumo geral da agenda do usuário (mês, semana, críticas)
    const monthAllTotal = nonDeleted.filter(t => {
      if (t.status === 'Não Aplicável') return false;
      const d = getTaskDateForFilter(t);
      const req = (t.requestDate || '').slice(0, 10);
      return d.startsWith(dateBoundaries.monthPrefix) || req.startsWith(dateBoundaries.monthPrefix);
    }).length;
    const weekOpenTotal = nonDeleted.filter(isThisWeek).length;
    const criticalTotal = nonDeleted.filter(isCriticalOrOverdue).length;

    // Contadores para os filtros rápidos dentro do grupo ativo
    const groupOpen = inGroup.filter(isOpenItem).length;
    const groupWeek = inGroup.filter(isThisWeek).length;
    const groupMonth = inGroup.filter(isThisMonth).length;
    const groupPending = inGroup.filter(isCriticalOrOverdue).length;
    const groupCompleted = inGroup.filter(t => t.status === 'Concluída').length;

    return {
      monthAllTotal,
      weekOpenTotal,
      criticalTotal,
      groupOpen,
      groupWeek,
      groupMonth,
      groupPending,
      groupCompleted
    };
  }, [tasks, selectedGroupId, groups, dateBoundaries]);

  // Lista filtrada conforme aba rápida (Abertas | Esta semana | Este mês | Pendências | Finalizadas)
  const openTasks = useMemo(() => {
    return tasks.filter(t => {
      if (t.deleted) return false;
      if (!matchesSelectedGroup(t)) return false;

      const isDone = t.status === 'Concluída';
      const isNA = t.status === 'Não Aplicável';

      // Separação limpa entre pendentes/abertas e finalizadas (sem misturar)
      if (quickFilterTab === 'completed') {
        if (!isDone) return false;
      } else {
        if (isDone || isNA) return false;
        if (quickFilterTab === 'week') {
          const d = getTaskDateForFilter(t);
          if (!d || d < dateBoundaries.weekStartStr || d > dateBoundaries.weekEndStr) return false;
        } else if (quickFilterTab === 'month') {
          const d = getTaskDateForFilter(t);
          const req = (t.requestDate || '').slice(0, 10);
          if (!d.startsWith(dateBoundaries.monthPrefix) && !req.startsWith(dateBoundaries.monthPrefix)) return false;
        } else if (quickFilterTab === 'pending') {
          const isOverdue = Boolean(t.completionDate && t.completionDate.slice(0, 10) < dateBoundaries.today);
          if (!t.isCritical && t.priority !== 'Urgente' && !isOverdue) return false;
        }
      }

      // Filtro de Projeto
      if (boardProjectFilter !== 'Todos') {
        if ((t.project || 'Geral') !== boardProjectFilter) return false;
      }

      // Filtro de Busca
      if (searchTerm) {
        const term = searchTerm.toLowerCase();
        const match =
          t.activity.toLowerCase().includes(term) ||
          t.description?.toLowerCase().includes(term) ||
          t.project?.toLowerCase().includes(term) ||
          t.group?.toLowerCase().includes(term) ||
          t.projectLead?.toLowerCase().includes(term);
        if (!match) return false;
      }

      // Filtro de Tipo
      if (typeFilter !== 'all') {
        const currentType = t.activityType || (t.isReport ? 'report' : 'general');
        if (currentType !== typeFilter) return false;
      }

      // Filtro de Prioridade
      if (priorityFilter !== 'all') {
        const currentPriority = t.priority || 'Sem prioridade';
        if (currentPriority !== priorityFilter) return false;
      }

      return true;
    }).sort((a, b) => {
      if (quickFilterTab === 'completed') {
        const timeA = new Date(a.completedAt || a.completionDate || 0).getTime();
        const timeB = new Date(b.completedAt || b.completionDate || 0).getTime();
        return timeB - timeA;
      }

      // Críticas/atrasadas primeiro, depois por prioridade e prazo mais próximo
      const critA = a.isCritical || a.priority === 'Urgente' ? 0 : 1;
      const critB = b.isCritical || b.priority === 'Urgente' ? 0 : 1;
      if (critA !== critB) return critA - critB;

      const priorityWeight: Record<Priority, number> = {
        'Alta': 1,
        'Urgente': 1,
        'Média': 2,
        'Baixa': 3,
        'Sem prioridade': 4
      };

      const pA = priorityWeight[a.priority || 'Sem prioridade'] || 4;
      const pB = priorityWeight[b.priority || 'Sem prioridade'] || 4;
      if (pA !== pB) return pA - pB;

      if (a.completionDate && b.completionDate) {
        return new Date(a.completionDate).getTime() - new Date(b.completionDate).getTime();
      }
      if (a.completionDate && !b.completionDate) return -1;
      if (!a.completionDate && b.completionDate) return 1;

      return 0;
    });
  }, [tasks, selectedGroupId, groups, searchTerm, typeFilter, priorityFilter, boardProjectFilter, quickFilterTab, dateBoundaries]);

  // Contagem de abertas por grupo
  const openCountByGroup = useMemo(() => {
    const map: Record<string, number> = {};
    tasks.forEach(t => {
      if (t.deleted || t.status === 'Concluída') return;
      const taskGroupLower = (t.group || '').trim().toLowerCase();
      if (t.groupId) {
        map[t.groupId] = (map[t.groupId] || 0) + 1;
      } else if (taskGroupLower) {
        const found = groups.find(g => (g.name || '').trim().toLowerCase() === taskGroupLower);
        if (found) {
          map[found.id] = (map[found.id] || 0) + 1;
        }
      }
    });
    return map;
  }, [tasks, groups]);

  // Total de abertas
  const totalOpenCount = useMemo(() => {
    return tasks.filter(t => !t.deleted && t.status !== 'Concluída').length;
  }, [tasks]);

  // Modal de Conclusão de Atividade (7 dias vs imediato)
  const [completingTask, setCompletingTask] = useState<Task | null>(null);

  // ---------------------------------------------------------------------------
  // 4. CONCLUSÃO DE ATIVIDADES
  // ---------------------------------------------------------------------------
  const handleToggleComplete = (task: Task) => {
    // Se já estiver concluída, clicar no checkbox reabre a atividade diretamente
    if (task.status === 'Concluída') {
      const now = new Date();
      const dateStr = now.toLocaleDateString('pt-BR');
      const updatedTask: Task = {
        ...task,
        status: 'Em Andamento',
        progress: 50,
        showInActivitiesUntil: undefined,
        completionDisplayChoice: undefined,
        updates: [
          {
            id: `note_${Date.now()}_${Math.random()}`,
            date: now.toISOString(),
            user: currentUser || 'Usuário',
            note: `Atividade reaberta em ${dateStr}.`
          },
          ...(task.updates || [])
        ]
      };
      onSaveTask(updatedTask);
      return;
    }

    // Se estiver em aberto, apresenta o modal de escolha de exibição (7 dias vs imediato)
    setCompletingTask(task);
  };

  const handleConfirmCompletion = (
    choice: 'keep_7_days' | 'hide_immediately',
    completionNote?: string
  ) => {
    if (!completingTask) return;
    const now = new Date();
    const dateStr = now.toLocaleDateString('pt-BR');
    const todayStr = now.toISOString().split('T')[0];

    const displayUntil = choice === 'keep_7_days'
      ? new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString()
      : undefined;

    const baseNoteText = choice === 'keep_7_days'
      ? `Atividade concluída em ${dateStr}. Mantida visível na lista por 7 dias.`
      : `Atividade concluída em ${dateStr}. Movida para o histórico imediatamente.`;

    const trimmedCompletionNote = completionNote?.trim();
    const noteText = trimmedCompletionNote
      ? `${baseNoteText}\n\nNota de conclusão:\n${trimmedCompletionNote}`
      : baseNoteText;

    if (completingTask.isCritical) {
      cancelCriticalAlert(completingTask.id);
    }

    const updatedTask: Task = {
      ...completingTask,
      status: 'Concluída',
      progress: 100,
      actualStartDate: completingTask.actualStartDate || todayStr,
      completionDate: completingTask.completionDate || todayStr,
      completedAt: now.toISOString(),
      showInActivitiesUntil: displayUntil,
      completionDisplayChoice: choice,
      criticalAlertStatus: completingTask.isCritical ? 'cancelado' : completingTask.criticalAlertStatus,
      updates: [
        {
          id: `note_${Date.now()}_${Math.random()}`,
          date: now.toISOString(),
          user: currentUser || 'Usuário',
          note: noteText
        },
        ...(completingTask.updates || [])
      ]
    };

    onSaveTask(updatedTask);
    setCompletingTask(null);
  };

  // ---------------------------------------------------------------------------
  // 5. EDIÇÃO INLINE RÁPIDA (Prazo, Prioridade, Contribuição, Título)
  // ---------------------------------------------------------------------------
  // Menu de Prazo inline
  const [activeDeadlineTaskId, setActiveDeadlineTaskId] = useState<string | null>(null);
  const [tempDeadlineValue, setTempDeadlineValue] = useState<string>('');

  // Menu de Prioridade inline
  const [activePriorityTaskId, setActivePriorityTaskId] = useState<string | null>(null);

  // Edição inline de Título
  const [editingTitleTaskId, setEditingTitleTaskId] = useState<string | null>(null);
  const [tempTitleValue, setTempTitleValue] = useState<string>('');

  // 3-dots Menu da linha
  const [activeRowMenuTaskId, setActiveRowMenuTaskId] = useState<string | null>(null);

  // Modal de Notas de Atualização
  const [notesModalTask, setNotesModalTask] = useState<Task | null>(null);

  // Modal de Alerta Crítico (Item 1)
  const [isCriticalModalOpen, setIsCriticalModalOpen] = useState(false);
  const [selectedTaskForCritical, setSelectedTaskForCritical] = useState<Task | null>(null);

  const handleSaveCriticalAlert = async (config: {
    isCritical: boolean;
    leadDays: number;
    recipientEmail: string;
    recipientName: string;
  }) => {
    if (!selectedTaskForCritical) return;
    const scheduledDate = selectedTaskForCritical.completionDate 
      ? calculateAlertDate(selectedTaskForCritical.completionDate, config.leadDays) || undefined
      : undefined;

    const updated: Task = {
      ...selectedTaskForCritical,
      isCritical: config.isCritical,
      criticalAlertLeadDays: config.leadDays,
      criticalAlertRecipientEmail: config.recipientEmail,
      criticalAlertRecipientName: config.recipientName,
      criticalAlertScheduledFor: scheduledDate,
      criticalAlertStatus: 'agendado',
      criticalAlertError: undefined
    };

    onSaveTask(updated);

    if (selectedTaskForCritical.completionDate) {
      await sendCriticalActivityAlert({
        activityId: selectedTaskForCritical.id,
        activityTitle: selectedTaskForCritical.activity,
        projectName: selectedTaskForCritical.project || 'Atividades',
        dueDate: selectedTaskForCritical.completionDate,
        leadDays: config.leadDays,
        recipientEmail: config.recipientEmail,
        recipientName: config.recipientName,
        sender: 'brunadias@ctvacinas.org',
        isTask: true
      });
    }

    setIsCriticalModalOpen(false);
    setSelectedTaskForCritical(null);
  };

  const handleRemoveCriticalAlert = async () => {
    if (!selectedTaskForCritical) return;
    await cancelCriticalAlert(selectedTaskForCritical.id);
    const updated: Task = {
      ...selectedTaskForCritical,
      isCritical: false,
      criticalAlertStatus: 'cancelado'
    };
    onSaveTask(updated);
    setIsCriticalModalOpen(false);
    setSelectedTaskForCritical(null);
  };

  // Fechar menus ao clicar fora
  useEffect(() => {
    const handleOutside = () => {
      setActivePriorityTaskId(null);
      setActiveRowMenuTaskId(null);
      setActiveGroupMenuId(null);
    };
    window.addEventListener('click', handleOutside);
    return () => window.removeEventListener('click', handleOutside);
  }, []);

  // Alterar Prazo
  const handleSaveDeadline = (task: Task, newDate: string) => {
    const oldDeadline = task.completionDate;
    const historyEntry = {
      id: `dl_${Date.now()}`,
      previousDate: oldDeadline || 'Sem prazo',
      newDate: newDate || 'Sem prazo',
      previousDeadline: oldDeadline || 'Sem prazo',
      newDeadline: newDate || 'Sem prazo',
      changedBy: currentUser || 'Usuário',
      changedAt: new Date().toISOString(),
      reason: 'Alteração rápida de prazo na linha'
    };

    const scheduledDate = (task.isCritical && newDate)
      ? calculateAlertDate(newDate, task.criticalAlertLeadDays || 2) || undefined
      : (newDate ? task.criticalAlertScheduledFor : undefined);

    const updated: Task = {
      ...task,
      completionDate: newDate,
      criticalAlertScheduledFor: scheduledDate,
      deadlineHistory: [historyEntry, ...(task.deadlineHistory || [])]
    };

    if (task.isCritical && newDate && task.criticalAlertRecipientEmail) {
      sendCriticalActivityAlert({
        activityId: task.id,
        activityTitle: task.activity,
        projectName: task.project || 'Atividades',
        dueDate: newDate,
        leadDays: task.criticalAlertLeadDays || 2,
        recipientEmail: task.criticalAlertRecipientEmail,
        recipientName: task.criticalAlertRecipientName || '',
        sender: 'brunadias@ctvacinas.org',
        isTask: true
      });
    }

    onSaveTask(updated);
    setActiveDeadlineTaskId(null);
  };

  // Alterar Prioridade
  const handleSavePriority = (task: Task, newPriority: Priority) => {
    const updated: Task = {
      ...task,
      priority: newPriority
    };
    onSaveTask(updated);
    setActivePriorityTaskId(null);
  };

  // Alterar Contribuição Regulatória
  const handleToggleRegulatory = (task: Task) => {
    const current = Boolean(task.isRegulatoryContribution || task.generatesRegulatoryContent);
    const updated: Task = {
      ...task,
      isRegulatoryContribution: !current,
      generatesRegulatoryContent: !current,
      regulatoryStatus: !current ? 'pending' : undefined
    };
    onSaveTask(updated);
  };

  // Salvar Título inline
  const handleSaveInlineTitle = (task: Task) => {
    if (!tempTitleValue.trim()) {
      setEditingTitleTaskId(null);
      return;
    }
    const updated: Task = {
      ...task,
      activity: tempTitleValue.trim()
    };
    onSaveTask(updated);
    setEditingTitleTaskId(null);
  };

  // ---------------------------------------------------------------------------
  // 6. MENU SUPERIOR DIREITO (Histórico, Importação, Impressão, Exportação)
  // ---------------------------------------------------------------------------
  const [isHeaderMenuOpen, setIsHeaderMenuOpen] = useState(false);
  const [isRetroactiveImportOpen, setIsRetroactiveImportOpen] = useState(false);
  const [isHistoryDrawerOpen, setIsHistoryDrawerOpen] = useState(false);

  // Atividades concluídas para o histórico
  const completedTasks = useMemo(() => {
    return tasks.filter(t => {
      if (t.deleted) return false;
      if (t.status !== 'Concluída') return false;

      if (selectedGroupId !== 'all') {
        const grp = groups.find(g => g.id === selectedGroupId);
        if (grp) {
          const grpNameLower = (grp.name || '').trim().toLowerCase();
          const taskGroupLower = (t.group || '').trim().toLowerCase();
          const matchId = Boolean(t.groupId && t.groupId === grp.id);
          const matchName = Boolean(taskGroupLower && taskGroupLower === grpNameLower);

          if (taskGroupLower && !matchName && !matchId) return false;
          if (!taskGroupLower && !t.groupId) {
            const matchProject = Boolean(grp.projectName && grp.projectName.trim().toLowerCase() !== 'geral' && t.project === grp.projectName);
            if (!matchProject) return false;
          } else if (!matchName && !matchId) {
            return false;
          }
        }
      }
      return true;
    }).sort((a, b) => {
      const dateA = a.completionDate ? new Date(a.completionDate).getTime() : 0;
      const dateB = b.completionDate ? new Date(b.completionDate).getTime() : 0;
      return dateB - dateA;
    });
  }, [tasks, selectedGroupId, groups]);

  // Exportar histórico para Excel
  const handleExportHistory = () => {
    const tasksToExport = completedTasks.length > 0 ? completedTasks : tasks.filter(t => !t.deleted);
    const exportData = tasksToExport.map(t => ({
      'ID': t.id,
      'Título': t.activity,
      'Tipo': t.activityType || (t.isReport ? 'Relatório' : 'Atividade'),
      'Grupo': t.group || 'Geral',
      'Projeto': t.project || 'Geral',
      'Status': t.status,
      'Prioridade': t.priority || 'Sem prioridade',
      'Prazo': t.completionDate || 'Sem prazo',
      'Responsável': t.projectLead,
      'Contribuição Regulatória': (t.isRegulatoryContribution || t.generatesRegulatoryContent) ? 'Sim' : 'Não',
      'Total de Notas': t.updates?.length || 0
    }));

    const ws = XLSX.utils.json_to_sheet(exportData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Histórico');
    XLSX.writeFile(wb, `Historico_Atividades_${new Date().toISOString().split('T')[0]}.xlsx`);
    setIsHeaderMenuOpen(false);
  };

  // Imprimir Histórico
  const handlePrintHistory = (filterBySelectedGroup: boolean) => {
    setIsHeaderMenuOpen(false);
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    const listToPrint = filterBySelectedGroup ? completedTasks : tasks.filter(t => !t.deleted && t.status === 'Concluída');
    const groupTitle = filterBySelectedGroup ? (activeGroup?.name || 'Grupo Selecionado') : 'Todos os Grupos';

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Histórico de Atividades - CTVacinas</title>
          <style>
            body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; padding: 24px; color: #1e293b; }
            h1 { font-size: 20px; font-weight: 900; color: #0f172a; margin-bottom: 4px; text-transform: uppercase; }
            h2 { font-size: 14px; font-weight: 700; color: #0d9488; margin-bottom: 20px; }
            table { width: 100%; border-collapse: collapse; margin-top: 12px; font-size: 12px; }
            th { text-align: left; padding: 8px; border-bottom: 2px solid #cbd5e1; font-weight: 800; text-transform: uppercase; font-size: 10px; color: #64748b; }
            td { padding: 8px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }
            .badge { display: inline-block; padding: 2px 6px; border-radius: 4px; font-size: 9px; font-weight: 800; text-transform: uppercase; background: #f1f5f9; color: #475569; }
            .badge-done { background: #dcfce7; color: #15803d; }
            .badge-reg { background: #ccfbf1; color: #0f766e; }
            @media print { body { padding: 0; } }
          </style>
        </head>
        <body>
          <h1>CTVacinas — Relatório de Histórico</h1>
          <h2>${groupTitle} • Gerado em ${new Date().toLocaleDateString('pt-BR')} por ${currentUser}</h2>
          <table>
            <thead>
              <tr>
                <th>Atividade / Descrição</th>
                <th>Tipo</th>
                <th>Grupo / Projeto</th>
                <th>Responsável</th>
                <th>Prazo / Conclusão</th>
                <th>Regulatória</th>
              </tr>
            </thead>
            <tbody>
              ${listToPrint.map(t => `
                <tr>
                  <td><strong>${t.activity}</strong><br/><span style="color:#64748b;font-size:11px;">${t.description || ''}</span></td>
                  <td><span class="badge">${t.activityType || 'Geral'}</span></td>
                  <td>${t.group || 'Geral'}<br/><span style="color:#64748b;font-size:10px;">${t.project || ''}</span></td>
                  <td>${t.projectLead}</td>
                  <td>${t.completionDate ? formatDateBR(t.completionDate) : 'Sem data'}</td>
                  <td>${(t.isRegulatoryContribution || t.generatesRegulatoryContent) ? '<span class="badge badge-reg">Sim</span>' : 'Não'}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
          <script>
            window.onload = function() { window.print(); }
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  // Helper de cores de tipo
  const getTypeBadge = (type?: ActivityType, isReport?: boolean) => {
    const t = type || (isReport ? 'report' : 'general');
    switch (t) {
      case 'meeting':
        return { label: 'REUNIÃO', badgeClass: 'bg-blue-50 text-blue-700 border-blue-200', icon: <Users size={11} /> };
      case 'report':
        return { label: 'RELATÓRIO', badgeClass: 'bg-purple-50 text-purple-700 border-purple-200', icon: <FileText size={11} /> };
      case 'note':
        return { label: 'NOTA', badgeClass: 'bg-amber-50 text-amber-700 border-amber-200', icon: <StickyNote size={11} /> };
      case 'general':
      default:
        return { label: 'TAREFA', badgeClass: 'bg-teal-50 text-teal-800 border-teal-200', icon: <CheckCircle size={11} /> };
    }
  };

  // Helper de prioridades
  const getPriorityBadge = (p?: Priority) => {
    const priority = p || 'Sem prioridade';
    switch (priority) {
      case 'Alta':
      case 'Urgente':
        return { label: 'Alta', dot: 'bg-rose-500', text: 'text-rose-700', bg: 'bg-rose-50 border-rose-200' };
      case 'Média':
        return { label: 'Média', dot: 'bg-amber-500', text: 'text-amber-700', bg: 'bg-amber-50 border-amber-200' };
      case 'Baixa':
        return { label: 'Baixa', dot: 'bg-sky-500', text: 'text-sky-700', bg: 'bg-sky-50 border-sky-200' };
      case 'Sem prioridade':
      default:
        return { label: 'Sem prioridade', dot: 'bg-slate-300', text: 'text-slate-400', bg: 'bg-slate-100 border-slate-200' };
    }
  };

  const formatDateBR = (dateStr?: string) => {
    if (!dateStr) return 'Sem prazo';
    const parts = dateStr.split('-');
    if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
    return dateStr;
  };

  return (
    <div className="space-y-4">

      {/* MODAL DE IMPORTAÇÃO RETROATIVA */}
      <RetroactiveImportModal 
        isOpen={isRetroactiveImportOpen}
        onClose={() => setIsRetroactiveImportOpen(false)}
        groups={groups}
        projects={projects}
        defaultGroup={activeGroup?.name || groups[0]?.name}
        currentUser={currentUser}
        onImport={(importedTasks) => {
          if (onBatchImportTasks) {
            onBatchImportTasks(importedTasks);
          } else {
            importedTasks.forEach(t => onSaveTask(t));
          }
        }}
      />

      {/* MODAL DE NOTAS DE ATUALIZAÇÃO */}
      {notesModalTask && (
        <TaskNotesModal 
          isOpen={true}
          onClose={() => setNotesModalTask(null)}
          task={notesModalTask}
          currentUser={currentUser}
          onSaveTask={(updated: Task) => {
            onSaveTask(updated);
            setNotesModalTask(updated);
          }}
        />
      )}

      {/* MODAL DE ALERTA CRÍTICO (Item 1) */}
      {isCriticalModalOpen && selectedTaskForCritical && (
        <CriticalAlertModal
          isOpen={isCriticalModalOpen}
          onClose={() => {
            setIsCriticalModalOpen(false);
            setSelectedTaskForCritical(null);
          }}
          activityTitle={selectedTaskForCritical.activity}
          projectName={selectedTaskForCritical.project || 'Atividades'}
          dueDate={selectedTaskForCritical.completionDate}
          isCritical={selectedTaskForCritical.isCritical}
          initialLeadDays={selectedTaskForCritical.criticalAlertLeadDays}
          initialRecipientEmail={selectedTaskForCritical.criticalAlertRecipientEmail}
          initialRecipientName={selectedTaskForCritical.criticalAlertRecipientName}
          alertScheduledFor={selectedTaskForCritical.criticalAlertScheduledFor}
          alertSentAt={selectedTaskForCritical.criticalAlertSentAt}
          alertStatus={selectedTaskForCritical.criticalAlertStatus}
          alertError={selectedTaskForCritical.criticalAlertError}
          teamMembers={teamMembers}
          appUsers={appUsers}
          onSave={handleSaveCriticalAlert}
          onRemoveCritical={handleRemoveCriticalAlert}
        />
      )}

      {/* MODAL DE CRIAR NOVO GRUPO */}
      {isNewGroupModalOpen && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-100 w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95">
            <header className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div>
                <h3 className="text-sm font-black uppercase tracking-tight">Criar Novo Grupo</h3>
                <p className="text-[11px] text-slate-400">Organize suas atividades rápidas por setor ou frente</p>
              </div>
              <button 
                onClick={() => setIsNewGroupModalOpen(false)}
                className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white"
              >
                <X size={14} />
              </button>
            </header>

            <form onSubmit={handleCreateGroup} className="p-6 space-y-4">
              <div>
                <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">Nome do Grupo *</label>
                <input 
                  type="text"
                  required
                  placeholder="Ex: Farmacovigilância, Produção, CQ..."
                  value={newGroupName}
                  onChange={e => setNewGroupName(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>

              <div>
                <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">
                  Vínculo com Projeto (Opcional)
                </label>
                <select
                  value={newGroupProject}
                  onChange={e => setNewGroupProject(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none cursor-pointer"
                >
                  <option value="">Sem vínculo direto com projeto</option>
                  {projects.map(p => (
                    <option key={p.id} value={p.name}>{p.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[10px] font-black uppercase text-slate-500 block mb-2">Cor do Grupo</label>
                <div className="flex items-center gap-2">
                  {['#0d9488', '#2563eb', '#7c3aed', '#e11d48', '#d97706', '#059669', '#475569'].map(c => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setNewGroupColor(c)}
                      className={`w-7 h-7 rounded-full transition-transform ${newGroupColor === c ? 'scale-125 ring-2 ring-slate-800 ring-offset-2' : 'hover:scale-110'}`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsNewGroupModalOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-500 hover:text-slate-800"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-black uppercase tracking-wider transition shadow-sm"
                >
                  Salvar Grupo
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL DE RENOMEAR GRUPO */}
      {renamingGroup && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-100 w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95">
            <header className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div>
                <h3 className="text-sm font-black uppercase tracking-tight">Renomear Grupo</h3>
                <p className="text-[11px] text-slate-400">Atualiza o nome mantendo todos os registros e vínculos</p>
              </div>
              <button 
                type="button"
                onClick={() => setRenamingGroup(null)}
                className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white"
              >
                <X size={14} />
              </button>
            </header>

            <form onSubmit={handleSaveRenameGroup} className="p-6 space-y-4">
              <div>
                <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">Nome do Grupo *</label>
                <input 
                  type="text"
                  required
                  value={renameGroupName}
                  onChange={e => setRenameGroupName(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-teal-500"
                  autoFocus
                />
              </div>

              <div>
                <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">
                  Vínculo com Projeto (Opcional)
                </label>
                <select
                  value={renameGroupProject}
                  onChange={e => setRenameGroupProject(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-teal-500 cursor-pointer"
                >
                  <option value="">Nenhum vínculo (Geral)</option>
                  {projects.map(p => (
                    <option key={p.id} value={p.name}>{p.name}</option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setRenamingGroup(null)}
                  className="px-4 py-2 text-xs font-bold text-slate-500 hover:text-slate-800"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={!renameGroupName.trim()}
                  className="px-5 py-2 bg-teal-600 hover:bg-teal-700 disabled:opacity-40 text-white rounded-xl text-xs font-black uppercase tracking-wider transition shadow-sm"
                >
                  Salvar Alterações
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL DE CONFIRMAÇÃO DE EXCLUSÃO DE GRUPO */}
      {deletingGroup && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-100 w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95">
            <header className="px-6 py-4 bg-rose-600 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <AlertTriangle size={18} />
                <div>
                  <h3 className="text-sm font-black uppercase tracking-tight">Excluir Grupo</h3>
                  <p className="text-[11px] text-rose-100">{deletingGroup.name}</p>
                </div>
              </div>
              <button 
                type="button"
                onClick={() => setDeletingGroup(null)}
                className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white"
              >
                <X size={14} />
              </button>
            </header>

            <div className="p-6 space-y-4">
              {tasksInDeletingGroup.length === 0 ? (
                <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 text-xs text-slate-600 font-medium">
                  Este grupo não possui atividades associadas. Tem certeza de que deseja excluí-lo permanentemente?
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="p-3.5 bg-amber-50 rounded-2xl border border-amber-200 text-xs space-y-1">
                    <p className="font-black text-amber-900">
                      Atenção: Este grupo possui {tasksInDeletingGroup.length} atividade(s) associada(s).
                    </p>
                    <p className="text-amber-800 text-[11px] leading-relaxed">
                      Nenhuma atividade, histórico ou contribuição regulatória será excluída. Selecione o grupo de destino para transferir esses registros antes da exclusão:
                    </p>
                  </div>

                  <div>
                    <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">
                      Transferir atividades para o grupo: *
                    </label>
                    <select
                      value={transferTargetGroupId}
                      onChange={e => setTransferTargetGroupId(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-teal-500 cursor-pointer"
                    >
                      {groups.filter(g => g.id !== deletingGroup.id).map(g => (
                        <option key={g.id} value={g.id}>{g.name} {g.projectName ? `(${g.projectName})` : ''}</option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setDeletingGroup(null)}
                  className="px-4 py-2 text-xs font-bold text-slate-500 hover:text-slate-800"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDeleteGroup}
                  className="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-black uppercase tracking-wider transition shadow-sm"
                >
                  {tasksInDeletingGroup.length > 0 ? 'Transferir e Excluir' : 'Confirmar Exclusão'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE ESCOLHA DE CONCLUSÃO (7 DIAS VS IMEDIATO) */}
      {completingTask && (
        <TaskCompletionModal 
          isOpen={true}
          task={completingTask}
          onClose={() => setCompletingTask(null)}
          onConfirm={handleConfirmCompletion}
        />
      )}

      {/* DRAWER / MODAL DE HISTÓRICO CONCLUÍDO */}
      {isHistoryDrawerOpen && (
        <div className="fixed inset-0 z-[120] flex items-center justify-end bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white w-full max-w-2xl h-full shadow-2xl flex flex-col border-l border-slate-200 animate-in slide-in-from-right duration-200">
            <header className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <CheckCircle size={20} className="text-emerald-400" />
                <div>
                  <h3 className="text-sm font-black uppercase tracking-tight">Histórico de Concluídas</h3>
                  <p className="text-[11px] text-slate-400">
                    {completedTasks.length} registro(s) finalizado(s) em {activeGroup ? activeGroup.name : 'Todos os Grupos'}
                  </p>
                </div>
              </div>
              <button 
                onClick={() => setIsHistoryDrawerOpen(false)}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white"
              >
                <X size={16} />
              </button>
            </header>

            <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between shrink-0">
              <span className="text-xs font-bold text-slate-600">
                Visualizando registros concluídos
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handlePrintHistory(selectedGroupId !== 'all')}
                  className="px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-100 flex items-center gap-1.5 shadow-2xs"
                >
                  <Printer size={13} /> Imprimir
                </button>
                <button
                  type="button"
                  onClick={handleExportHistory}
                  className="px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-100 flex items-center gap-1.5 shadow-2xs"
                >
                  <Download size={13} /> Exportar Excel
                </button>
              </div>
            </div>

            <div className="p-6 overflow-y-auto custom-scrollbar flex-1 space-y-3">
              {completedTasks.map(t => {
                const typeInfo = getTypeBadge(t.activityType, t.isReport);
                return (
                  <div key={t.id} className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 hover:bg-white transition flex items-start justify-between gap-3 shadow-2xs">
                    <div className="space-y-1 flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className={`px-2 py-0.5 rounded-md text-[9px] font-black uppercase border flex items-center gap-1 ${typeInfo.badgeClass}`}>
                          {typeInfo.icon} {typeInfo.label}
                        </span>
                        <span className="text-[10px] font-bold text-slate-400">
                          {t.group || 'Geral'} • {t.project || 'Geral'}
                        </span>
                      </div>
                      <h4 className="text-xs font-bold text-slate-800 line-through opacity-80">{t.activity}</h4>
                      <p className="text-[10px] text-slate-500 font-semibold">
                        Finalizado por {t.projectLead} {t.completionDate ? `• Data: ${formatDateBR(t.completionDate)}` : ''}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onView(t)}
                        className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-600 hover:bg-teal-50 hover:text-teal-700 hover:border-teal-200 transition"
                        title="Visualizar atividade, descrição e notas"
                      >
                        <Eye size={14} />
                      </button>
                      {t.updates && t.updates.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setNotesModalTask(t)}
                          className="px-2 py-1 rounded-lg bg-teal-50 text-teal-700 text-[10px] font-bold border border-teal-200 flex items-center gap-1 hover:bg-teal-100"
                          title="Ver notas de atualização"
                        >
                          <MessageSquare size={11} /> {t.updates.length}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleToggleComplete(t)}
                        className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[10px] font-bold text-slate-600 hover:bg-slate-100"
                        title="Reabrir atividade"
                      >
                        Reabrir
                      </button>
                    </div>
                  </div>
                );
              })}

              {completedTasks.length === 0 && (
                <div className="py-16 text-center text-slate-400">
                  <CheckCircle size={36} className="mx-auto text-slate-300 mb-2" />
                  <p className="text-xs font-bold text-slate-600">Nenhuma atividade concluída neste grupo.</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          LAYOUT PRINCIPAL: LATERAL DE GRUPOS + ÁREA DE NOTAS RÁPIDAS (Imagem 3)
          ========================================================================= */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        
        {/* LATERAL INTERNA: RESUMO DA AGENDA + GRUPOS (Ordem 2 no Celular, Coluna 3 no Desktop) */}
        <div className="order-2 lg:order-1 lg:col-span-3 space-y-4">
          {/* RESUMO DA MINHA AGENDA (Mês | Semana | Críticas) */}
          <div className="bg-white rounded-3xl border border-slate-200/90 shadow-2xs p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <Layers size={15} className="text-teal-600 shrink-0" />
                <h3 className="text-xs font-bold text-slate-900 truncate">
                  Resumo da minha agenda
                </h3>
              </div>
              <span className="text-[11px] font-semibold text-slate-500 whitespace-nowrap">
                Este mês
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => {
                  setSelectedGroupId('all');
                  setQuickFilterTab('month');
                }}
                className={`p-2.5 rounded-2xl border text-center transition ${
                  quickFilterTab === 'month'
                    ? 'bg-emerald-50 border-emerald-300 ring-1 ring-emerald-200'
                    : 'bg-emerald-50/60 border-emerald-100 hover:border-emerald-200'
                }`}
                title="Filtrar atividades deste mês"
              >
                <div className="flex items-center justify-center gap-1 text-emerald-700">
                  <CheckCircle size={12} />
                  <span className="text-base font-bold tabular-nums leading-none">
                    {agendaQuickStats.monthAllTotal}
                  </span>
                </div>
                <span className="text-[10px] font-semibold text-emerald-700/80 block mt-1">
                  Mês
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSelectedGroupId('all');
                  setQuickFilterTab('week');
                }}
                className={`p-2.5 rounded-2xl border text-center transition ${
                  quickFilterTab === 'week'
                    ? 'bg-blue-50 border-blue-300 ring-1 ring-blue-200'
                    : 'bg-blue-50/60 border-blue-100 hover:border-blue-200'
                }`}
                title="Filtrar atividades desta semana"
              >
                <div className="flex items-center justify-center gap-1 text-blue-700">
                  <CalendarIcon size={12} />
                  <span className="text-base font-bold tabular-nums leading-none">
                    {agendaQuickStats.weekOpenTotal}
                  </span>
                </div>
                <span className="text-[10px] font-semibold text-blue-700/80 block mt-1">
                  Semana
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSelectedGroupId('all');
                  setQuickFilterTab('pending');
                }}
                className={`p-2.5 rounded-2xl border text-center transition ${
                  quickFilterTab === 'pending'
                    ? 'bg-rose-50 border-rose-300 ring-1 ring-rose-200'
                    : 'bg-rose-50/60 border-rose-100 hover:border-rose-200'
                }`}
                title="Filtrar pendências críticas ou atrasadas"
              >
                <div className="flex items-center justify-center gap-1 text-rose-700">
                  <AlertTriangle size={12} />
                  <span className="text-base font-bold tabular-nums leading-none">
                    {agendaQuickStats.criticalTotal}
                  </span>
                </div>
                <span className="text-[10px] font-semibold text-rose-700/80 block mt-1">
                  Críticas
                </span>
              </button>
            </div>
          </div>

          {/* GRUPOS DE ATIVIDADES */}
          <div className="bg-white rounded-3xl border border-slate-200/90 shadow-2xs p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Layers size={16} className="text-teal-600" />
              <h3 className="text-xs font-black uppercase text-slate-900 tracking-wider">
                Grupos de Atividades
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setIsNewGroupModalOpen(true)}
              className="p-1.5 rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-700 transition"
              title="Criar novo grupo"
            >
              <Plus size={14} />
            </button>
          </div>

          {/* Lista de Grupos */}
          <div className="space-y-1.5">
            {/* Opção Todos */}
            <button
              type="button"
              onClick={() => setSelectedGroupId('all')}
              className={`w-full p-2.5 rounded-2xl text-left transition flex items-center justify-between ${
                selectedGroupId === 'all'
                  ? 'bg-slate-900 text-white shadow-xs font-black'
                  : 'text-slate-600 hover:bg-slate-50 font-bold'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-2.5 h-2.5 rounded-full bg-slate-400 shrink-0" />
                <span className="text-xs truncate">Todos os Grupos</span>
              </div>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                selectedGroupId === 'all' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
              }`}>
                {totalOpenCount}
              </span>
            </button>

            {/* Grupos Individuais */}
            {groups.map(g => {
              const count = openCountByGroup[g.id] || 0;
              const isSelected = selectedGroupId === g.id;

              return (
                <div
                  key={g.id}
                  className={`w-full p-2.5 rounded-2xl text-left transition flex items-center justify-between group relative ${
                    isSelected
                      ? 'bg-teal-600 text-white shadow-xs font-black'
                      : 'text-slate-700 hover:bg-slate-50 font-bold'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedGroupId(g.id)}
                    className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                  >
                    <span 
                      className="w-2.5 h-2.5 rounded-full shrink-0" 
                      style={{ backgroundColor: g.color || '#0d9488' }} 
                    />
                    <div className="truncate">
                      <span className="text-xs block truncate">{g.name}</span>
                      {g.projectName && (
                        <span className={`text-[9px] block truncate ${
                          isSelected ? 'text-teal-100 font-semibold' : 'text-slate-400'
                        }`}>
                          {g.projectName}
                        </span>
                      )}
                    </div>
                  </button>

                  <div className="flex items-center gap-1 shrink-0 ml-1">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                      isSelected ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                    }`}>
                      {count}
                    </span>

                    {/* Menu de 3 pontos para opções do grupo */}
                    <div className="relative">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveGroupMenuId(activeGroupMenuId === g.id ? null : g.id);
                        }}
                        className={`p-1 rounded-lg transition ${
                          isSelected 
                            ? 'text-teal-100 hover:text-white hover:bg-teal-700/60' 
                            : 'text-slate-400 hover:text-slate-700 hover:bg-slate-200/60'
                        }`}
                        title="Opções do grupo (renomear, excluir)"
                      >
                        <MoreVertical size={13} />
                      </button>

                      {activeGroupMenuId === g.id && (
                        <div 
                          onClick={e => e.stopPropagation()}
                          className="absolute right-0 top-7 z-50 w-44 bg-white rounded-2xl shadow-xl border border-slate-200 py-1.5 text-xs animate-in fade-in zoom-in-95"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setActiveGroupMenuId(null);
                              handleOpenRenameGroup(g);
                            }}
                            className="w-full px-3.5 py-2 text-left hover:bg-slate-50 transition flex items-center gap-2 text-slate-700 font-bold"
                          >
                            <Edit2 size={13} className="text-teal-600" />
                            <span>Renomear grupo</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setActiveGroupMenuId(null);
                              handleOpenDeleteGroup(g);
                            }}
                            className="w-full px-3.5 py-2 text-left hover:bg-rose-50 transition flex items-center gap-2 text-rose-600 font-bold"
                          >
                            <Trash2 size={13} />
                            <span>Excluir grupo</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Botão de Rodapé da Lateral: Criar Grupo */}
          <button
            type="button"
            onClick={() => setIsNewGroupModalOpen(true)}
            className="w-full py-2.5 px-3 rounded-2xl border-2 border-dashed border-slate-200 text-slate-500 hover:border-teal-400 hover:text-teal-700 transition text-xs font-bold flex items-center justify-center gap-1.5"
          >
            <Plus size={14} /> Novo Grupo
          </button>
          </div>
        </div>

        {/* ÁREA PRINCIPAL: BLOCO DE NOTAS RÁPIDAS & REGISTROS EM ABERTO (Ordem 1 no Celular: Primeiro elemento visível) */}
        <div className="order-1 lg:order-2 lg:col-span-9 space-y-4">

          {/* SELETOR HORIZONTAL RÁPIDO DE GRUPOS NO CELULAR (Responsivo e ergonômico) */}
          <div className="lg:hidden flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
            <button
              type="button"
              onClick={() => setSelectedGroupId('all')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition flex items-center gap-1.5 shadow-2xs ${
                selectedGroupId === 'all'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-white border border-slate-200 text-slate-700'
              }`}
            >
              <span>Todos os Grupos</span>
              <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-white/20 text-current font-black">{totalOpenCount}</span>
            </button>
            {groups.map(g => (
              <button
                key={g.id}
                type="button"
                onClick={() => setSelectedGroupId(g.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition flex items-center gap-1.5 shadow-2xs ${
                  selectedGroupId === g.id
                    ? 'bg-teal-600 text-white shadow-xs'
                    : 'bg-white border border-slate-200 text-slate-700'
                }`}
              >
                <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: g.color || '#0d9488' }} />
                <span>{g.name}</span>
                <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-white/20 text-current font-black">{openCountByGroup[g.id] || 0}</span>
              </button>
            ))}
          </div>
          
          {/* BARRA SUPERIOR: TÍTULO, GRUPO ATIVO, HISTÓRICO & MENU 3 PONTOS */}
          <div className="bg-white rounded-3xl border border-slate-200/90 shadow-2xs p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-black text-slate-900 uppercase tracking-tight">
                  Atividades
                </h2>
                <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                  quickFilterTab === 'completed'
                    ? 'bg-emerald-100 text-emerald-800'
                    : quickFilterTab === 'pending'
                      ? 'bg-rose-100 text-rose-800'
                      : 'bg-teal-100 text-teal-800'
                }`}>
                  {quickFilterTab === 'completed'
                    ? `${openTasks.length} Finalizadas`
                    : quickFilterTab === 'pending'
                      ? `${openTasks.length} Pendências`
                      : `${agendaQuickStats.groupOpen} Abertas`}
                </span>
              </div>
              <p className="text-xs text-slate-500 font-semibold mt-0.5">
                Grupo ativo: <strong className="text-slate-800">{activeGroup ? activeGroup.name : 'Todos os Grupos'}</strong>
                {activeGroup?.projectName && ` • Projeto: ${activeGroup.projectName}`}
              </p>
            </div>

            {/* Ações do canto superior direito (Histórico + Menu de 3 Pontos como na Imagem 3) */}
            <div className="flex items-center gap-2 relative self-end sm:self-center">
              <button
                type="button"
                onClick={() => setIsHistoryDrawerOpen(true)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-black uppercase tracking-wider transition flex items-center gap-1.5 shadow-2xs"
              >
                <Clock size={14} /> Histórico
              </button>

              {/* Botão de 3 pontos discretos */}
              <div className="relative">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsHeaderMenuOpen(!isHeaderMenuOpen);
                  }}
                  className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center transition shadow-2xs"
                  title="Mais opções e importação"
                >
                  <MoreVertical size={16} />
                </button>

                {/* Dropdown do Menu de 3 Pontos */}
                {isHeaderMenuOpen && (
                  <div 
                    onClick={e => e.stopPropagation()}
                    className="absolute right-0 top-11 z-50 w-64 bg-white rounded-2xl shadow-xl border border-slate-100 py-2 animate-in fade-in zoom-in-95 text-xs font-bold text-slate-700"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setIsHeaderMenuOpen(false);
                        setIsRetroactiveImportOpen(true);
                      }}
                      className="w-full px-4 py-2.5 text-left hover:bg-teal-50 hover:text-teal-800 transition flex items-center gap-2.5"
                    >
                      <Upload size={14} className="text-teal-600" />
                      <span>Importar por texto ou planilha</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handlePrintHistory(true)}
                      className="w-full px-4 py-2 text-left hover:bg-slate-50 transition flex items-center gap-2.5"
                    >
                      <Printer size={14} className="text-slate-500" />
                      <span>Imprimir histórico do grupo</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handlePrintHistory(false)}
                      className="w-full px-4 py-2 text-left hover:bg-slate-50 transition flex items-center gap-2.5"
                    >
                      <Printer size={14} className="text-slate-500" />
                      <span>Imprimir histórico completo</span>
                    </button>

                    <div className="my-1 border-t border-slate-100" />

                    <button
                      type="button"
                      onClick={handleExportHistory}
                      className="w-full px-4 py-2 text-left hover:bg-slate-50 transition flex items-center gap-2.5 text-slate-700"
                    >
                      <Download size={14} className="text-slate-500" />
                      <span>Exportar histórico (Excel)</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* CAIXA DE CRIAÇÃO RÁPIDA (Bloco de Notas Rápidas — Imagem 3) */}
          <div className="bg-white rounded-3xl border border-slate-200/90 shadow-2xs p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Sparkles size={13} className="text-teal-600" />
                Registrar no Bloco de Notas Rápidas
              </span>

              {activeGroup && (
                <span 
                  className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold text-white"
                  style={{ backgroundColor: activeGroup.color || '#0d9488' }}
                >
                  {activeGroup.name}
                </span>
              )}
            </div>

            {/* Input de Texto Rápido */}
            <form onSubmit={handleQuickSave} className="space-y-3">
              <textarea
                value={quickText}
                onChange={e => setQuickText(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter') {
                    if (e.ctrlKey || e.metaKey) {
                      // Ctrl + Enter: insert newline without saving
                      e.preventDefault();
                      const target = e.currentTarget;
                      const start = target.selectionStart;
                      const end = target.selectionEnd;
                      const newText = quickText.substring(0, start) + '\n' + quickText.substring(end);
                      setQuickText(newText);
                    } else if (!e.shiftKey) {
                      // Enter alone: save immediately
                      e.preventDefault();
                      handleQuickSave();
                    }
                  }
                }}
                rows={2}
                placeholder={`O que precisa ser feito ou registrado em ${activeGroup ? activeGroup.name : 'Geral'}? Enter para salvar imediatamente • Ctrl+Enter para nova linha...`}
                className="w-full p-3 bg-slate-50 border border-slate-200 rounded-2xl text-xs font-semibold text-slate-800 placeholder:text-slate-400 outline-none focus:ring-2 focus:ring-teal-500 resize-none transition"
              />

              {/* Opções contextuais para Relatório */}
              {quickType === 'report' && (
                <div className="p-3 bg-purple-50/70 rounded-2xl border border-purple-200/80 flex flex-wrap items-center gap-3 text-xs animate-in fade-in">
                  <div className="flex items-center gap-1.5 text-purple-900 font-bold">
                    <UserCheck size={14} className="text-purple-600 shrink-0" />
                    <span>Com quem está o relatório?</span>
                  </div>

                  <div className="flex-1 min-w-[200px] flex items-center gap-2">
                    <select
                      value={quickReportReviewer}
                      onChange={e => setQuickReportReviewer(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-white border border-purple-200 rounded-xl font-bold text-purple-950 outline-none text-xs"
                    >
                      <option value="">Selecione quem está com o relatório...</option>
                      {teamMembers.map(m => (
                        <option key={m.id || m.name} value={m.name}>{m.name}</option>
                      ))}
                    </select>
                  </div>

                  <label className="flex items-center gap-1.5 font-bold text-purple-900 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={quickReportInReview}
                      onChange={e => setQuickReportInReview(e.target.checked)}
                      className="rounded text-purple-600 focus:ring-purple-500"
                    />
                    <span>Está em revisão por alguém</span>
                  </label>
                </div>
              )}

              {/* Indicação amigável quando o tipo Reunião está ativo */}
              {quickType === 'meeting' && (
                <div className="p-3 bg-purple-50/70 rounded-2xl border border-purple-200/80 flex flex-wrap items-center justify-between gap-3 text-xs animate-in fade-in">
                  <div className="flex items-center gap-2 text-purple-900 font-bold">
                    <CalendarIcon size={14} className="text-purple-600 shrink-0" />
                    <span>Janela de Nova Reunião simplificada disponível</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setQuickMeetingTitle(quickText.trim());
                      setIsSimpleMeetingModalOpen(true);
                    }}
                    className="px-3.5 py-1.5 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold transition shadow-2xs flex items-center gap-1.5"
                  >
                    <CalendarIcon size={12} /> Abrir Janela da Reunião
                  </button>
                </div>
              )}

              {/* Barra de Seleção de Tipo + Botão Salvar */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
                  <span className="text-[10px] font-black uppercase text-slate-400 mr-1">Tipo:</span>

                  <button
                    type="button"
                    onClick={() => setQuickType('note')}
                    className={`px-3 py-1.5 rounded-xl border transition flex items-center gap-1.5 ${
                      quickType === 'note'
                        ? 'bg-amber-500 text-white border-amber-500 shadow-2xs font-black'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <StickyNote size={12} /> Nota
                  </button>

                  <button
                    type="button"
                    onClick={() => setQuickType('general')}
                    className={`px-3 py-1.5 rounded-xl border transition flex items-center gap-1.5 ${
                      quickType === 'general'
                        ? 'bg-teal-600 text-white border-teal-600 shadow-2xs font-black'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <CheckCircle size={12} /> Tarefa
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setQuickType('meeting');
                      setQuickMeetingTitle(quickText.trim());
                      setIsSimpleMeetingModalOpen(true);
                    }}
                    className={`px-3 py-1.5 rounded-xl border transition flex items-center gap-1.5 ${
                      quickType === 'meeting'
                        ? 'bg-purple-600 text-white border-purple-600 shadow-2xs font-black'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <CalendarIcon size={12} className={quickType === 'meeting' ? 'text-white' : 'text-purple-600'} /> Reunião
                  </button>

                  <button
                    type="button"
                    onClick={() => setQuickType('report')}
                    className={`px-3 py-1.5 rounded-xl border transition flex items-center gap-1.5 ${
                      quickType === 'report'
                        ? 'bg-purple-600 text-white border-purple-600 shadow-2xs font-black'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <FileText size={12} /> Relatório
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setNotificationModalTarget({ mode: 'quick' })}
                    title={
                      quickNotifyConfig.enabled
                        ? `Notificação configurada (${quickNotifyConfig.leadDays}d antes) para ${quickNotifyConfig.recipientEmail || profileOwnerEmail}. Clique para editar.`
                        : 'Configurar notificação por e-mail (antecedência e destinatário)'
                    }
                    className={`px-3 py-2 rounded-xl border text-xs font-bold transition flex items-center gap-1.5 ${
                      quickNotifyConfig.enabled
                        ? 'bg-amber-50 border-amber-300 text-amber-700 shadow-2xs'
                        : 'bg-white border-slate-200 text-slate-500 hover:bg-amber-50/60 hover:text-amber-700 hover:border-amber-200'
                    }`}
                  >
                    {quickNotifyConfig.enabled ? <BellRing size={14} className="text-amber-600" /> : <Bell size={14} />}
                    <span className="hidden sm:inline">
                      {quickNotifyConfig.enabled
                        ? `Notificar (${quickNotifyConfig.leadDays === 0 ? 'no dia' : `${quickNotifyConfig.leadDays}d`})`
                        : 'Notificar'}
                    </span>
                  </button>

                  <button
                    type="submit"
                    disabled={!quickText.trim() || isSavingQuick}
                    className="px-5 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white rounded-xl text-xs font-black uppercase tracking-wider transition shadow-sm flex items-center gap-1.5"
                  >
                    <Plus size={14} /> Salvar Imediatamente
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between text-[10px] text-slate-400 px-1 pt-0.5">
                <span>
                  Atalhos: <strong className="text-slate-700 font-bold">Enter</strong> salva imediatamente • <strong className="text-slate-700 font-bold">Ctrl + Enter</strong> insere nova linha
                </span>
                <span>
                  Autor: <strong>{currentUser !== 'Todos' ? currentUser : 'Usuário'}</strong>
                </span>
              </div>
            </form>
          </div>

          {/* BARRA DE FILTROS RÁPIDOS (Abertas | Esta semana | Este mês | Pendências | Finalizadas) + PESQUISA */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-3 shadow-2xs space-y-2.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              {/* Abas de filtro rápido */}
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setQuickFilterTab('open')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition whitespace-nowrap tabular-nums ${
                    quickFilterTab === 'open'
                      ? 'bg-teal-600 text-white shadow-2xs'
                      : 'bg-slate-50 text-slate-600 hover:bg-slate-100 border border-slate-200/80'
                  }`}
                >
                  Abertas ({agendaQuickStats.groupOpen})
                </button>
                <button
                  type="button"
                  onClick={() => setQuickFilterTab('week')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition whitespace-nowrap tabular-nums ${
                    quickFilterTab === 'week'
                      ? 'bg-teal-600 text-white shadow-2xs'
                      : 'bg-slate-50 text-slate-600 hover:bg-slate-100 border border-slate-200/80'
                  }`}
                >
                  Esta semana ({agendaQuickStats.groupWeek})
                </button>
                <button
                  type="button"
                  onClick={() => setQuickFilterTab('month')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition whitespace-nowrap tabular-nums ${
                    quickFilterTab === 'month'
                      ? 'bg-teal-600 text-white shadow-2xs'
                      : 'bg-slate-50 text-slate-600 hover:bg-slate-100 border border-slate-200/80'
                  }`}
                >
                  Este mês ({agendaQuickStats.groupMonth})
                </button>
                <button
                  type="button"
                  onClick={() => setQuickFilterTab('pending')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition whitespace-nowrap tabular-nums inline-flex items-center gap-1 ${
                    quickFilterTab === 'pending'
                      ? 'bg-rose-600 text-white shadow-2xs'
                      : 'bg-rose-50/70 text-rose-700 hover:bg-rose-100 border border-rose-200/80'
                  }`}
                >
                  <AlertTriangle size={12} />
                  Pendências ({agendaQuickStats.groupPending})
                </button>
                <button
                  type="button"
                  onClick={() => setQuickFilterTab('completed')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition whitespace-nowrap tabular-nums ${
                    quickFilterTab === 'completed'
                      ? 'bg-slate-800 text-white shadow-2xs'
                      : 'bg-slate-50 text-slate-600 hover:bg-slate-100 border border-slate-200/80'
                  }`}
                >
                  Finalizadas ({agendaQuickStats.groupCompleted})
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
              <div className="relative flex-1 min-w-[200px]">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={e => setSearchTerm(e.target.value)}
                  placeholder="Pesquisar atividades..."
                  className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 outline-none focus:ring-1 focus:ring-teal-500"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={boardProjectFilter}
                  onChange={e => setBoardProjectFilter(e.target.value)}
                  className="py-1.5 px-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 outline-none cursor-pointer max-w-[190px]"
                >
                  <option value="Todos">Projeto: Todos</option>
                  {boardProjectOptions.map(pName => (
                    <option key={pName} value={pName}>{pName}</option>
                  ))}
                </select>

                <select
                  value={typeFilter}
                  onChange={e => setTypeFilter(e.target.value as any)}
                  className="py-1.5 px-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 outline-none cursor-pointer"
                >
                  <option value="all">Tipos: Todos</option>
                  <option value="general">Tarefa</option>
                  <option value="note">Nota</option>
                  <option value="meeting">Reunião</option>
                  <option value="report">Relatório</option>
                </select>

                <select
                  value={priorityFilter}
                  onChange={e => setPriorityFilter(e.target.value as any)}
                  className="py-1.5 px-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 outline-none cursor-pointer"
                >
                  <option value="all">Prioridade: Todas</option>
                  <option value="Alta">Alta prioridade</option>
                  <option value="Média">Média prioridade</option>
                  <option value="Baixa">Baixa prioridade</option>
                  <option value="Sem prioridade">Sem prioridade</option>
                </select>
              </div>
            </div>
          </div>

          {/* LISTA DE REGISTROS (Abertos ou Finalizados conforme filtro rápido) */}
          <div className="space-y-2.5">
            {openTasks.map(task => {
              const typeInfo = getTypeBadge(task.activityType, task.isReport);
              const priorityInfo = getPriorityBadge(task.priority);
              const isRegulatory = Boolean(task.isRegulatoryContribution || task.generatesRegulatoryContent);
              const isEditingThisTitle = editingTitleTaskId === task.id;

              return (
                <div
                  key={task.id}
                  className={`rounded-2xl border shadow-2xs transition p-3.5 sm:p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 group relative ${
                    task.status === 'Concluída'
                      ? 'bg-emerald-50/35 border-emerald-200/70 hover:bg-emerald-50/55'
                      : isRegulatory
                        ? 'bg-teal-50/25 border-teal-200/80 hover:shadow-xs hover:border-teal-300'
                        : 'bg-white border-slate-200/90 hover:shadow-xs hover:border-teal-200'
                  }`}
                >
                  {/* LADO ESQUERDO: CHECKBOX + TIPO + TÍTULO */}
                  <div className="flex items-start gap-3 flex-1 min-w-0">
                    
                    {/* Checkbox para Concluir / Reabrir */}
                    <button
                      type="button"
                      onClick={() => handleToggleComplete(task)}
                      className={`mt-0.5 w-5 h-5 rounded-lg border-2 transition flex items-center justify-center shrink-0 ${
                        task.status === 'Concluída'
                          ? 'border-emerald-500 bg-emerald-500 text-white shadow-2xs'
                          : 'border-slate-300 hover:border-emerald-500 hover:bg-emerald-50 group/check'
                      }`}
                      title={task.status === 'Concluída' ? "Clique para reabrir atividade" : "Marcar como concluída"}
                    >
                      <Check size={12} className={task.status === 'Concluída' ? "text-white" : "text-emerald-600 opacity-0 group-hover/check:opacity-100 transition"} />
                    </button>

                    <div className="space-y-1 flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        {/* Tag de Tipo */}
                        <span className={`px-2 py-0.5 rounded-md text-[9px] font-black uppercase border flex items-center gap-1 ${typeInfo.badgeClass}`}>
                          {typeInfo.icon} {typeInfo.label}
                        </span>

                        {/* Tag de Concluída */}
                        {task.status === 'Concluída' && (
                          <span className="px-2 py-0.5 rounded-md text-[9px] font-black uppercase bg-emerald-100 text-emerald-800 border border-emerald-200 flex items-center gap-1">
                            <Check size={10} /> Concluída (7 dias)
                          </span>
                        )}

                        {/* Vínculo visível com Grupo e Projeto + destaque discreto regulatório */}
                        <span className="text-[11px] font-semibold text-slate-500 truncate inline-flex items-center gap-1.5">
                          <span>{task.group || 'Geral'}</span>
                          <span aria-hidden="true">·</span>
                          <span className="text-slate-700">{task.project || 'Geral'}</span>
                          {isRegulatory && (
                            <span
                              className="inline-flex items-center gap-0.5 text-teal-700 font-semibold"
                              title="Atividade com impacto regulatório"
                            >
                              <ShieldCheck size={12} className="text-teal-600 shrink-0" />
                            </span>
                          )}
                        </span>

                        {/* Tag de Relatório - Com quem está / Em revisão por */}
                        {(task.activityType === 'report' || task.isReport) && (
                          <span className="px-2 py-0.5 rounded-md text-[9px] font-bold bg-purple-50 text-purple-700 border border-purple-200 flex items-center gap-1">
                            <UserCheck size={10} className="text-purple-600" />
                            {task.reportReviewer || task.currentReviewer ? (
                              <>Em revisão por: <strong className="text-purple-900">{task.reportReviewer || task.currentReviewer}</strong></>
                            ) : (
                              <>Com: <strong className="text-purple-900">{task.projectLead || 'A definir'}</strong> (Em elaboração)</>
                            )}
                          </span>
                        )}

                        {/* Tag de Reunião - Papel na reunião */}
                        {task.activityType === 'meeting' && (
                          <span className="px-2 py-0.5 rounded-md text-[9px] font-bold bg-blue-50 text-blue-700 border border-blue-200 flex items-center gap-1">
                            <Users size={10} className="text-blue-600" />
                            {task.isMeetingOrganizer ? 'Organizador(a)' : 'Participante'}
                          </span>
                        )}
                      </div>

                      {/* Título com Edição Rápida */}
                      {!isEditingThisTitle ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 
                            onClick={() => {
                              if (task.status !== 'Concluída') {
                                setEditingTitleTaskId(task.id);
                                setTempTitleValue(task.activity);
                              }
                            }}
                            className={`text-xs sm:text-sm font-bold transition leading-snug break-words ${
                              task.status === 'Concluída'
                                ? 'line-through text-slate-400 font-medium'
                                : 'text-slate-900 hover:text-teal-700 cursor-pointer'
                            }`}
                            title={task.status === 'Concluída' ? 'Atividade concluída' : 'Clique para editar o título'}
                          >
                            {task.activity}
                          </h4>
                          {task.isCritical && (
                            <span 
                              className="px-2 py-0.5 rounded-md text-[10px] font-black bg-amber-50 text-amber-700 border border-amber-200 flex items-center gap-1 shadow-2xs"
                              title={task.criticalAlertRecipientName ? `Alerta crítico configurado para ${task.criticalAlertRecipientName}` : 'Atividade marcada como crítica'}
                            >
                              <AlertTriangle size={11} className="text-amber-600 shrink-0" />
                              Crítica {task.criticalAlertLeadDays ? `(${task.criticalAlertLeadDays}d)` : ''}
                            </span>
                          )}
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5 pt-1">
                          <input
                            type="text"
                            autoFocus
                            value={tempTitleValue}
                            onChange={e => setTempTitleValue(e.target.value)}
                            onKeyDown={e => {
                              if (e.key === 'Enter') handleSaveInlineTitle(task);
                              if (e.key === 'Escape') setEditingTitleTaskId(null);
                            }}
                            className="w-full px-2 py-1 text-xs font-bold text-slate-900 border border-teal-500 rounded-lg outline-none bg-teal-50/20"
                          />
                          <button
                            type="button"
                            onClick={() => handleSaveInlineTitle(task)}
                            className="p-1 rounded-md bg-teal-600 text-white"
                          >
                            <Check size={12} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingTitleTaskId(null)}
                            className="p-1 rounded-md bg-slate-200 text-slate-600"
                          >
                            <X size={12} />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* LADO DIREITO: PRAZO, PRIORIDADE, REGULATÓRIA, NOTAS, 3 PONTOS */}
                  <div className="flex flex-wrap items-center gap-2 self-start md:self-center shrink-0 pt-2 md:pt-0 border-t md:border-t-0 border-slate-100">
                    
                    {/* 1. PRAZO EDITÁVEL (Com Auto-flip para cima quando próximo ao rodapé) */}
                    <div className="relative">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenPopover(`deadline_${task.id}`, e);
                          if (activeDeadlineTaskId === task.id) {
                            setActiveDeadlineTaskId(null);
                          } else {
                            setActiveDeadlineTaskId(task.id);
                            setTempDeadlineValue(task.completionDate || '');
                          }
                        }}
                        className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border transition flex items-center gap-1.5 ${
                          task.completionDate
                            ? 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                            : 'bg-slate-50 border-dashed border-slate-200 text-slate-400 hover:text-slate-600'
                        }`}
                        title="Clique para definir ou alterar o prazo"
                      >
                        <CalendarIcon size={13} className={task.completionDate ? 'text-teal-600' : 'text-slate-400'} />
                        <span>{formatDateBR(task.completionDate)}</span>
                      </button>

                      {/* Popover de Prazo com Auto-Flip */}
                      {activeDeadlineTaskId === task.id && (
                        <div 
                          onClick={e => e.stopPropagation()}
                          className={`absolute right-0 z-50 p-3.5 bg-white rounded-2xl shadow-2xl border border-slate-200 w-64 space-y-2.5 animate-in fade-in ${
                            popoverPlacement[`deadline_${task.id}`] === 'up' ? 'bottom-full mb-2' : 'top-9'
                          }`}
                        >
                          <span className="text-[11px] font-black uppercase tracking-wider text-slate-600 block">Alterar Prazo</span>
                          <input
                            type="date"
                            value={tempDeadlineValue}
                            onChange={e => setTempDeadlineValue(e.target.value)}
                            className="w-full px-2.5 py-1.5 text-xs font-bold border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-teal-500"
                          />
                          <div className="flex items-center gap-1.5 pt-1">
                            <button
                              type="button"
                              onClick={() => handleSaveDeadline(task, tempDeadlineValue)}
                              className="flex-1 py-1.5 bg-teal-600 text-white rounded-xl text-xs font-bold hover:bg-teal-700 transition"
                            >
                              Salvar
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSaveDeadline(task, '')}
                              className="px-3 py-1.5 bg-slate-100 text-slate-600 rounded-xl text-xs font-bold hover:bg-slate-200 transition"
                            >
                              Sem prazo
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* 2. PRIORIDADE EDITÁVEL (Com Auto-flip) */}
                    <div className="relative">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenPopover(`priority_${task.id}`, e);
                          setActivePriorityTaskId(activePriorityTaskId === task.id ? null : task.id);
                        }}
                        className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border transition flex items-center gap-1.5 ${priorityInfo.bg} ${priorityInfo.text}`}
                        title="Clique para alterar a prioridade"
                      >
                        <span className={`w-2 h-2 rounded-full ${priorityInfo.dot}`} />
                        <span>{priorityInfo.label}</span>
                      </button>

                      {/* Dropdown de Prioridade com Auto-flip */}
                      {activePriorityTaskId === task.id && (
                        <div 
                          onClick={e => e.stopPropagation()}
                          className={`absolute right-0 z-50 w-48 bg-white rounded-2xl shadow-2xl border border-slate-200 py-1.5 animate-in fade-in text-xs font-bold ${
                            popoverPlacement[`priority_${task.id}`] === 'up' ? 'bottom-full mb-2' : 'top-9'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => handleSavePriority(task, 'Alta')}
                            className="w-full px-3.5 py-2 text-left hover:bg-rose-50 text-rose-700 flex items-center gap-2"
                          >
                            <span className="w-2.5 h-2.5 rounded-full bg-rose-500" /> Alta prioridade
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSavePriority(task, 'Média')}
                            className="w-full px-3.5 py-2 text-left hover:bg-amber-50 text-amber-700 flex items-center gap-2"
                          >
                            <span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> Média prioridade
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSavePriority(task, 'Baixa')}
                            className="w-full px-3.5 py-2 text-left hover:bg-sky-50 text-sky-700 flex items-center gap-2"
                          >
                            <span className="w-2.5 h-2.5 rounded-full bg-sky-500" /> Baixa prioridade
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSavePriority(task, 'Sem prioridade')}
                            className="w-full px-3.5 py-2 text-left hover:bg-slate-50 text-slate-500 flex items-center gap-2"
                          >
                            <span className="w-2.5 h-2.5 rounded-full bg-slate-300" /> Sem prioridade
                          </button>
                        </div>
                      )}
                    </div>

                    {/* 3. CONTRIBUIÇÃO REGULATÓRIA EDITÁVEL */}
                    <button
                      type="button"
                      onClick={() => handleToggleRegulatory(task)}
                      className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border transition flex items-center gap-1.5 ${
                        isRegulatory
                          ? 'bg-teal-50 border-teal-200 text-teal-800 hover:bg-teal-100'
                          : 'bg-slate-50 border-slate-200 text-slate-400 hover:text-slate-700'
                      }`}
                      title="Clique para alternar Contribuição Regulatória (Sim / Não)"
                    >
                      {isRegulatory ? <ShieldCheck size={13} className="text-teal-600" /> : <ShieldAlert size={13} className="text-slate-400" />}
                      <span>Regulatória: {isRegulatory ? 'Sim' : 'Não'}</span>
                    </button>

                    {/* 4. NOTAS DE ATUALIZAÇÃO */}
                    <button
                      type="button"
                      onClick={() => setNotesModalTask(task)}
                      className="px-2.5 py-1.5 rounded-xl text-xs font-bold border border-slate-200 bg-slate-50 hover:bg-teal-50 hover:text-teal-800 text-slate-600 transition flex items-center gap-1.5"
                      title="Consultar e adicionar notas de atualização"
                    >
                      <MessageSquare size={13} className="text-teal-600" />
                      <span>{task.updates?.length || 0}</span>
                    </button>

                    {/* 4.2 NOTIFICAÇÃO POR E-MAIL (SININHO) */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setNotificationModalTarget({ mode: 'task', task });
                      }}
                      className={`h-8 rounded-xl border flex items-center justify-center gap-1 transition ${
                        task.emailNotificationEnabled
                          ? 'px-2 bg-amber-50 border-amber-300 text-amber-700 hover:bg-amber-100 shadow-2xs'
                          : 'w-8 bg-slate-50 border-slate-200 text-slate-400 hover:bg-amber-50 hover:border-amber-200 hover:text-amber-600'
                      }`}
                      title={
                        task.emailNotificationEnabled
                          ? `Notificação ativa (${task.emailNotificationLeadDays ?? 1}d antes) para ${task.emailNotificationRecipient || profileOwnerEmail || 'este perfil'}. Clique para configurar ou desativar.`
                          : 'Configurar notificação por e-mail (1 dia, 7 dias ou outro)'
                      }
                    >
                      {task.emailNotificationEnabled ? (
                        <>
                          <BellRing size={14} className="text-amber-600 shrink-0" />
                          <span className="text-[10px] font-black">{task.emailNotificationLeadDays ?? 1}d</span>
                        </>
                      ) : (
                        <Bell size={15} />
                      )}
                    </button>

                    {/* 4.5 VISUALIZAR ATIVIDADE, DESCRIÇÃO E NOTAS (OLHINHO) */}
                    <button
                      type="button"
                      onClick={() => onView(task)}
                      className="w-8 h-8 rounded-xl border border-slate-200 bg-slate-50 hover:bg-teal-50 hover:border-teal-200 text-slate-500 hover:text-teal-700 flex items-center justify-center transition"
                      title="Visualizar atividade, descrição e notas"
                    >
                      <Eye size={15} />
                    </button>

                    {/* 5. MENU 3 PONTOS DA LINHA (Com Auto-flip) */}
                    <div className="relative">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenPopover(`row_${task.id}`, e);
                          setActiveRowMenuTaskId(activeRowMenuTaskId === task.id ? null : task.id);
                        }}
                        className="w-8 h-8 rounded-xl hover:bg-slate-100 text-slate-500 hover:text-slate-800 flex items-center justify-center transition border border-transparent hover:border-slate-200"
                        title="Ações do registro"
                      >
                        <MoreVertical size={15} />
                      </button>

                      {activeRowMenuTaskId === task.id && (
                        <div 
                          onClick={e => e.stopPropagation()}
                          className={`absolute right-0 z-50 w-52 bg-white rounded-2xl shadow-2xl border border-slate-200 py-1.5 animate-in fade-in text-xs font-bold text-slate-700 ${
                            popoverPlacement[`row_${task.id}`] === 'up' ? 'bottom-full mb-2' : 'top-9'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setActiveRowMenuTaskId(null);
                              onView(task);
                            }}
                            className="w-full px-3.5 py-2 text-left hover:bg-teal-50 text-teal-800 transition flex items-center gap-2.5"
                          >
                            <Eye size={13} className="text-teal-600" /> Visualizar Detalhes
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setActiveRowMenuTaskId(null);
                              onEdit(task);
                            }}
                            className="w-full px-3.5 py-2 text-left hover:bg-slate-50 transition flex items-center gap-2.5"
                          >
                            <Edit2 size={13} className="text-slate-400" /> Edição Completa
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setActiveRowMenuTaskId(null);
                              setNotesModalTask(task);
                            }}
                            className="w-full px-3.5 py-2 text-left hover:bg-slate-50 transition flex items-center gap-2.5"
                          >
                            <MessageSquare size={13} className="text-teal-600" /> Adicionar Nota
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setActiveRowMenuTaskId(null);
                              setSelectedTaskForCritical(task);
                              setIsCriticalModalOpen(true);
                            }}
                            className="w-full px-3.5 py-2 text-left hover:bg-amber-50 text-amber-700 transition flex items-center gap-2.5"
                          >
                            <AlertTriangle size={13} className="text-amber-600 shrink-0" />
                            {task.isCritical ? 'Configurar Alerta Crítico' : 'Marcar como Crítica'}
                          </button>

                          <div className="my-1 border-t border-slate-100" />

                          <button
                            type="button"
                            onClick={() => {
                              setActiveRowMenuTaskId(null);
                              onDelete(task);
                            }}
                            className="w-full px-3.5 py-2 text-left hover:bg-rose-50 text-rose-600 transition flex items-center gap-2.5"
                          >
                            <Trash2 size={13} /> Excluir Registro
                          </button>
                        </div>
                      )}
                    </div>

                  </div>
                </div>
              );
            })}

            {openTasks.length === 0 && (
              <div className="bg-white rounded-3xl border border-slate-200/90 p-12 text-center space-y-2">
                <CheckCircle size={36} className="mx-auto text-emerald-500" />
                <h4 className="text-sm font-black uppercase text-slate-800">
                  {quickFilterTab === 'completed'
                    ? 'Nenhuma atividade finalizada neste filtro'
                    : quickFilterTab === 'pending'
                      ? 'Sem pendências críticas!'
                      : 'Tudo em dia!'}
                </h4>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  {quickFilterTab === 'completed'
                    ? 'As atividades concluídas aparecerão aqui assim que forem finalizadas.'
                    : quickFilterTab === 'pending'
                      ? 'Não há atividades atrasadas ou críticas neste recorte.'
                      : 'Nenhum registro encontrado com os filtros atuais. Escreva uma nota rápida acima para adicionar uma nova demanda.'}
                </p>
              </div>
            )}
          </div>

        </div>

      </div>

      {/* REGISTRO DE ENCAMINHAMENTO NO PROJETO VIA NOTAS RÁPIDAS */}
      {actionForRegisterModal && (
        <RegisterActionAsActivityModal
          isOpen={Boolean(actionForRegisterModal)}
          onClose={() => setActionForRegisterModal(null)}
          actionItem={actionForRegisterModal.action}
          agendaTitle={quickMeetingPautas.find(p => p.id === actionForRegisterModal.agendaId)?.title || 'Pauta da Reunião'}
          meetingTitle={quickText.trim() || 'Reunião'}
          defaultProjectId={quickMeetingProjectId}
          projects={projects}
          teamMembers={teamMembers}
          onConfirm={(data) => {
            if (onConvertToActivity) {
              onConvertToActivity(
                data.projectId,
                data.macroActivityId,
                actionForRegisterModal.action,
                data.targetMicroId,
                data.microName,
                data.assignee,
                data.dueDate
              );
            }
            setQuickMeetingPautas(prev => prev.map(p => {
              if (p.id === actionForRegisterModal.agendaId) {
                return {
                  ...p,
                  actionItems: [
                    ...p.actionItems,
                    {
                      ...actionForRegisterModal.action,
                      actionDestination: 'project',
                      convertedToActivity: true,
                      targetProjectId: data.projectId,
                      targetMacroId: data.macroActivityId,
                      targetMicroId: data.targetMicroId,
                      targetMicroName: data.microName
                    }
                  ]
                };
              }
              return p;
            }));
            setActionForRegisterModal(null);
          }}
        />
      )}


      {/* =========================================================================
          MODAL NOVA REUNIÃO SIMPLIFICADA (Conforme Imagem de Referência)
          ========================================================================= */}
      {isSimpleMeetingModalOpen && (
        <div 
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-in fade-in"
          onClick={() => setIsSimpleMeetingModalOpen(false)}
        >
          <div 
            onClick={e => e.stopPropagation()}
            className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-xl p-5 sm:p-6 space-y-4 my-auto animate-in zoom-in-95"
          >
            {/* Cabeçalho do Modal */}
            <div className="flex items-center justify-between pb-1">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-purple-100 text-purple-600 flex items-center justify-center shrink-0">
                  <CalendarIcon size={18} />
                </div>
                <h3 className="text-base sm:text-lg font-black text-slate-900 tracking-tight">
                  Nova reunião
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsSimpleMeetingModalOpen(false)}
                className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center transition"
              >
                <X size={16} />
              </button>
            </div>

            {/* 1. TÍTULO (OPCIONAL) com Toggle Ocultar */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <span className="font-serif font-black text-sm text-slate-600">T</span>
                  <span>Título (opcional)</span>
                </label>
                <button
                  type="button"
                  onClick={() => setIsMeetingTitleHidden(!isMeetingTitleHidden)}
                  className="text-[11px] text-slate-400 hover:text-slate-600 font-semibold transition"
                >
                  {isMeetingTitleHidden ? 'mostrar' : 'ocultar'}
                </button>
              </div>

              {!isMeetingTitleHidden && (
                <input
                  type="text"
                  value={quickMeetingTitle}
                  onChange={e => setQuickMeetingTitle(e.target.value)}
                  placeholder="Ex: Reunião com o cliente"
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-2xl text-xs sm:text-sm font-semibold text-slate-800 placeholder:text-slate-400 outline-none focus:border-purple-600 focus:ring-2 focus:ring-purple-600/20 transition"
                />
              )}
            </div>

            {/* 2. DATA E HORA com Toggle Ocultar */}
            <div className="border border-slate-200 rounded-2xl p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <CalendarIcon size={14} className="text-purple-600" />
                  <span>Data e hora</span>
                </label>
                <button
                  type="button"
                  onClick={() => setIsMeetingDateTimeHidden(!isMeetingDateTimeHidden)}
                  className="text-[11px] text-slate-400 hover:text-slate-600 font-semibold transition"
                >
                  {isMeetingDateTimeHidden ? 'mostrar' : 'ocultar'}
                </button>
              </div>

              {!isMeetingDateTimeHidden && (
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div className="relative">
                    <input
                      type="date"
                      value={quickMeetingDate}
                      onChange={e => setQuickMeetingDate(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:border-purple-600"
                    />
                  </div>
                  <div className="relative">
                    <input
                      type="time"
                      value={quickMeetingTime}
                      onChange={e => setQuickMeetingTime(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:border-purple-600"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* 3. VINCULAR AO PROJETO & MODO REUNIÕES (Gerar Ata) */}
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-black uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                  <Folder size={13} className="text-purple-600" />
                  Vincular a um Projeto (Opcional)
                </span>
                {quickMeetingProjectId && (
                  <button
                    type="button"
                    onClick={() => setQuickMeetingProjectId('')}
                    className="text-[10px] text-slate-400 hover:text-slate-600 font-bold"
                  >
                    Desvincular
                  </button>
                )}
              </div>

              <select
                value={quickMeetingProjectMode === 'other' ? 'outros' : quickMeetingProjectId}
                onChange={e => {
                  if (e.target.value === 'outros') {
                    setQuickMeetingProjectMode('other');
                    setQuickMeetingProjectId('outros');
                  } else {
                    setQuickMeetingProjectMode('existing');
                    setQuickMeetingProjectId(e.target.value);
                  }
                }}
                className="w-full p-2.5 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:border-purple-600"
              >
                <option value="">Nenhum projeto específico (Atividade Geral)</option>
                {projects.map(p => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
                <option value="outros">Outro Projeto (Externo / Não cadastrado)</option>
              </select>

              {quickMeetingProjectMode === 'other' && (
                <input
                  type="text"
                  value={quickMeetingCustomProject}
                  onChange={e => setQuickMeetingCustomProject(e.target.value)}
                  placeholder="Nome do projeto externo..."
                  className="w-full p-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-800 outline-none focus:border-purple-600"
                />
              )}

              {/* Opção para Iniciar no Modo de Reuniões e Gerar Ata */}
              <label className="flex items-center gap-2 pt-1 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={meetingStartMode}
                  onChange={e => setMeetingStartMode(e.target.checked)}
                  className="rounded text-purple-600 focus:ring-purple-500"
                />
                <span className="text-xs font-bold text-purple-950">
                  Iniciar no Modo de Reuniões para Gerar Ata oficial da reunião
                </span>
              </label>
            </div>

            {/* 4. CAMPOS RÁPIDOS: PARTICIPANTES, PAUTA, ENCAMINHAMENTOS, LINKS, NORMAS */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-slate-600">Campos rápidos:</span>

                <button
                  type="button"
                  onClick={() => setActiveMeetingQuickSections(prev => ({ ...prev, participants: !prev.participants }))}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold transition flex items-center gap-1.5 ${
                    activeMeetingQuickSections.participants
                      ? 'bg-purple-900 text-white shadow-2xs'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                  }`}
                >
                  <Users size={13} /> Participantes {quickMeetingParticipants.length > 0 && `(${quickMeetingParticipants.length})`}
                </button>

                <button
                  type="button"
                  onClick={() => setActiveMeetingQuickSections(prev => ({ ...prev, pauta: !prev.pauta }))}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold transition flex items-center gap-1.5 ${
                    activeMeetingQuickSections.pauta
                      ? 'bg-purple-900 text-white shadow-2xs'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                  }`}
                >
                  <ListOrdered size={13} /> Pauta {quickMeetingPautas.length > 0 && `(${quickMeetingPautas.length})`}
                </button>

                <button
                  type="button"
                  onClick={() => setActiveMeetingQuickSections(prev => ({ ...prev, actions: !prev.actions }))}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold transition flex items-center gap-1.5 ${
                    activeMeetingQuickSections.actions
                      ? 'bg-purple-900 text-white shadow-2xs'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                  }`}
                >
                  <CheckSquare size={13} /> Encaminhamentos
                </button>

                <button
                  type="button"
                  onClick={() => setActiveMeetingQuickSections(prev => ({ ...prev, links: !prev.links }))}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold transition flex items-center gap-1.5 ${
                    activeMeetingQuickSections.links
                      ? 'bg-purple-900 text-white shadow-2xs'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                  }`}
                >
                  <LinkIcon size={13} /> Links / Arquivos {quickMeetingFileLinks.length > 0 && `(${quickMeetingFileLinks.length})`}
                </button>

                <button
                  type="button"
                  onClick={() => setActiveMeetingQuickSections(prev => ({ ...prev, standards: !prev.standards }))}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold transition flex items-center gap-1.5 ${
                    activeMeetingQuickSections.standards
                      ? 'bg-purple-900 text-white shadow-2xs'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                  }`}
                >
                  <BookOpen size={13} /> Norma
                </button>
              </div>

              {/* SEÇÃO EXPANDIDA: PARTICIPANTES (Livre ou Lista) */}
              {activeMeetingQuickSections.participants && (
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl space-y-2.5 animate-in fade-in">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-black uppercase text-slate-700">Participantes da Reunião</span>
                    <button
                      type="button"
                      onClick={() => {
                        const names = teamMembers.map(tm => tm.name);
                        setQuickMeetingParticipants(Array.from(new Set([...quickMeetingParticipants, ...names])));
                      }}
                      className="text-[10px] font-bold text-purple-700 hover:underline"
                    >
                      + Toda equipe regulatória
                    </button>
                  </div>

                  <div className="flex gap-2">
                    <input
                      list="meeting-participant-suggestions"
                      type="text"
                      value={quickMeetingNewParticipant}
                      onChange={e => setQuickMeetingNewParticipant(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          const val = quickMeetingNewParticipant.trim();
                          if (val && !quickMeetingParticipants.includes(val)) {
                            setQuickMeetingParticipants([...quickMeetingParticipants, val]);
                            setQuickMeetingNewParticipant('');
                          }
                        }
                      }}
                      placeholder="Digite qualquer nome ou selecione..."
                      className="flex-1 px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:border-purple-600"
                    />
                    <datalist id="meeting-participant-suggestions">
                      {regulatoryNames.map(name => (
                        <option key={name} value={name} />
                      ))}
                    </datalist>
                    <button
                      type="button"
                      onClick={() => {
                        const val = quickMeetingNewParticipant.trim();
                        if (val && !quickMeetingParticipants.includes(val)) {
                          setQuickMeetingParticipants([...quickMeetingParticipants, val]);
                          setQuickMeetingNewParticipant('');
                        }
                      }}
                      className="px-3 py-1.5 bg-purple-600 text-white rounded-xl text-xs font-bold"
                    >
                      Adicionar
                    </button>
                  </div>

                  {quickMeetingParticipants.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {quickMeetingParticipants.map(name => (
                        <span key={name} className="px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-700 flex items-center gap-1.5">
                          <span>{name}</span>
                          <button
                            type="button"
                            onClick={() => setQuickMeetingParticipants(quickMeetingParticipants.filter(n => n !== name))}
                            className="text-slate-400 hover:text-red-500"
                          >
                            <X size={12} />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* SEÇÃO EXPANDIDA: PAUTA */}
              {activeMeetingQuickSections.pauta && (
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl space-y-2.5 animate-in fade-in">
                  <span className="text-[11px] font-black uppercase text-slate-700 block">Pautas da Reunião</span>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      id="new-simple-pauta-input"
                      placeholder="Nome / título da pauta..."
                      className="flex-1 px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:border-purple-600"
                      onKeyDown={e => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          const input = e.currentTarget;
                          const val = input.value.trim();
                          if (val) {
                            setQuickMeetingPautas([...quickMeetingPautas, { id: `pauta_${Date.now()}`, title: val, actionItems: [] }]);
                            input.value = '';
                          }
                        }
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const input = document.getElementById('new-simple-pauta-input') as HTMLInputElement;
                        const val = input?.value?.trim();
                        if (val) {
                          setQuickMeetingPautas([...quickMeetingPautas, { id: `pauta_${Date.now()}`, title: val, actionItems: [] }]);
                          input.value = '';
                        }
                      }}
                      className="px-3 py-1.5 bg-purple-600 text-white rounded-xl text-xs font-bold"
                    >
                      + Pauta
                    </button>
                  </div>

                  <div className="space-y-1.5 pt-1">
                    {quickMeetingPautas.map((p, idx) => (
                      <div key={p.id} className="p-2 bg-white rounded-xl border border-slate-200 flex items-center justify-between text-xs font-bold text-slate-800">
                        <span>{idx + 1}. {p.title}</span>
                        <button
                          type="button"
                          onClick={() => setQuickMeetingPautas(quickMeetingPautas.filter(item => item.id !== p.id))}
                          className="text-slate-400 hover:text-red-500"
                        >
                          <X size={12} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* SEÇÃO EXPANDIDA: ENCAMINHAMENTOS */}
              {activeMeetingQuickSections.actions && (
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl space-y-2.5 animate-in fade-in">
                  <span className="text-[11px] font-black uppercase text-slate-700 block">Encaminhamentos & Ações Decorrentes</span>
                  <div className="space-y-2 bg-white p-3 rounded-xl border border-slate-200 text-xs">
                    <input
                      type="text"
                      id="simple-action-desc"
                      placeholder="Descrição da ação a ser realizada..."
                      className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg font-bold text-slate-800 outline-none"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        list="meeting-participant-suggestions"
                        type="text"
                        id="simple-action-resp"
                        placeholder="Responsável..."
                        className="px-2.5 py-1 bg-slate-50 border border-slate-200 rounded-lg font-bold text-slate-800 outline-none"
                      />
                      <input
                        type="date"
                        id="simple-action-date"
                        defaultValue={quickMeetingDate}
                        className="px-2.5 py-1 bg-slate-50 border border-slate-200 rounded-lg font-bold text-slate-800 outline-none"
                      />
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          const descEl = document.getElementById('simple-action-desc') as HTMLInputElement;
                          const respEl = document.getElementById('simple-action-resp') as HTMLInputElement;
                          const dateEl = document.getElementById('simple-action-date') as HTMLInputElement;
                          const desc = descEl?.value?.trim();
                          if (!desc) return;
                          const pautaId = quickMeetingPautas[0]?.id || 'pauta_init_1';
                          handleAddQuickActionItem(pautaId, desc, respEl?.value?.trim() || currentUser || 'Responsável', dateEl?.value || quickMeetingDate, 'project');
                          descEl.value = '';
                        }}
                        className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold transition flex items-center gap-1 shadow-2xs"
                      >
                        <FolderKanban size={12} /> Adicionar no Projeto
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const descEl = document.getElementById('simple-action-desc') as HTMLInputElement;
                          const respEl = document.getElementById('simple-action-resp') as HTMLInputElement;
                          const dateEl = document.getElementById('simple-action-date') as HTMLInputElement;
                          const desc = descEl?.value?.trim();
                          if (!desc) return;
                          const pautaId = quickMeetingPautas[0]?.id || 'pauta_init_1';
                          handleAddQuickActionItem(pautaId, desc, respEl?.value?.trim() || currentUser || 'Responsável', dateEl?.value || quickMeetingDate, 'task');
                          descEl.value = '';
                        }}
                        className="px-3 py-1.5 bg-teal-600 hover:bg-teal-700 text-white rounded-lg text-xs font-bold transition flex items-center gap-1 shadow-2xs"
                      >
                        <CheckCircle size={12} /> Adicionar nas Atividades
                      </button>
                    </div>
                  </div>

                  {/* Lista de encaminhamentos cadastrados */}
                  {quickMeetingPautas.some(p => p.actionItems && p.actionItems.length > 0) && (
                    <div className="space-y-1.5 pt-1">
                      {quickMeetingPautas.map(p => (
                        (p.actionItems || []).map(ai => (
                          <div key={ai.id} className="p-2 bg-white rounded-xl border border-slate-200 flex items-center justify-between text-xs">
                            <div>
                              <strong className="text-slate-800">{ai.action}</strong>
                              <span className="text-[10px] text-slate-500 block">Resp: {ai.responsible} • Prazo: {formatDateBR(ai.dueDate)} • Destino: {ai.actionDestination === 'project' ? 'Projeto' : 'Atividades'}</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRemoveQuickActionItem(p.id, ai.id)}
                              className="text-slate-400 hover:text-red-500"
                            >
                              <X size={12} />
                            </button>
                          </div>
                        ))
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* SEÇÃO EXPANDIDA: LINKS / ARQUIVOS (Para organizador ou participante) */}
              {activeMeetingQuickSections.links && (
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl space-y-2.5 animate-in fade-in">
                  <span className="text-[11px] font-black uppercase text-slate-700 block">Links e Arquivos Anexos</span>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Nome do arquivo ou descrição..."
                      value={quickMeetingNewLinkName}
                      onChange={e => setQuickMeetingNewLinkName(e.target.value)}
                      className="flex-1 px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none"
                    />
                    <input
                      type="url"
                      placeholder="https://... (Link SharePoint / Web)"
                      value={quickMeetingNewLinkUrl}
                      onChange={e => setQuickMeetingNewLinkUrl(e.target.value)}
                      className="flex-1 px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (quickMeetingNewLinkUrl.trim()) {
                          setQuickMeetingFileLinks([...quickMeetingFileLinks, {
                            id: `link_${Date.now()}`,
                            name: quickMeetingNewLinkName.trim() || 'Link do Documento',
                            url: quickMeetingNewLinkUrl.trim()
                          }]);
                          setQuickMeetingNewLinkName('');
                          setQuickMeetingNewLinkUrl('');
                        }
                      }}
                      className="px-3 py-1.5 bg-purple-600 text-white rounded-xl text-xs font-bold"
                    >
                      Adicionar Link
                    </button>
                  </div>

                  {quickMeetingFileLinks.length > 0 && (
                    <div className="space-y-1 pt-1">
                      {quickMeetingFileLinks.map(fl => (
                        <div key={fl.id} className="p-2 bg-white rounded-xl border border-slate-200 flex items-center justify-between text-xs">
                          <a href={fl.url} target="_blank" rel="noopener noreferrer" className="text-purple-700 hover:underline font-bold flex items-center gap-1.5">
                            <ExternalLink size={12} /> {fl.name}
                          </a>
                          <button
                            type="button"
                            onClick={() => setQuickMeetingFileLinks(quickMeetingFileLinks.filter(item => item.id !== fl.id))}
                            className="text-slate-400 hover:text-red-500"
                          >
                            <X size={12} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* SEÇÃO EXPANDIDA: NORMA REGULATÓRIA */}
              {activeMeetingQuickSections.standards && (
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl space-y-2.5 animate-in fade-in">
                  <span className="text-[11px] font-black uppercase text-slate-700 block">Vincular Norma Regulatória</span>
                  <select
                    onChange={e => {
                      const id = e.target.value;
                      if (id && !quickMeetingLinkedStandards.includes(id)) {
                        setQuickMeetingLinkedStandards([...quickMeetingLinkedStandards, id]);
                      }
                    }}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none"
                  >
                    <option value="">Selecione uma norma para vincular...</option>
                    {regulatoryStandards.map(std => (
                      <option key={std.id} value={std.id}>{std.code} - {std.title}</option>
                    ))}
                  </select>

                  {quickMeetingLinkedStandards.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {quickMeetingLinkedStandards.map(stdId => {
                        const std = regulatoryStandards.find(s => s.id === stdId);
                        return (
                          <span key={stdId} className="px-2.5 py-1 bg-teal-50 border border-teal-200 text-teal-800 rounded-lg text-xs font-bold flex items-center gap-1.5">
                            <span>{std ? std.code : stdId}</span>
                            <button
                              type="button"
                              onClick={() => setQuickMeetingLinkedStandards(quickMeetingLinkedStandards.filter(id => id !== stdId))}
                              className="text-teal-600 hover:text-red-500"
                            >
                              <X size={12} />
                            </button>
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* 5. ANOTAÇÕES LIVRES */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 block">
                Anotações livres
              </label>
              <textarea
                value={quickMeetingFreeNotes}
                onChange={e => setQuickMeetingFreeNotes(e.target.value)}
                rows={4}
                placeholder="Escreva qualquer coisa sobre a reunião..."
                className="w-full p-3.5 bg-white border border-slate-300 rounded-2xl text-xs sm:text-sm font-medium text-slate-800 placeholder:text-slate-400 outline-none focus:border-purple-600 focus:ring-2 focus:ring-purple-600/20 resize-none transition"
              />
            </div>

            {/* RODAPÉ DO MODAL (Cancelar e Salvar em Roxo Vibrante como na Imagem 4) */}
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setIsSimpleMeetingModalOpen(false)}
                className="px-5 py-2.5 rounded-2xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSaveSimpleMeeting}
                className="px-7 py-2.5 bg-[#8b2cf5] hover:bg-[#7822d9] text-white rounded-2xl text-xs sm:text-sm font-black shadow-lg shadow-purple-500/25 transition active:scale-95"
              >
                Salvar
              </button>
            </div>
          </div>
        </div>
      )}

      <ActivityNotificationModal
        isOpen={Boolean(notificationModalTarget)}
        activityTitle={
          notificationModalTarget?.mode === 'task'
            ? notificationModalTarget.task.activity
            : quickText.trim() || 'Nova atividade em Notas Rápidas'
        }
        dueDate={notificationModalTarget?.mode === 'task' ? notificationModalTarget.task.completionDate : undefined}
        initialEnabled={
          notificationModalTarget?.mode === 'task'
            ? Boolean(notificationModalTarget.task.emailNotificationEnabled)
            : quickNotifyConfig.enabled
        }
        initialLeadDays={
          notificationModalTarget?.mode === 'task'
            ? notificationModalTarget.task.emailNotificationLeadDays ?? 1
            : quickNotifyConfig.leadDays
        }
        initialEmail={
          notificationModalTarget?.mode === 'task'
            ? notificationModalTarget.task.emailNotificationRecipient || ''
            : quickNotifyConfig.recipientEmail
        }
        suggestedEmail={candidateEmails.suggestedEmail}
        profileEmails={candidateEmails.profileEmails}
        allRegisteredEmails={candidateEmails.allRegisteredEmails}
        onClose={() => setNotificationModalTarget(null)}
        onSave={handleSaveNotificationModal}
      />
    </div>
  );
};

export default TaskBoard;
