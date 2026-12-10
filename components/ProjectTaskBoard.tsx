import React, { useMemo, useState } from 'react';
import { MicroActivityStatus, Project, RegulatoryStandard, Task } from '../types';
import { AugmentedMicroActivity } from '../App';
import {
  SlidersHorizontal,
  AlertTriangle,
  User,
  Clock,
  CheckCircle,
  Eye,
  ListTodo,
  DollarSign,
  X,
  ShieldCheck,
  Bell,
  BellRing,
  Users,
  FolderKanban,
  Search,
  MessageSquare,
  FileText,
  Calendar,
  StickyNote
} from 'lucide-react';
import { ActivityNotificationModal, ActivityNotificationConfig } from './ActivityNotificationModal';

interface ProjectTaskBoardProps {
  microTasks: AugmentedMicroActivity[];
  memberTasks?: Task[];
  responsibleProjects?: Project[];
  onViewTask?: (task: Task) => void;
  onNavigateToProject: (projectId: string) => void;
  onSaveMicroNotification?: (projectId: string, macroId: string, microId: string, config: ActivityNotificationConfig) => void;
  profileOwnerEmail?: string;
  profileEmails?: string[];
  allRegisteredEmails?: string[];
  projectFilter: string;
  onProjectFilterChange: (project: string) => void;
  uniqueProjects: string[];
  statusFilter: 'Todos' | MicroActivityStatus;
  onStatusFilterChange: (status: 'Todos' | MicroActivityStatus) => void;
  assigneeFilter: string;
  onAssigneeFilterChange: (assignee: string) => void;
  uniqueAssignees: string[];
  dateFilterType: 'all' | 'dueDate';
  onDateFilterTypeChange: (type: 'all' | 'dueDate') => void;
  startDateFilter: string;
  onStartDateFilterChange: (date: string) => void;
  endDateFilter: string;
  onEndDateFilterChange: (date: string) => void;
  regulatoryStandards: RegulatoryStandard[];
  onOpenRegulatoryModal: (activityName: string) => void;
}

