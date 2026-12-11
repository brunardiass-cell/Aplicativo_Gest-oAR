import React, { useState, useEffect } from 'react';
import {
  X,
  Save,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  FolderKanban,
  Layers,
  ListChecks,
  AlertTriangle
} from 'lucide-react';
import { Project, MacroActivity, TeamMember } from '../types';

export type ProjectPlanEditTab = 'projeto' | 'fases' | 'macros';

interface ProjectPlanQuickEditModalProps {
  isOpen: boolean;
  initialTab?: ProjectPlanEditTab;
  initialPhase?: string;
  project: Project;
  phasesList: string[];
  teamMembers: TeamMember[];
  onClose: () => void;
  onSaveProject: (updatedProject: Project) => void;
}

export const ProjectPlanQuickEditModal: React.FC<ProjectPlanQuickEditModalProps> = ({
  isOpen,
  initialTab = 'projeto',
  initialPhase,
  project,
  phasesList,
  teamMembers,
  onClose,
  onSaveProject
}) => {
  const [activeTab, setActiveTab] = useState<ProjectPlanEditTab>(initialTab);

  // Dados gerais do projeto
  const [name, setName] = useState(project.name || '');
  const [status, setStatus] = useState<Project['status']>(project.status || 'Ativo');
  const [responsible, setResponsible] = useState(project.responsible || '');
  const [description, setDescription] = useState(project.description || '');
  const [objective, setObjective] = useState(project.objective || '');

  // Fases e Macroatividades editáveis em rascunho
  const [draftPhases, setDraftPhases] = useState<string[]>([]);
  const [draftMacros, setDraftMacros] = useState<MacroActivity[]>([]);

  // Controles de adição rápida
  const [newPhaseName, setNewPhaseName] = useState('');
  const [selectedPhaseFilter, setSelectedPhaseFilter] = useState<string>('Todas');
  const [newMacroName, setNewMacroName] = useState('');
  const [newMacroPhase, setNewMacroPhase] = useState('');
  const [newMacroStarterMicros, setNewMacroStarterMicros] = useState('');
  const [confirmDeletePhaseIdx, setConfirmDeletePhaseIdx] = useState<number | null>(null);
  const [confirmDeleteMacroId, setConfirmDeleteMacroId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setActiveTab(initialTab);
    setName(project.name || '');
    setStatus(project.status || 'Ativo');
    setResponsible(project.responsible || '');
    setDescription(project.description || '');
    setObjective(project.objective || '');
    const initialPhases = phasesList.length > 0 ? [...phasesList] : [...(project.phases || [])];
    setDraftPhases(initialPhases);
    setDraftMacros((project.macroActivities || []).map(m => ({ ...m })));
    setNewPhaseName('');
    setNewMacroName('');
    setNewMacroStarterMicros('');
    setSelectedPhaseFilter(initialPhase && initialPhases.includes(initialPhase) ? initialPhase : 'Todas');
    setNewMacroPhase(initialPhase && initialPhases.includes(initialPhase) ? initialPhase : (initialPhases[0] || ''));
    setConfirmDeletePhaseIdx(null);
    setConfirmDeleteMacroId(null);
    setErrorMsg('');
  }, [isOpen, initialTab, initialPhase, project, phasesList]);

  if (!isOpen) return null;

  const memberOptions = teamMembers.filter(
    m => !m.isComiteGestor && m.name !== 'Comitê Gestor' && m.name !== 'Visão Geral da Equipe'
  );

  // Fase helpers
  const handleRenamePhase = (idx: number, nextName: string) => {
    const prevName = draftPhases[idx];
    const nextPhases = draftPhases.map((p, i) => (i === idx ? nextName : p));
    setDraftPhases(nextPhases);
    if (prevName && prevName !== nextName) {
      setDraftMacros(prev =>
        prev.map(m => (m.phase === prevName ? { ...m, phase: nextName } : m))
      );
      if (selectedPhaseFilter === prevName) setSelectedPhaseFilter(nextName);
      if (newMacroPhase === prevName) setNewMacroPhase(nextName);
    }
  };

  const handleMovePhase = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= draftPhases.length) return;
    const copy = [...draftPhases];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    setDraftPhases(copy);
  };

  const handleAddPhase = () => {
    const trimmed = newPhaseName.trim();
    if (!trimmed) return;
    if (draftPhases.some(p => p.toLowerCase() === trimmed.toLowerCase())) {
      setErrorMsg('Já existe uma fase com este nome.');
      return;
    }
    setErrorMsg('');
    setDraftPhases(prev => [...prev, trimmed]);
    if (!newMacroPhase) setNewMacroPhase(trimmed);
    setNewPhaseName('');
  };

  const handleRemovePhase = (idx: number) => {
    const phaseName = draftPhases[idx];
    const remainingPhases = draftPhases.filter((_, i) => i !== idx);
    setDraftPhases(remainingPhases);
    setDraftMacros(prev => prev.filter(m => m.phase !== phaseName));
    if (selectedPhaseFilter === phaseName) setSelectedPhaseFilter('Todas');
    if (newMacroPhase === phaseName) setNewMacroPhase(remainingPhases[0] || '');
    setConfirmDeletePhaseIdx(null);
  };

  // Macro helpers
  const handleAddMacro = () => {
    const trimmedName = newMacroName.trim();
    const targetPhase = newMacroPhase || draftPhases[0];
    if (!trimmedName || !targetPhase) {
      setErrorMsg('Informe o nome e a fase da nova macroatividade.');
      return;
    }
    setErrorMsg('');

    const starterNames = newMacroStarterMicros
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);

    const createdMicros = starterNames.map((microTitle, idx) => ({
      id: `mic_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
      name: microTitle,
      assignee: responsible || memberOptions[0]?.name || 'Equipe',
      dueDate: '',
      status: 'Planejado' as const,
      observations: '',
      progress: 0,
      generatesRegulatoryContent: true
    }));

    const newMacro: MacroActivity = {
      id: `macro_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name: trimmedName,
      phase: targetPhase,
      microActivities: createdMicros,
      expectedResults: '',
      decisionsList: []
    };

    setDraftMacros(prev => [...prev, newMacro]);
    setNewMacroName('');
    setNewMacroStarterMicros('');
  };

  const handleUpdateMacroField = (macroId: string, field: 'name' | 'phase' | 'expectedResults', value: string) => {
    setDraftMacros(prev =>
      prev.map(m => (m.id === macroId ? { ...m, [field]: value } : m))
    );
  };

  const handleMoveMacroInList = (macroId: string, dir: -1 | 1) => {
    const macro = draftMacros.find(m => m.id === macroId);
    if (!macro) return;

    const indicesInSamePhase: number[] = [];
    draftMacros.forEach((m, idx) => {
      if (selectedPhaseFilter === 'Todas' || m.phase === macro.phase) {
        indicesInSamePhase.push(idx);
      }
    });

    const pos = indicesInSamePhase.findIndex(idx => draftMacros[idx].id === macroId);
    const swapPos = pos + dir;
    if (pos < 0 || swapPos < 0 || swapPos >= indicesInSamePhase.length) return;

    const idxA = indicesInSamePhase[pos];
    const idxB = indicesInSamePhase[swapPos];
    const copy = [...draftMacros];
    [copy[idxA], copy[idxB]] = [copy[idxB], copy[idxA]];
    setDraftMacros(copy);
  };

  const handleDeleteMacro = (macroId: string) => {
    setDraftMacros(prev => prev.filter(m => m.id !== macroId));
    setConfirmDeleteMacroId(null);
  };

  const handleSaveAll = () => {
    const cleanName = name.trim();
    if (!cleanName) {
      setErrorMsg('O nome do projeto é obrigatório.');
      setActiveTab('projeto');
      return;
    }
    const cleanPhases = draftPhases.map(p => p.trim()).filter(Boolean);
    if (cleanPhases.length === 0) {
      setErrorMsg('O projeto precisa ter ao menos uma fase.');
      setActiveTab('fases');
      return;
    }

    const updatedProject: Project = {
      ...project,
      name: cleanName,
      status,
      responsible: responsible.trim() || project.responsible,
      description: description.trim(),
      objective: objective.trim(),
      phases: cleanPhases,
      macroActivities: draftMacros
        .filter(m => m.name.trim().length > 0)
        .map(m => ({
          ...m,
          name: m.name.trim(),
          phase: cleanPhases.includes(m.phase.trim()) ? m.phase.trim() : cleanPhases[0]
        }))
    };

    onSaveProject(updatedProject);
    onClose();
  };

  const visibleMacros = draftMacros.filter(
    m => selectedPhaseFilter === 'Todas' || m.phase === selectedPhaseFilter
  );

  return (
    <div
      className="fixed inset-0 z-[120] bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="bg-white w-full max-w-3xl rounded-3xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[88vh]"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between gap-3 shrink-0">
          <div>
            <h3 className="text-base font-black text-slate-900 tracking-tight">
              Editar Projeto e Plano
            </h3>
            <p className="text-[11px] font-semibold text-slate-500">
              Ajuste informações do projeto, fases e macroatividades de forma rápida e direta.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-6 pt-3 pb-2 border-b border-slate-100 flex items-center gap-2 shrink-0 overflow-x-auto">
          {[
            { id: 'projeto' as const, label: 'Dados do Projeto', icon: FolderKanban },
            { id: 'fases' as const, label: `Fases (${draftPhases.length})`, icon: Layers },
            { id: 'macros' as const, label: `Macroatividades (${draftMacros.length})`, icon: ListChecks }
          ].map(tab => {
            const IconComp = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-teal-700 text-white shadow-2xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80'
                }`}
              >
                <IconComp size={14} />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-4">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-2">
              <AlertTriangle size={14} /> {errorMsg}
            </div>
          )}

          {/* TAB 1: DADOS DO PROJETO */}
          {activeTab === 'projeto' && (
            <div className="space-y-4">
              <div>
                <label className="text-[11px] font-black text-slate-500 uppercase tracking-wider block mb-1">
                  Nome do Projeto *
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:bg-white focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-[11px] font-black text-slate-500 uppercase tracking-wider block mb-1">
                    Responsável / Coordenador
                  </label>
                  <select
                    value={responsible}
                    onChange={e => setResponsible(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:bg-white focus:border-teal-500 outline-none"
                  >
                    <option value="">Selecionar responsável...</option>
                    {memberOptions.map(m => (
                      <option key={m.id} value={m.name}>
                        {m.name}
                      </option>
                    ))}
                    {responsible && !memberOptions.some(m => m.name === responsible) && (
                      <option value={responsible}>{responsible}</option>
                    )}
                  </select>
                </div>

                <div>
                  <label className="text-[11px] font-black text-slate-500 uppercase tracking-wider block mb-1">
                    Status do Projeto
                  </label>
                  <select
                    value={status}
                    onChange={e => setStatus(e.target.value as Project['status'])}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:bg-white focus:border-teal-500 outline-none"
                  >
                    <option value="Ativo">Ativo</option>
                    <option value="Em Planejamento">Em Planejamento</option>
                    <option value="Suspenso">Suspenso</option>
                    <option value="Concluído">Concluído</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-[11px] font-black text-slate-500 uppercase tracking-wider block mb-1">
                  Descrição resumida
                </label>
                <textarea
                  value={description}
                  onChange={e => setDescription(e.target.value)}
                  rows={2}
                  placeholder="Breve descrição do candidato vacinal / escopo do projeto..."
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:bg-white focus:border-teal-500 outline-none resize-none"
                />
              </div>

              <div>
                <label className="text-[11px] font-black text-slate-500 uppercase tracking-wider block mb-1">
                  Objetivo geral
                </label>
                <textarea
                  value={objective}
                  onChange={e => setObjective(e.target.value)}
                  rows={2}
                  placeholder="Objetivo principal do projeto..."
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:bg-white focus:border-teal-500 outline-none resize-none"
                />
              </div>
            </div>
          )}

          {/* TAB 2: FASES */}
          {activeTab === 'fases' && (
            <div className="space-y-4">
              {/* Adicionar nova fase */}
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newPhaseName}
                  onChange={e => setNewPhaseName(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddPhase();
                    }
                  }}
                  placeholder="Nome da nova fase (ex.: Registro Sanitário)..."
                  className="flex-1 px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:bg-white focus:border-teal-500 outline-none"
                />
                <button
                  type="button"
                  onClick={handleAddPhase}
                  disabled={!newPhaseName.trim()}
                  className="px-4 py-2.5 bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Plus size={14} /> Adicionar fase
                </button>
              </div>

              {/* Lista de fases */}
              <div className="space-y-2">
                {draftPhases.map((phase, idx) => {
                  const macrosCount = draftMacros.filter(m => m.phase === phase).length;
                  const isConfirming = confirmDeletePhaseIdx === idx;
                  return (
                    <div
                      key={`${idx}_${phase}`}
                      className="p-3 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-2"
                    >
                      <div className="flex items-center gap-2">
                        <span className="w-6 h-6 rounded-full bg-teal-600 text-white text-[11px] font-black flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <input
                          type="text"
                          value={phase}
                          onChange={e => handleRenamePhase(idx, e.target.value)}
                          className="flex-1 px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:border-teal-500 outline-none"
                        />
                        <span className="text-[10px] font-bold text-slate-400 whitespace-nowrap px-1">
                          {macrosCount} macro{macrosCount === 1 ? '' : 's'}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleMovePhase(idx, -1)}
                            disabled={idx === 0}
                            className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                            title="Mover para cima"
                          >
                            <ArrowUp size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMovePhase(idx, 1)}
                            disabled={idx === draftPhases.length - 1}
                            className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                            title="Mover para baixo"
                          >
                            <ArrowDown size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              macrosCount > 0 ? setConfirmDeletePhaseIdx(idx) : handleRemovePhase(idx)
                            }
                            disabled={draftPhases.length <= 1}
                            className="p-1.5 rounded-lg border border-rose-100 bg-white text-rose-500 hover:bg-rose-50 disabled:opacity-40 cursor-pointer"
                            title="Remover fase"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>

                      {isConfirming && (
                        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 text-[11px] text-rose-800">
                          <span>
                            Esta fase possui <strong>{macrosCount} macroatividade(s)</strong>. Remover também as
                            macroatividades desta fase?
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => setConfirmDeletePhaseIdx(null)}
                              className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 font-bold cursor-pointer"
                            >
                              Cancelar
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemovePhase(idx)}
                              className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-bold cursor-pointer"
                            >
                              Remover
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 3: MACROATIVIDADES */}
          {activeTab === 'macros' && (
            <div className="space-y-4">
              {/* Nova macroatividade rápida */}
              <div className="p-4 rounded-2xl bg-teal-50/50 border border-teal-200/80 space-y-2.5">
                <p className="text-[11px] font-black text-teal-900 uppercase tracking-wider">
                  Adicionar nova macroatividade ao plano
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <input
                    type="text"
                    value={newMacroName}
                    onChange={e => setNewMacroName(e.target.value)}
                    placeholder="Nome da macroatividade (ex.: Estabilidade acelerada)..."
                    className="sm:col-span-6 px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 outline-none focus:border-teal-500"
                  />
                  <select
                    value={newMacroPhase}
                    onChange={e => setNewMacroPhase(e.target.value)}
                    className="sm:col-span-4 px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-700 outline-none focus:border-teal-500"
                  >
                    {draftPhases.map(ph => (
                      <option key={ph} value={ph}>
                        {ph}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleAddMacro}
                    disabled={!newMacroName.trim()}
                    className="sm:col-span-2 px-3 py-2 bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 text-white rounded-xl text-xs font-bold transition flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Plus size={14} /> Incluir
                  </button>
                </div>
                <input
                  type="text"
                  value={newMacroStarterMicros}
                  onChange={e => setNewMacroStarterMicros(e.target.value)}
                  placeholder="Opcional: microatividades iniciais separadas por vírgula (ex.: Protocolo, Execução, Relatório)"
                  className="w-full px-3 py-1.5 bg-white/90 border border-slate-200 rounded-xl text-[11px] text-slate-700 outline-none focus:border-teal-500"
                />
              </div>

              {/* Filtro por fase */}
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-black uppercase text-slate-500 tracking-wider">
                  Macroatividades cadastradas ({visibleMacros.length})
                </span>
                <select
                  value={selectedPhaseFilter}
                  onChange={e => setSelectedPhaseFilter(e.target.value)}
                  className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 outline-none"
                >
                  <option value="Todas">Todas as fases</option>
                  {draftPhases.map(ph => (
                    <option key={ph} value={ph}>
                      {ph}
                    </option>
                  ))}
                </select>
              </div>

              {/* Lista editável de macroatividades */}
              <div className="space-y-2">
                {visibleMacros.map((macro, idx) => {
                  const isConfirming = confirmDeleteMacroId === macro.id;
                  return (
                    <div
                      key={macro.id}
                      className="p-3 rounded-2xl border border-slate-200 bg-white space-y-2"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                        <div className="sm:col-span-6 flex items-center gap-2">
                          <span className="text-[11px] font-black text-slate-400 w-5 text-center shrink-0">
                            {idx + 1}
                          </span>
                          <input
                            type="text"
                            value={macro.name}
                            onChange={e => handleUpdateMacroField(macro.id, 'name', e.target.value)}
                            className="flex-1 px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:bg-white focus:border-teal-500 outline-none"
                          />
                        </div>

                        <div className="sm:col-span-4">
                          <select
                            value={macro.phase}
                            onChange={e => handleUpdateMacroField(macro.id, 'phase', e.target.value)}
                            className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-[11px] font-bold text-slate-700 focus:bg-white outline-none"
                          >
                            {draftPhases.map(ph => (
                              <option key={ph} value={ph}>
                                {ph}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="sm:col-span-2 flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => handleMoveMacroInList(macro.id, -1)}
                            disabled={idx === 0}
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                            title="Mover para cima"
                          >
                            <ArrowUp size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMoveMacroInList(macro.id, 1)}
                            disabled={idx === visibleMacros.length - 1}
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                            title="Mover para baixo"
                          >
                            <ArrowDown size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteMacroId(macro.id)}
                            className="p-1.5 rounded-lg border border-rose-100 text-rose-500 hover:bg-rose-50 cursor-pointer"
                            title="Remover macroatividade"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>

                      <div className="pl-7 flex flex-col sm:flex-row sm:items-center gap-2">
                        <input
                          type="text"
                          value={macro.expectedResults || ''}
                          onChange={e =>
                            handleUpdateMacroField(macro.id, 'expectedResults', e.target.value)
                          }
                          placeholder="Descrição / resultado esperado da macroatividade (opcional)..."
                          className="flex-1 px-2.5 py-1 bg-slate-50/70 border border-slate-200/80 rounded-lg text-[11px] text-slate-600 focus:bg-white focus:border-teal-400 outline-none"
                        />
                        <span className="text-[10px] font-bold text-slate-400 shrink-0">
                          {macro.microActivities?.length || 0} microatividades
                          {macro.executionHistory && macro.executionHistory.length > 0
                            ? ` • ${macro.executionHistory.length} no histórico`
                            : ''}
                        </span>
                      </div>

                      {isConfirming && (
                        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 text-[11px] text-rose-800">
                          <span>
                            Confirmar remoção de <strong>{macro.name}</strong>?
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteMacroId(null)}
                              className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 font-bold cursor-pointer"
                            >
                              Cancelar
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteMacro(macro.id)}
                              className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-bold cursor-pointer"
                            >
                              Remover
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}

                {visibleMacros.length === 0 && (
                  <p className="text-center text-xs text-slate-400 italic py-6">
                    Nenhuma macroatividade nesta fase. Utilize o formulário acima para incluir.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-100 bg-slate-50/70 flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-xs font-bold text-slate-700 transition cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleSaveAll}
            className="px-5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-black transition flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <Save size={14} /> Salvar alterações
          </button>
        </div>
      </div>
    </div>
  );
};
