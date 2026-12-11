import React, { useState, useEffect } from 'react';
import {
  X,
  RotateCcw,
  History,
  CheckCircle2,
  FileText,
  ExternalLink,
  AlertCircle,
  Calendar,
  User,
  ChevronDown,
  ChevronUp,
  Bookmark,
  Layers
} from 'lucide-react';
import {
  MacroActivity,
  MacroExecutionRecord,
  MacroExecutionStatus,
  MicroActivity,
  PlanDecisionItem
} from '../types';

interface MacroExecutionHistoryModalProps {
  isOpen: boolean;
  mode: 'start' | 'history';
  macroName: string;
  phaseName: string;
  macro?: MacroActivity;
  currentMicroActivities: MicroActivity[];
  currentDecisions: PlanDecisionItem[];
  currentEvidencesCount: number;
  isCurrentCompleted: boolean;
  onClose: () => void;
  onSwitchMode: (mode: 'start' | 'history') => void;
  onStartNewExecution: (repeatReason: string, previousStatus: 'Substituída' | 'Em reavaliação') => void;
  onUpdatePastExecutionStatus: (executionId: string, newStatus: 'Substituída' | 'Em reavaliação') => void;
}

const formatDateTimeBR = (iso?: string): string => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  });
};

const formatDateBR = (dateStr?: string): string => {
  if (!dateStr) return '—';
  const clean = dateStr.slice(0, 10);
  const d = new Date(`${clean}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('pt-BR');
};

const getStatusBadgeClasses = (status: MacroExecutionStatus) => {
  if (status === 'Vigente') {
    return 'bg-emerald-100 text-emerald-800 border-emerald-200';
  }
  if (status === 'Em reavaliação') {
    return 'bg-amber-100 text-amber-800 border-amber-200';
  }
  return 'bg-slate-100 text-slate-600 border-slate-200';
};

export const MacroExecutionHistoryModal: React.FC<MacroExecutionHistoryModalProps> = ({
  isOpen,
  mode,
  macroName,
  phaseName,
  macro,
  currentMicroActivities,
  currentDecisions,
  currentEvidencesCount,
  isCurrentCompleted,
  onClose,
  onSwitchMode,
  onStartNewExecution,
  onUpdatePastExecutionStatus
}) => {
  const [repeatReason, setRepeatReason] = useState('');
  const [previousStatus, setPreviousStatus] = useState<'Substituída' | 'Em reavaliação'>('Substituída');
  const [reasonError, setReasonError] = useState('');
  const [expandedExecId, setExpandedExecId] = useState<string | null>(null);
  const [innerTabByExec, setInnerTabByExec] = useState<Record<string, 'atividades' | 'decisoes' | 'evidencias'>>({});

  const historyList: MacroExecutionRecord[] = [...(macro?.executionHistory || [])].sort(
    (a, b) => b.executionNumber - a.executionNumber
  );
  const currentExecutionNumber =
    macro?.currentExecutionNumber ?? (historyList.length > 0 ? historyList[0].executionNumber + 1 : 1);

  useEffect(() => {
    if (isOpen) {
      setRepeatReason('');
      setPreviousStatus('Substituída');
      setReasonError('');
      if (mode === 'history' && historyList.length > 0) {
        setExpandedExecId(historyList[0].id);
      }
    }
  }, [isOpen, mode, macro?.id]);

  if (!isOpen) return null;

  const handleConfirmStart = () => {
    const trimmed = repeatReason.trim();
    if (!trimmed) {
      setReasonError('Informe brevemente o motivo da repetição para registrar no histórico.');
      return;
    }
    onStartNewExecution(trimmed, previousStatus);
  };

  return (
    <div
      className="fixed inset-0 z-[120] bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className={`bg-white w-full rounded-3xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[88vh] ${
          mode === 'start' ? 'max-w-lg' : 'max-w-3xl'
        }`}
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
              mode === 'start' ? 'bg-teal-100 text-teal-700' : 'bg-blue-100 text-blue-700'
            }`}>
              {mode === 'start' ? <RotateCcw size={18} /> : <History size={18} />}
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-black text-slate-900 tracking-tight truncate">
                {mode === 'start'
                  ? `Iniciar Nova Execução (Execução ${currentExecutionNumber + 1})`
                  : 'Histórico de Execuções da Etapa'}
              </h3>
              <p className="text-[11px] font-semibold text-slate-500 truncate">
                {phaseName} • <strong className="text-slate-700">{macroName}</strong>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition cursor-pointer shrink-0"
            title="Fechar"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        {mode === 'start' ? (
          <div className="p-6 space-y-4 overflow-y-auto">
            <div className="p-3.5 rounded-2xl bg-teal-50/70 border border-teal-200/80 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-black text-teal-900">
                <CheckCircle2 size={14} className="text-teal-600 shrink-0" />
                <span>A Execução {currentExecutionNumber} será preservada integralmente</span>
              </div>
              <p className="text-[11px] text-teal-800/90 leading-relaxed">
                Todos os registros atuais (<strong>{currentMicroActivities.length} atividades</strong>,{' '}
                <strong>{currentDecisions.length} decisões</strong> e{' '}
                <strong>{currentEvidencesCount} documentos/evidências</strong>) serão arquivados no histórico sem
                exclusão. A nova execução abrirá a etapa limpa para um novo ciclo.
              </p>
            </div>

            <div className="space-y-2">
              <label className="text-[11px] font-black text-slate-600 uppercase tracking-wider block">
                Classificação da Execução {currentExecutionNumber} (anterior)
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                {(['Substituída', 'Em reavaliação'] as const).map(opt => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setPreviousStatus(opt)}
                    className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
                      previousStatus === opt
                        ? opt === 'Substituída'
                          ? 'border-slate-700 bg-slate-900 text-white shadow-xs'
                          : 'border-amber-500 bg-amber-50 text-amber-950 ring-1 ring-amber-300'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span className="text-xs font-black block">{opt}</span>
                    <span
                      className={`text-[10px] block mt-0.5 ${
                        previousStatus === opt && opt === 'Substituída'
                          ? 'text-slate-300'
                          : 'text-slate-500'
                      }`}
                    >
                      {opt === 'Substituída'
                        ? 'Encerrada e substituída pela nova execução'
                        : 'Mantida em análise técnica comparativa'}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-black text-slate-600 uppercase tracking-wider block">
                Motivo da repetição *
              </label>
              <textarea
                value={repeatReason}
                onChange={e => {
                  setRepeatReason(e.target.value);
                  if (reasonError) setReasonError('');
                }}
                rows={3}
                placeholder="Ex.: Repetição do ensaio com nova formulação adjuvante / ajuste de protocolo após revisão técnica..."
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-2xl text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:outline-hidden focus:bg-white focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 resize-none"
                autoFocus
              />
              {reasonError && (
                <p className="text-[11px] font-bold text-rose-600 flex items-center gap-1">
                  <AlertCircle size={12} /> {reasonError}
                </p>
              )}
            </div>
          </div>
        ) : (
          <div className="p-6 space-y-4 overflow-y-auto">
            {/* Execução Vigente */}
            <div className="p-4 rounded-2xl border border-emerald-200 bg-emerald-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-black text-slate-900">
                    Execução {currentExecutionNumber}
                  </span>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${getStatusBadgeClasses('Vigente')}`}>
                    Vigente
                  </span>
                  {macro?.currentExecutionStartedAt && (
                    <span className="text-[11px] text-slate-500 font-semibold flex items-center gap-1">
                      <Calendar size={11} /> Iniciada em {formatDateTimeBR(macro.currentExecutionStartedAt)}
                    </span>
                  )}
                  {macro?.currentExecutionStartedBy && (
                    <span className="text-[11px] text-slate-500 font-semibold flex items-center gap-1">
                      <User size={11} /> {macro.currentExecutionStartedBy}
                    </span>
                  )}
                </div>
                {macro?.currentExecutionReason && (
                  <p className="text-xs text-slate-700">
                    <strong className="text-slate-800">Motivo:</strong> {macro.currentExecutionReason}
                  </p>
                )}
              </div>

              {isCurrentCompleted && (
                <button
                  type="button"
                  onClick={() => onSwitchMode('start')}
                  className="px-3 py-1.5 bg-teal-700 hover:bg-teal-800 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shrink-0 cursor-pointer self-start sm:self-center"
                >
                  <RotateCcw size={13} /> Nova execução
                </button>
              )}
            </div>

            {/* Lista de Execuções Anteriores */}
            {historyList.length === 0 ? (
              <div className="p-10 text-center rounded-2xl border border-dashed border-slate-200 text-slate-400 space-y-2">
                <History size={28} className="mx-auto text-slate-300" />
                <p className="text-xs font-bold">Nenhuma execução anterior registrada para esta etapa.</p>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                  Execuções Anteriores Preservadas ({historyList.length})
                </p>

                {historyList.map(exec => {
                  const isExpanded = expandedExecId === exec.id;
                  const activeInnerTab = innerTabByExec[exec.id] || 'atividades';
                  const completedMicros = (exec.microActivities || []).filter(
                    m => m.status === 'Concluído e aprovado' || m.status === 'Concluído com restrições'
                  ).length;
                  const decidedCount = (exec.decisionsList || []).filter(
                    d => d.status === 'Decidido' || d.status === 'Validado'
                  ).length;
                  const evidencesList = exec.evidences || [];

                  return (
                    <div
                      key={exec.id}
                      className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-2xs"
                    >
                      {/* Accordion Header */}
                      <div
                        onClick={() => setExpandedExecId(isExpanded ? null : exec.id)}
                        className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer hover:bg-slate-50/80 transition"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-black text-slate-900">
                              Execução {exec.executionNumber}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${getStatusBadgeClasses(
                                exec.status
                              )}`}
                            >
                              {exec.status}
                            </span>
                            <span className="text-[11px] text-slate-500 font-semibold">
                              Encerrada em {formatDateTimeBR(exec.endedAt)}
                            </span>
                            {exec.archivedBy && (
                              <span className="text-[11px] text-slate-400 font-semibold">
                                • por {exec.archivedBy}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-600">
                            <strong className="text-slate-700">Motivo da repetição:</strong> {exec.repeatReason}
                          </p>
                          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 font-semibold pt-0.5">
                            <span>
                              {completedMicros}/{exec.microActivities?.length || 0} atividades concluídas
                            </span>
                            <span>•</span>
                            <span>
                              {decidedCount}/{exec.decisionsList?.length || 0} decisões
                            </span>
                            <span>•</span>
                            <span>{evidencesList.length} documentos/evidências</span>
                          </div>
                        </div>

                        <div
                          className="flex items-center gap-2 shrink-0"
                          onClick={e => e.stopPropagation()}
                        >
                          <select
                            value={exec.status === 'Em reavaliação' ? 'Em reavaliação' : 'Substituída'}
                            onChange={e =>
                              onUpdatePastExecutionStatus(
                                exec.id,
                                e.target.value as 'Substituída' | 'Em reavaliação'
                              )
                            }
                            className="px-2.5 py-1 bg-slate-50 border border-slate-200 rounded-xl text-[11px] font-bold text-slate-700 outline-none focus:border-blue-400 cursor-pointer"
                            title="Alterar classificação desta execução anterior"
                          >
                            <option value="Substituída">Substituída</option>
                            <option value="Em reavaliação">Em reavaliação</option>
                          </select>

                          <button
                            type="button"
                            onClick={() => setExpandedExecId(isExpanded ? null : exec.id)}
                            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                            title={isExpanded ? 'Recolher' : 'Consultar detalhes'}
                          >
                            {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                          </button>
                        </div>
                      </div>

                      {/* Expanded Details (Read-Only Snapshot) */}
                      {isExpanded && (
                        <div className="border-t border-slate-100 p-4 bg-slate-50/40 space-y-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {[
                              { id: 'atividades' as const, label: `Atividades (${exec.microActivities?.length || 0})` },
                              { id: 'decisoes' as const, label: `Decisões (${exec.decisionsList?.length || 0})` },
                              { id: 'evidencias' as const, label: `Documentos e Evidências (${evidencesList.length})` }
                            ].map(tab => (
                              <button
                                key={tab.id}
                                type="button"
                                onClick={() =>
                                  setInnerTabByExec(prev => ({ ...prev, [exec.id]: tab.id }))
                                }
                                className={`px-3 py-1 rounded-xl text-[11px] font-bold transition cursor-pointer ${
                                  activeInnerTab === tab.id
                                    ? 'bg-slate-900 text-white'
                                    : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                                }`}
                              >
                                {tab.label}
                              </button>
                            ))}
                          </div>

                          {activeInnerTab === 'atividades' && (
                            <div className="space-y-2">
                              {(exec.microActivities || []).length === 0 ? (
                                <p className="text-xs text-slate-400 italic py-2">
                                  Nenhuma atividade registrada nesta execução.
                                </p>
                              ) : (
                                (exec.microActivities || []).map((mic, idx) => {
                                  const link = mic.documentLink || mic.reportLink || mic.evidenceUrl;
                                  return (
                                    <div
                                      key={mic.id || idx}
                                      className="p-3 rounded-xl bg-white border border-slate-200/80 flex flex-col sm:flex-row sm:items-start justify-between gap-2"
                                    >
                                      <div className="space-y-1 min-w-0">
                                        <div className="flex flex-wrap items-center gap-2">
                                          <span className="text-xs font-bold text-slate-800">{mic.name}</span>
                                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-700">
                                            {mic.status}
                                          </span>
                                        </div>
                                        {mic.observations && (
                                          <p className="text-[11px] text-slate-600 leading-relaxed whitespace-pre-line">
                                            {mic.observations}
                                          </p>
                                        )}
                                        <div className="flex flex-wrap items-center gap-3 text-[10px] text-slate-400 font-semibold">
                                          <span>Resp.: {mic.assignee || '—'}</span>
                                          {mic.completionDate && (
                                            <span>Conclusão: {formatDateBR(mic.completionDate)}</span>
                                          )}
                                          {!mic.completionDate && mic.dueDate && (
                                            <span>Prazo: {formatDateBR(mic.dueDate)}</span>
                                          )}
                                        </div>
                                      </div>

                                      {link && (
                                        <a
                                          href={link}
                                          target="_blank"
                                          rel="noreferrer"
                                          className="px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 text-[11px] font-bold flex items-center gap-1 shrink-0 self-start"
                                        >
                                          <ExternalLink size={11} /> Evidência
                                        </a>
                                      )}
                                    </div>
                                  );
                                })
                              )}
                            </div>
                          )}

                          {activeInnerTab === 'decisoes' && (
                            <div className="space-y-2">
                              {(exec.decisionsList || []).length === 0 ? (
                                <p className="text-xs text-slate-400 italic py-2">
                                  Nenhuma decisão registrada nesta execução.
                                </p>
                              ) : (
                                (exec.decisionsList || []).map((dec, idx) => (
                                  <div
                                    key={dec.id || idx}
                                    className="p-3 rounded-xl bg-white border border-slate-200/80 space-y-1.5"
                                  >
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                                        <Bookmark size={12} className="text-blue-600 shrink-0" />
                                        {dec.question}
                                      </span>
                                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-700">
                                        {dec.status || 'Pendente'}
                                      </span>
                                    </div>
                                    {dec.decision && (
                                      <p className="text-[11px] text-slate-700">
                                        <strong>Decisão:</strong> {dec.decision}
                                      </p>
                                    )}
                                    {dec.justification && (
                                      <p className="text-[11px] text-slate-600">
                                        <strong>Justificativa:</strong> {dec.justification}
                                      </p>
                                    )}
                                    <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-400 font-semibold">
                                      <span>
                                        {dec.responsible ? `Resp.: ${dec.responsible}` : 'Sem responsável'}
                                        {dec.date ? ` • ${formatDateBR(dec.date)}` : ''}
                                      </span>
                                      {(dec.evidenceLink || dec.sharepointDocUrl) && (
                                        <a
                                          href={dec.evidenceLink || dec.sharepointDocUrl}
                                          target="_blank"
                                          rel="noreferrer"
                                          className="text-blue-600 hover:underline flex items-center gap-1 font-bold"
                                        >
                                          <ExternalLink size={10} /> Abrir documento
                                        </a>
                                      )}
                                    </div>
                                  </div>
                                ))
                              )}
                            </div>
                          )}

                          {activeInnerTab === 'evidencias' && (
                            <div className="space-y-2">
                              {exec.completionExplanation && (
                                <div className="p-3 rounded-xl bg-white border border-slate-200/80 text-[11px] text-slate-700">
                                  <strong className="text-slate-900">Resultado / Síntese:</strong>{' '}
                                  {exec.completionExplanation}
                                </div>
                              )}
                              {evidencesList.length === 0 ? (
                                <p className="text-xs text-slate-400 italic py-2">
                                  Nenhum documento ou evidência vinculada nesta execução.
                                </p>
                              ) : (
                                evidencesList.map((ev, idx) => (
                                  <div
                                    key={ev.id || idx}
                                    className="p-3 rounded-xl bg-white border border-slate-200/80 flex items-center justify-between gap-3"
                                  >
                                    <div className="min-w-0 space-y-0.5">
                                      <div className="flex items-center gap-1.5">
                                        <FileText size={13} className="text-slate-500 shrink-0" />
                                        <span className="text-xs font-bold text-slate-800 truncate">
                                          {ev.title}
                                        </span>
                                      </div>
                                      <p className="text-[10px] text-slate-500 font-semibold">
                                        {[ev.source, ev.author, ev.date ? formatDateBR(ev.date) : '']
                                          .filter(Boolean)
                                          .join(' • ')}
                                      </p>
                                      {ev.notes && (
                                        <p className="text-[11px] text-slate-600 line-clamp-2">{ev.notes}</p>
                                      )}
                                    </div>
                                    {ev.url && (
                                      <a
                                        href={ev.url}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 text-[11px] font-bold flex items-center gap-1 shrink-0"
                                      >
                                        <ExternalLink size={11} /> Abrir
                                      </a>
                                    )}
                                  </div>
                                ))
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-100 bg-slate-50/70 flex items-center justify-between gap-3 shrink-0">
          {mode === 'start' ? (
            <>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-xs font-bold text-slate-700 transition cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmStart}
                className="px-5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-black transition flex items-center gap-1.5 shadow-xs cursor-pointer"
              >
                <RotateCcw size={14} /> Iniciar Execução {currentExecutionNumber + 1}
              </button>
            </>
          ) : (
            <>
              <div className="text-[11px] text-slate-500 font-semibold flex items-center gap-1.5">
                <Layers size={13} className="text-slate-400" />
                Registros anteriores são somente leitura e preservados integralmente.
              </div>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-black text-white text-xs font-bold transition cursor-pointer"
              >
                Fechar
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