const normalizeProjectMatchKey = (value?: string): string =>
  (value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[–—]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();

const formatDateBR = (dateStr?: string): string => {
  if (!dateStr) return 'Sem prazo';
  const normalized = dateStr.includes('T') ? dateStr : `${dateStr}T00:00:00`;
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('pt-BR');
};

const getActivityTypeMeta = (task: Task) => {
  if (task.activityType === 'meeting') {
    return { label: 'Reunião', icon: <Calendar size={11} />, cls: 'bg-purple-50 text-purple-700 border-purple-200' };
  }
  if (task.activityType === 'report' || task.isReport) {
    return { label: 'Relatório', icon: <FileText size={11} />, cls: 'bg-indigo-50 text-indigo-700 border-indigo-200' };
  }
  if (task.activityType === 'note') {
    return { label: 'Nota', icon: <StickyNote size={11} />, cls: 'bg-amber-50 text-amber-800 border-amber-200' };
  }
  return { label: 'Tarefa', icon: <CheckCircle size={11} />, cls: 'bg-teal-50 text-teal-700 border-teal-200' };
};

const ProjectTaskBoard: React.FC<ProjectTaskBoardProps> = ({
  microTasks,
  memberTasks = [],
  responsibleProjects = [],
  onViewTask,
  onNavigateToProject,
  onSaveMicroNotification,
  profileOwnerEmail,
  profileEmails = [],
  allRegisteredEmails = [],
  projectFilter,
  onProjectFilterChange,
  uniqueProjects,
  statusFilter,
  onStatusFilterChange,
  assigneeFilter,
  onAssigneeFilterChange,
  uniqueAssignees,
  dateFilterType,
  onDateFilterTypeChange,
  startDateFilter,
  onStartDateFilterChange,
  endDateFilter,
  onEndDateFilterChange,
  regulatoryStandards,
  onOpenRegulatoryModal
}) => {
  const [sectionTab, setSectionTab] = useState<'member_tasks' | 'micro_tasks'>('member_tasks');
  const [expandedTaskId, setExpandedTaskId] = useState<string | null>(null);
  const [detailType, setDetailType] = useState<'prerequisites' | 'budget' | null>(null);
  const [notifTargetMicro, setNotifTargetMicro] = useState<AugmentedMicroActivity | null>(null);

  // Filtros das atividades cadastradas pelos membros vinculadas aos projetos
  const [memberSearch, setMemberSearch] = useState('');
  const [memberProjectFilter, setMemberProjectFilter] = useState<string>('Todos');
  const [memberAuthorFilter, setMemberAuthorFilter] = useState<string>('Todos');
  const [memberStatusTab, setMemberStatusTab] = useState<'todas' | 'abertas' | 'concluidas'>('todas');

  const resolveMatchedProject = (task: Task): Project | undefined => {
    const key = normalizeProjectMatchKey(task.project);
    if (!key) return undefined;
    return responsibleProjects.find(
      p => normalizeProjectMatchKey(p.name) === key || normalizeProjectMatchKey(p.id) === key
    );
  };

  const memberAuthors = useMemo(() => {
    const set = new Set<string>();
    memberTasks.forEach(t => {
      if (t.projectLead) set.add(t.projectLead);
    });
    return ['Todos', ...Array.from(set).sort((a, b) => a.localeCompare(b))];
  }, [memberTasks]);

  const memberProjectOptions = useMemo(() => {
    const set = new Set<string>();
    responsibleProjects.forEach(p => set.add(p.name));
    memberTasks.forEach(t => {
      const matched = resolveMatchedProject(t);
      if (matched) set.add(matched.name);
      else if (t.project) set.add(t.project);
    });
    return ['Todos', ...Array.from(set).sort((a, b) => a.localeCompare(b))];
  }, [responsibleProjects, memberTasks]);

  const openMemberTasksCount = useMemo(
    () => memberTasks.filter(t => t.status !== 'Concluída' && t.status !== 'Não Aplicável').length,
    [memberTasks]
  );

  const completedMemberTasksCount = useMemo(
    () => memberTasks.filter(t => t.status === 'Concluída').length,
    [memberTasks]
  );

  const filteredMemberTasks = useMemo(() => {
    const searchLower = memberSearch.trim().toLowerCase();
    return [...memberTasks]
      .filter(t => {
        const isDone = t.status === 'Concluída';
        if (memberStatusTab === 'abertas' && (isDone || t.status === 'Não Aplicável')) return false;
        if (memberStatusTab === 'concluidas' && !isDone) return false;

        if (memberProjectFilter !== 'Todos') {
          const matched = resolveMatchedProject(t);
          const projName = matched ? matched.name : t.project;
          if (normalizeProjectMatchKey(projName) !== normalizeProjectMatchKey(memberProjectFilter)) {
            return false;
          }
        }

        if (memberAuthorFilter !== 'Todos' && t.projectLead !== memberAuthorFilter) {
          return false;
        }

        if (searchLower) {
          const latestNote = t.updates?.[0]?.note || '';
          const haystack = `${t.activity} ${t.description || ''} ${t.project} ${t.projectLead} ${(t.collaborators || []).join(' ')} ${latestNote}`.toLowerCase();
          if (!haystack.includes(searchLower)) return false;
        }

        return true;
      })
      .sort((a, b) => {
        const aDone = a.status === 'Concluída';
        const bDone = b.status === 'Concluída';
        if (aDone !== bDone) return aDone ? 1 : -1;
        const dateA = a.completionDate ? new Date(a.completionDate + 'T00:00:00').getTime() : Number.MAX_SAFE_INTEGER;
        const dateB = b.completionDate ? new Date(b.completionDate + 'T00:00:00').getTime() : Number.MAX_SAFE_INTEGER;
        return dateA - dateB;
      });
  }, [memberTasks, memberStatusTab, memberProjectFilter, memberAuthorFilter, memberSearch, responsibleProjects]);

  const sortedMicroTasks = useMemo(() => {
    return [...microTasks].sort((a, b) => {
      const aIsCompleted = a.status === 'Concluído e aprovado';
      const bIsCompleted = b.status === 'Concluído e aprovado';
      if (aIsCompleted !== bIsCompleted) return aIsCompleted ? 1 : -1;

      const dateA = a.dueDate ? new Date(a.dueDate + 'T00:00:00').getTime() : Number.MAX_SAFE_INTEGER;
      const dateB = b.dueDate ? new Date(b.dueDate + 'T00:00:00').getTime() : Number.MAX_SAFE_INTEGER;
      if (dateA === dateB) return 0;
      return dateA - dateB;
    });
  }, [microTasks]);

  const todayStart = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }, []);

  return (
    <div className="space-y-5">
      {/* Seletor entre Atividades Cadastradas pela Equipe nos Projetos vs Microatividades do Plano */}
      <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSectionTab('member_tasks')}
            className={`px-4 py-2 rounded-xl text-[11px] font-black uppercase tracking-wider transition flex items-center gap-2 ${
              sectionTab === 'member_tasks'
                ? 'bg-teal-700 text-white shadow-sm'
                : 'bg-slate-50 text-slate-600 hover:bg-slate-100 border border-slate-200'
            }`}
          >
            <Users size={14} />
            Atividades da Equipe nos Projetos
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
              sectionTab === 'member_tasks' ? 'bg-white/20 text-white' : 'bg-teal-50 text-teal-700'
            }`}>
              {memberTasks.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSectionTab('micro_tasks')}
            className={`px-4 py-2 rounded-xl text-[11px] font-black uppercase tracking-wider transition flex items-center gap-2 ${
              sectionTab === 'micro_tasks'
                ? 'bg-slate-900 text-white shadow-sm'
                : 'bg-slate-50 text-slate-600 hover:bg-slate-100 border border-slate-200'
            }`}
          >
            <ListTodo size={14} />
            Microatividades do Plano
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
              sectionTab === 'micro_tasks' ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-600'
            }`}>
              {microTasks.length}
            </span>
          </button>
        </div>

        <div className="text-[11px] font-bold text-slate-500 flex items-center gap-1.5">
          <FolderKanban size={14} className="text-teal-600 shrink-0" />
          <span>
            {responsibleProjects.length === 1
              ? `1 projeto sob sua responsabilidade`
              : `${responsibleProjects.length} projetos sob sua responsabilidade`}
          </span>
        </div>
      </div>

      {sectionTab === 'member_tasks' ? (
        <div className="space-y-4">
          {/* Barra de Filtros Simples */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setMemberStatusTab('todas')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                    memberStatusTab === 'todas'
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  Todas ({memberTasks.length})
                </button>
                <button
                  type="button"
                  onClick={() => setMemberStatusTab('abertas')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                    memberStatusTab === 'abertas'
                      ? 'bg-teal-700 text-white border-teal-700'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  Em aberto ({openMemberTasksCount})
                </button>
                <button
                  type="button"
                  onClick={() => setMemberStatusTab('concluidas')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                    memberStatusTab === 'concluidas'
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  Concluídas ({completedMemberTasksCount})
                </button>
              </div>

              <p className="text-[11px] font-medium text-slate-500">
                Exibindo atividades cadastradas por todos os membros vinculadas aos projetos sob sua responsabilidade.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="relative">
                <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={memberSearch}
                  onChange={e => setMemberSearch(e.target.value)}
                  placeholder="Pesquisar atividade, membro ou nota..."
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 outline-none focus:bg-white focus:ring-2 focus:ring-teal-500/20"
                />
              </div>

              <select
                value={memberProjectFilter}
                onChange={e => setMemberProjectFilter(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:bg-white focus:ring-2 focus:ring-teal-500/20"
              >
                {memberProjectOptions.map(pName => (
                  <option key={pName} value={pName}>
                    {pName === 'Todos' ? 'Projeto: Todos os meus projetos' : pName}
                  </option>
                ))}
              </select>

              <select
                value={memberAuthorFilter}
                onChange={e => setMemberAuthorFilter(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:bg-white focus:ring-2 focus:ring-teal-500/20"
              >
                {memberAuthors.map(author => (
                  <option key={author} value={author}>
                    {author === 'Todos' ? 'Membro: Todos os membros' : author}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Lista de Atividades dos Membros vinculadas aos projetos */}
          {filteredMemberTasks.length === 0 ? (
            <div className="py-16 px-6 text-center bg-white rounded-3xl border border-dashed border-slate-200 space-y-2">
              <Users className="mx-auto text-slate-300" size={40} />
              <p className="text-slate-600 font-black uppercase text-xs tracking-wider">
                {responsibleProjects.length === 0
                  ? 'Você ainda não está como responsável por nenhum projeto.'
                  : 'Nenhuma atividade vinculada encontrada para os filtros selecionados.'}
              </p>
              <p className="text-xs text-slate-400 font-medium">
                Quando qualquer membro da equipe cadastrar uma atividade vinculada a um dos seus projetos, ela aparecerá automaticamente aqui.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredMemberTasks.map(task => {
                const matchedProject = resolveMatchedProject(task);
                const typeMeta = getActivityTypeMeta(task);
                const isCompleted = task.status === 'Concluída';
                const isOverdue =
                  !isCompleted &&
                  task.status !== 'Não Aplicável' &&
                  Boolean(task.completionDate) &&
                  new Date(task.completionDate + 'T00:00:00') < todayStart;
                const latestNote = task.updates && task.updates.length > 0 ? task.updates[0] : null;

                return (
                  <div
                    key={task.id}
                    onClick={() => onViewTask && onViewTask(task)}
                    className={`bg-white rounded-2xl border p-4 sm:p-5 shadow-xs hover:shadow-md transition cursor-pointer flex flex-col gap-3 ${
                      isCompleted
                        ? 'border-emerald-200/80 bg-emerald-50/15'
                        : isOverdue
                        ? 'border-rose-300 ring-1 ring-rose-100'
                        : 'border-slate-200/90 hover:border-teal-300'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-teal-50 text-teal-800 border border-teal-200 text-[10px] font-black uppercase tracking-wider">
                            <FolderKanban size={11} />
                            {matchedProject?.name || task.project}
                          </span>
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[10px] font-black uppercase ${typeMeta.cls}`}>
                            {typeMeta.icon} {typeMeta.label}
                          </span>
                          <span className={`px-2 py-0.5 rounded-lg text-[10px] font-black uppercase border ${
                            isCompleted
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : task.status === 'Em Andamento'
                              ? 'bg-blue-50 text-blue-700 border-blue-200'
                              : task.status === 'Pausado'
                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                              : 'bg-slate-100 text-slate-600 border-slate-200'
                          }`}>
                            {task.status}
                          </span>
                          {task.priority && task.priority !== 'Sem prioridade' && (
                            <span className={`px-2 py-0.5 rounded-lg text-[10px] font-black uppercase border ${
                              task.priority === 'Urgente' || task.priority === 'Alta'
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : task.priority === 'Média'
                                ? 'bg-amber-50 text-amber-700 border-amber-200'
                                : 'bg-slate-50 text-slate-500 border-slate-200'
                            }`}>
                              {task.priority}
                            </span>
                          )}
                        </div>

                        <h4 className={`text-sm font-black text-slate-900 leading-snug ${isCompleted ? 'line-through text-slate-500' : ''}`}>
                          {task.activity}
                        </h4>

                        {task.description && (
                          <p className="text-xs text-slate-600 font-medium line-clamp-2">
                            {task.description}
                          </p>
                        )}

                        {latestNote && (
                          <div className="mt-1.5 px-3 py-2 rounded-xl bg-slate-50 border border-slate-100 text-[11px] text-slate-600">
                            <span className="font-black text-slate-700">Última atualização ({latestNote.user}):</span>{' '}
                            <span className="line-clamp-2">{latestNote.note}</span>
                          </div>
                        )}
                      </div>

                      <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0" onClick={e => e.stopPropagation()}>
                        <div className="flex items-center gap-1.5">
                          {onViewTask && (
                            <button
                              type="button"
                              onClick={() => onViewTask(task)}
                              className="px-3 py-1.5 rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 text-[11px] font-extrabold transition flex items-center gap-1"
                            >
                              <Eye size={13} /> Detalhes
                            </button>
                          )}
                          {matchedProject && (
                            <button
                              type="button"
                              onClick={() => onNavigateToProject(matchedProject.id)}
                              className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-black text-white text-[11px] font-extrabold transition flex items-center gap-1"
                            >
                              <FolderKanban size={12} /> Projeto
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-slate-500">
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="inline-flex items-center gap-1.5 text-slate-700 font-bold">
                          <User size={13} className="text-teal-600" />
                          Membro: {task.projectLead || 'Não informado'}
                        </span>
                        {task.collaborators && task.collaborators.length > 0 && (
                          <span className="text-slate-500">
                            Colaboradores: <strong className="text-slate-700">{task.collaborators.join(', ')}</strong>
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        <span className={`inline-flex items-center gap-1 font-bold ${isOverdue ? 'text-rose-600' : 'text-slate-600'}`}>
                          <Clock size={12} />
                          Prazo: {formatDateBR(task.completionDate)}
                        </span>
                        <span className="inline-flex items-center gap-1 text-slate-500 font-bold">
                          <MessageSquare size={12} />
                          {task.updates?.length || 0} {task.updates?.length === 1 ? 'nota' : 'notas'}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
            <div className="flex flex-wrap items-end gap-4">
              <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-2 pr-4 self-center shrink-0">
                <SlidersHorizontal size={14}/> Filtros
              </h3>
              <div className="flex-1 min-w-[150px]">
                  <label className="text-[9px] font-bold text-slate-500">Projeto</label>
                  <select value={projectFilter} onChange={(e) => onProjectFilterChange(e.target.value)} className="w-full mt-1 p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-800 outline-none">
                      {uniqueProjects.map(p => (<option key={p} value={p}>{p}</option>))}
                  </select>
              </div>
              <div className="flex-1 min-w-[150px]">
                  <label className="text-[9px] font-bold text-slate-500">Status</label>
                  <select value={statusFilter} onChange={(e) => onStatusFilterChange(e.target.value as any)} className="w-full mt-1 p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-800 outline-none">
                      <option value="Todos">Todos</option>
                      <option value="Planejado">Planejado</option>
                      <option value="Em andamento">Em andamento</option>
                      <option value="Concluído com restrições">Concluído com restrições</option>
                      <option value="A repetir / retrabalho">A repetir / retrabalho</option>
                      <option value="Concluído e aprovado">Concluído e aprovado</option>
                  </select>
              </div>
               <div className="flex-1 min-w-[150px]">
                    <label className="text-[9px] font-bold text-slate-500">Atribuído a</label>
                    <select value={assigneeFilter} onChange={(e) => onAssigneeFilterChange(e.target.value)} className="w-full mt-1 p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-800 outline-none">
                        {uniqueAssignees.map(a => (<option key={a} value={a}>{a}</option>))}
                    </select>
                </div>
              <div className="flex-1 min-w-[150px]">
                  <label className="text-[9px] font-bold text-slate-500">Data de Entrega</label>
                  <select value={dateFilterType} onChange={(e) => onDateFilterTypeChange(e.target.value as any)} className="w-full mt-1 p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-800 outline-none">
                      <option value="all">Não filtrar</option><option value="dueDate">Filtrar por Prazo</option>
                  </select>
              </div>
              <div className="flex-1 min-w-[120px]">
                  <label className="text-[9px] font-bold text-slate-500">De</label>
                  <input type="date" value={startDateFilter} onChange={(e) => onStartDateFilterChange(e.target.value)} disabled={dateFilterType === 'all'} className="w-full mt-1 p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-800 outline-none disabled:opacity-50"/>
              </div>
              <div className="flex-1 min-w-[120px]">
                  <label className="text-[9px] font-bold text-slate-500">Até</label>
                  <input type="date" value={endDateFilter} onChange={(e) => onEndDateFilterChange(e.target.value)} disabled={dateFilterType === 'all'} className="w-full mt-1 p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-800 outline-none disabled:opacity-50"/>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {sortedMicroTasks.map(micro => {
          const today = new Date();
          today.setHours(0, 0, 0, 0);
          const isCompleted = micro.status === 'Concluído e aprovado';
          const isOverdue = !isCompleted && micro.dueDate && new Date(micro.dueDate + 'T00:00:00') < today;
          
          let cardClasses = 'rounded-3xl border p-6 shadow-sm transition-all group flex flex-col h-full relative';
          if (isCompleted) cardClasses += ' bg-slate-50 opacity-80 border-slate-200';
          else if (isOverdue) cardClasses += ' bg-white border-red-400 ring-2 ring-red-200';
          else cardClasses += ' bg-white border-slate-200 hover:shadow-lg hover:border-teal-100';

          return (
            <div key={micro.id} className={cardClasses}>
              {isCompleted && (<div className="absolute top-4 right-4 bg-emerald-500 text-white rounded-full p-1.5 z-10"><CheckCircle size={16} /></div>)}
              <div className="flex justify-between items-start mb-4">
                <div className="flex flex-col gap-2">
                  <span className={`px-3 py-1 rounded-full text-[8px] font-black uppercase tracking-widest ${
                    isCompleted ? 'bg-emerald-100 text-emerald-700' : 
                    micro.status === 'A repetir / retrabalho' ? 'bg-red-100 text-red-700' :
                    micro.status === 'Concluído com restrições' ? 'bg-amber-100 text-amber-700' :
                    micro.status === 'Em andamento' ? 'bg-blue-100 text-blue-700' :
                    'bg-slate-100 text-slate-500'
                  }`}>{micro.status}</span>
                </div>
                <div className="flex items-center gap-1">
                  {onSaveMicroNotification && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setNotifTargetMicro(micro);
                      }}
                      className={`p-1.5 rounded-lg border transition-colors inline-flex items-center gap-1 ${
                        micro.emailNotificationEnabled
                          ? 'bg-amber-50 border-amber-300 text-amber-700 hover:bg-amber-100'
                          : 'bg-slate-50 border-slate-200 text-slate-400 hover:text-amber-600 hover:bg-amber-50 hover:border-amber-200'
                      }`}
                      title={
                        micro.emailNotificationEnabled
                          ? `Notificação ativa (${micro.emailNotificationLeadDays ?? 1}d antes) para ${micro.emailNotificationRecipient || profileOwnerEmail || 'este perfil'}. Clique para configurar.`
                          : 'Configurar notificação por e-mail (1 dia, 7 dias ou outro)'
                      }
                    >
                      {micro.emailNotificationEnabled ? (
                        <>
                          <BellRing size={14} className="text-amber-600" />
                          <span className="text-[10px] font-black">{micro.emailNotificationLeadDays ?? 1}d</span>
                        </>
                      ) : (
                        <Bell size={15} />
                      )}
                    </button>
                  )}
                  {regulatoryStandards.some(s => s.relatedActivities.some(a => a.toLowerCase() === micro.name.toLowerCase())) && (
                    <button 
                      onClick={(e) => { e.stopPropagation(); onOpenRegulatoryModal(micro.name); }}
                      className="p-1.5 text-brand-primary hover:bg-brand-primary/10 rounded-lg transition-colors"
                      title="Normas Regulatórias Aplicáveis"
                    >
                      <ShieldCheck size={16} />
                    </button>
                  )}
                  {(() => {
                    if (!micro.prerequisites || micro.prerequisites.length === 0 || !micro.dueDate) return null;
                    const today = new Date(); today.setHours(0, 0, 0, 0);
                    const hasAlert = micro.prerequisites.some(pre => {
                      if (pre.status === 'concluído' || pre.completed) return false;
                      const dueDate = new Date(micro.dueDate + 'T00:00:00');
                      const startDate = new Date(dueDate);
                      startDate.setDate(dueDate.getDate() - pre.leadTimeDays);
                      return today >= startDate;
                    });
                    return hasAlert ? (
                      <div title="Pré-requisito pendente!" className="animate-bounce">
                        <AlertTriangle size={14} className="text-red-500" />
                      </div>
                    ) : null;
                  })()}
                  {micro.prerequisites && micro.prerequisites.length > 0 && (
                    <button 
                      onClick={() => { setExpandedTaskId(expandedTaskId === micro.id ? null : micro.id); setDetailType('prerequisites'); }}
                      className={`p-1.5 rounded-lg transition ${expandedTaskId === micro.id && detailType === 'prerequisites' ? 'bg-teal-100 text-teal-600' : 'text-teal-500 hover:bg-teal-50'}`}
                      title="Ver pré-requisitos"
                    >
                      <ListTodo size={16}/>
                    </button>
                  )}
                  {micro.budget && (
                    <button 
                      onClick={() => { setExpandedTaskId(expandedTaskId === micro.id ? null : micro.id); setDetailType('budget'); }}
                      className={`p-1.5 rounded-lg transition ${expandedTaskId === micro.id && detailType === 'budget' ? 'bg-emerald-100 text-emerald-600' : 'text-emerald-500 hover:bg-emerald-50'}`}
                      title="Ver orçamento"
                    >
                      <DollarSign size={16}/>
                    </button>
                  )}
                </div>
              </div>
              <div className="mb-4">
                <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1 flex items-center gap-1">
                    {micro.projectName}
                    {(() => {
                        if (!micro.macroPrerequisites || micro.macroPrerequisites.length === 0 || !micro.macroDueDate) return null;
                        const today = new Date(); today.setHours(0, 0, 0, 0);
                        const hasMacroAlert = micro.macroPrerequisites.some(pre => {
                            if (pre.status === 'concluído' || pre.completed) return false;
                            const dueDate = new Date(micro.macroDueDate + 'T00:00:00');
                            const startDate = new Date(dueDate);
                            startDate.setDate(dueDate.getDate() - pre.leadTimeDays);
                            return today >= startDate;
                        });
                        return hasMacroAlert ? (
                            <div title="Macroatividade com pré-requisito pendente!" className="animate-bounce">
                                <AlertTriangle size={12} className="text-amber-500" />
                            </div>
                        ) : null;
                    })()}
                    {regulatoryStandards.some(s => s.relatedActivities.some(a => a.toLowerCase() === micro.macroName.toLowerCase())) && (
                        <button 
                            onClick={(e) => { e.stopPropagation(); onOpenRegulatoryModal(micro.macroName); }}
                            className="p-1 text-brand-primary hover:bg-brand-primary/10 rounded-md transition-colors"
                            title="Normas Regulatórias Aplicáveis à Macro"
                        >
                            <ShieldCheck size={10} />
                        </button>
                    )}
                </p>
                <h3 className="text-sm font-black text-slate-900 tracking-tight leading-tight uppercase">{micro.name}</h3>
                <p className="text-[10px] font-medium text-brand-primary mt-1 line-clamp-2">Macro: {micro.macroName}</p>
              </div>

              {expandedTaskId === micro.id && (
                <div className="mb-4 p-4 bg-slate-50 rounded-2xl border border-slate-200 text-xs animate-in slide-in-from-top-2 duration-300">
                  {detailType === 'prerequisites' && micro.prerequisites && (
                    <div className="space-y-3">
                      <div className="flex justify-between items-center border-b border-slate-200 pb-2 mb-2">
                        <span className="font-black uppercase text-teal-600 tracking-widest text-[10px]">Pré-requisitos</span>
                        <button onClick={() => setExpandedTaskId(null)} className="text-slate-400 hover:text-slate-600"><X size={14}/></button>
                      </div>
                      {micro.prerequisites.map(pre => (
                        <div key={pre.id} className="flex items-center gap-3">
                          <div className={`w-2.5 h-2.5 rounded-full shrink-0 ${pre.completed ? 'bg-emerald-500' : 'bg-slate-300'}`} />
                          <span className={`flex-1 ${pre.completed ? 'text-slate-400 line-through' : 'text-slate-700 font-bold'}`}>{pre.name}</span>
                          <span className="text-[9px] font-black text-slate-400 uppercase shrink-0">{pre.type}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  {detailType === 'budget' && micro.budget && (
                    <div className="space-y-3">
                      <div className="flex justify-between items-center border-b border-slate-200 pb-2 mb-2">
                        <span className="font-black uppercase text-emerald-600 tracking-widest text-[10px]">Orçamento</span>
                        <button onClick={() => setExpandedTaskId(null)} className="text-slate-400 hover:text-slate-600"><X size={14}/></button>
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <span className="text-slate-400 uppercase text-[9px] font-black block">Valor</span>
                          <span className="font-bold text-slate-800">R$ {micro.budget.estimatedValue.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 uppercase text-[9px] font-black block">Status</span>
                          <span className="font-bold text-slate-800 uppercase">{micro.budget.status}</span>
                        </div>
                        <div className="col-span-2">
                          <span className="text-slate-400 uppercase text-[9px] font-black block">Fornecedor</span>
                          <span className="font-bold text-slate-800">{micro.budget.supplier || 'N/A'}</span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-1 mb-6">
                 <div className="flex justify-between items-end"><span className="text-[8px] font-black text-slate-400 uppercase tracking-widest">Avanço</span><span className="text-[10px] font-black text-slate-900">{micro.progress || 0}%</span></div>
                 <div className="w-full h-1 bg-slate-200 rounded-full overflow-hidden"><div className={`h-full transition-all duration-700 ${micro.progress === 100 ? 'bg-emerald-500' : 'bg-brand-primary'}`} style={{width: `${micro.progress || 0}%`}}></div></div>
              </div>
              <div className="mt-auto pt-4 border-t border-slate-100 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex flex-col">
                    <span className="text-[8px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-1"><User size={10}/> Atribuído a</span>
                    <span className="text-[9px] font-bold text-slate-700 uppercase mt-1">{micro.assignee || 'Não Definido'}</span>
                  </div>
                  <div className="flex flex-col text-right">
                    <span className={`text-[8px] font-black uppercase tracking-widest flex items-center gap-1 justify-end ${isOverdue ? 'text-red-500' : 'text-slate-400'}`}>
                        <Clock size={10}/> Prazo
                    </span>
                    <span className="text-[9px] font-bold text-slate-700 uppercase mt-1">{micro.dueDate ? new Date(micro.dueDate + 'T00:00:00').toLocaleDateString('pt-BR') : 'N/D'}</span>
                  </div>
                </div>
                <button onClick={() => onNavigateToProject(micro.projectId)} className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-slate-800 text-white rounded-xl font-bold text-[9px] uppercase tracking-widest hover:bg-black transition">
                  <Eye size={14}/> Ver no Projeto
                </button>
              </div>
            </div>
          )
        })}
        {sortedMicroTasks.length === 0 && (
          <div className="col-span-full py-20 text-center bg-slate-50 rounded-[3rem] border-2 border-dashed border-slate-200">
            <AlertTriangle className="mx-auto text-slate-300 mb-4" size={48} />
            <p className="text-slate-400 font-black uppercase text-xs tracking-widest italic">Nenhuma microatividade encontrada para os filtros selecionados.</p>
          </div>
        )}
          </div>
        </>
      )}
      <ActivityNotificationModal
        isOpen={Boolean(notifTargetMicro)}
        activityTitle={notifTargetMicro?.name || ''}
        dueDate={notifTargetMicro?.dueDate}
        initialEnabled={Boolean(notifTargetMicro?.emailNotificationEnabled)}
        initialLeadDays={notifTargetMicro?.emailNotificationLeadDays ?? 1}
        initialEmail={notifTargetMicro?.emailNotificationRecipient || ''}
        suggestedEmail={profileOwnerEmail || ''}
        profileEmails={profileEmails}
        allRegisteredEmails={allRegisteredEmails}
        onClose={() => setNotifTargetMicro(null)}
        onSave={(config) => {
          if (notifTargetMicro && onSaveMicroNotification) {
            onSaveMicroNotification(notifTargetMicro.projectId, notifTargetMicro.macroId, notifTargetMicro.id, config);
          }
          setNotifTargetMicro(null);
        }}
      />
    </div>
  );
};

export default ProjectTaskBoard;
