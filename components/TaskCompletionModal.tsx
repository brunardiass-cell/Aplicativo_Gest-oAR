import React, { useState, useEffect } from 'react';
import { Task } from '../types';
import { X, Check, Clock, Calendar, MessageSquare, ArrowLeft } from 'lucide-react';

type CompletionChoice = 'keep_7_days' | 'hide_immediately';
type ModalStep = 'visibility' | 'ask_note' | 'write_note';

interface TaskCompletionModalProps {
  isOpen: boolean;
  task: Task | null;
  onClose: () => void;
  onConfirm: (choice: CompletionChoice, completionNote?: string) => void;
}

export const TaskCompletionModal: React.FC<TaskCompletionModalProps> = ({
  isOpen,
  task,
  onClose,
  onConfirm
}) => {
  const [step, setStep] = useState<ModalStep>('visibility');
  const [selectedChoice, setSelectedChoice] = useState<CompletionChoice | null>(null);
  const [completionNote, setCompletionNote] = useState('');

  useEffect(() => {
    if (isOpen) {
      setStep('visibility');
      setSelectedChoice(null);
      setCompletionNote('');
    }
  }, [isOpen, task?.id]);

  if (!isOpen || !task) return null;

  const handleSelectVisibility = (choice: CompletionChoice) => {
    setSelectedChoice(choice);
    setStep('ask_note');
  };

  const handleCompleteWithoutNote = () => {
    if (!selectedChoice) return;
    onConfirm(selectedChoice);
  };

  const handleCompleteWithNote = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!selectedChoice) return;
    const trimmed = completionNote.trim();
    if (!trimmed) return;
    onConfirm(selectedChoice, trimmed);
  };

  return (
    <div 
      className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div 
        className="bg-white rounded-3xl shadow-2xl border border-slate-100 w-full max-w-md p-6 sm:p-7 relative overflow-hidden animate-in zoom-in-95 duration-200"
        onClick={e => e.stopPropagation()}
      >
        {/* Botão Fechar (X) superior direito */}
        <button
          type="button"
          onClick={onClose}
          className="absolute top-5 right-5 p-1.5 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition"
          aria-label="Fechar"
        >
          <X size={20} />
        </button>

        {step === 'visibility' && (
          <>
            {/* Ícone de Sucesso Centralizado */}
            <div className="flex justify-center mb-4">
              <div className="w-16 h-16 rounded-full bg-[#00ba88] text-white flex items-center justify-center shadow-md">
                <Check size={34} strokeWidth={3} />
              </div>
            </div>

            {/* Cabeçalho */}
            <div className="text-center mb-5">
              <h3 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                Tarefa concluída!
              </h3>
              <p className="text-sm font-semibold text-slate-500 mt-1">
                O que você quer fazer agora?
              </p>
            </div>

            {/* Título da Atividade em Destaque */}
            <div className="w-full px-4 py-3 bg-slate-50/90 border border-slate-200/80 rounded-2xl mb-5 text-center">
              <p className="text-xs sm:text-sm font-bold text-slate-700 italic truncate" title={task.activity}>
                "{task.activity}"
              </p>
            </div>

            {/* Opções de Exibição */}
            <div className="space-y-3 mb-6">
              {/* Opção 1: Mostrar por mais 7 dias */}
              <button
                type="button"
                onClick={() => handleSelectVisibility('keep_7_days')}
                className="w-full text-left p-4 rounded-2xl border-2 border-blue-500 bg-blue-50/20 hover:bg-blue-50/40 hover:border-blue-600 transition flex items-start gap-3.5 group shadow-2xs"
              >
                <div className="w-10 h-10 rounded-full bg-[#1b64f2] text-white flex items-center justify-center shrink-0 shadow-sm group-hover:scale-105 transition">
                  <Clock size={20} strokeWidth={2.5} />
                </div>
                <div className="flex-1 min-w-0">
                  <h4 className="text-sm font-black text-slate-900 leading-snug">
                    Mostrar por mais 7 dias
                  </h4>
                  <p className="text-xs font-medium text-slate-500 mt-0.5 leading-relaxed">
                    A tarefa continua aparecendo na lista e será arquivada automaticamente depois de 7 dias.
                  </p>
                </div>
              </button>

              {/* Opção 2: Concluir e não mostrar mais */}
              <button
                type="button"
                onClick={() => handleSelectVisibility('hide_immediately')}
                className="w-full text-left p-4 rounded-2xl border border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70 transition flex items-start gap-3.5 group"
              >
                <div className="w-10 h-10 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center shrink-0 border border-slate-200 group-hover:scale-105 transition">
                  <Calendar size={18} strokeWidth={2.2} />
                </div>
                <div className="flex-1 min-w-0">
                  <h4 className="text-sm font-black text-slate-900 leading-snug">
                    Concluir e não mostrar mais
                  </h4>
                  <p className="text-xs font-medium text-slate-500 mt-0.5 leading-relaxed">
                    A tarefa será movida para o histórico imediatamente.
                  </p>
                </div>
              </button>
            </div>

            {/* Botão Cancelar */}
            <button
              type="button"
              onClick={onClose}
              className="w-full py-3.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-2xl text-sm font-black transition tracking-wide text-center active:scale-[0.99]"
            >
              Cancelar
            </button>
          </>
        )}

        {step === 'ask_note' && (
          <>
            {/* Ícone de Nota Centralizado */}
            <div className="flex justify-center mb-4">
              <div className="w-16 h-16 rounded-full bg-[#008779] text-white flex items-center justify-center shadow-md">
                <MessageSquare size={30} strokeWidth={2.3} />
              </div>
            </div>

            {/* Cabeçalho */}
            <div className="text-center mb-5">
              <h3 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                Deixar nota de conclusão?
              </h3>
              <p className="text-sm font-semibold text-slate-500 mt-1">
                Se desejar, a nota ficará registrada nas notas de atualização desta atividade.
              </p>
            </div>

            {/* Título da Atividade em Destaque */}
            <div className="w-full px-4 py-3 bg-slate-50/90 border border-slate-200/80 rounded-2xl mb-5 text-center">
              <p className="text-xs sm:text-sm font-bold text-slate-700 italic truncate" title={task.activity}>
                "{task.activity}"
              </p>
            </div>

            {/* Opções Sim / Não */}
            <div className="space-y-3 mb-5">
              <button
                type="button"
                onClick={() => setStep('write_note')}
                className="w-full text-left p-4 rounded-2xl border-2 border-[#008779] bg-teal-50/30 hover:bg-teal-50/60 transition flex items-start gap-3.5 group shadow-2xs"
              >
                <div className="w-10 h-10 rounded-full bg-[#008779] text-white flex items-center justify-center shrink-0 shadow-sm group-hover:scale-105 transition">
                  <MessageSquare size={19} strokeWidth={2.4} />
                </div>
                <div className="flex-1 min-w-0">
                  <h4 className="text-sm font-black text-slate-900 leading-snug">
                    Sim, escrever nota de conclusão
                  </h4>
                  <p className="text-xs font-medium text-slate-500 mt-0.5 leading-relaxed">
                    Abrir espaço para registrar detalhes sobre a conclusão nas notas de atualização.
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={handleCompleteWithoutNote}
                className="w-full text-left p-4 rounded-2xl border border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70 transition flex items-start gap-3.5 group"
              >
                <div className="w-10 h-10 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center shrink-0 border border-slate-200 group-hover:scale-105 transition">
                  <Check size={19} strokeWidth={2.5} />
                </div>
                <div className="flex-1 min-w-0">
                  <h4 className="text-sm font-black text-slate-900 leading-snug">
                    Não, concluir sem nota
                  </h4>
                  <p className="text-xs font-medium text-slate-500 mt-0.5 leading-relaxed">
                    Finalizar a atividade mantendo apenas o registro automático de conclusão.
                  </p>
                </div>
              </button>
            </div>

            {/* Rodapé Voltar / Cancelar */}
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setStep('visibility')}
                className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-2xl text-sm font-black transition flex items-center justify-center gap-1.5"
              >
                <ArrowLeft size={15} /> Voltar
              </button>
              <button
                type="button"
                onClick={onClose}
                className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-2xl text-sm font-black transition"
              >
                Cancelar
              </button>
            </div>
          </>
        )}

        {step === 'write_note' && (
          <form onSubmit={handleCompleteWithNote}>
            {/* Ícone de Nota Centralizado */}
            <div className="flex justify-center mb-4">
              <div className="w-16 h-16 rounded-full bg-[#008779] text-white flex items-center justify-center shadow-md">
                <MessageSquare size={30} strokeWidth={2.3} />
              </div>
            </div>

            {/* Cabeçalho */}
            <div className="text-center mb-4">
              <h3 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                Nota de conclusão
              </h3>
              <p className="text-xs sm:text-sm font-semibold text-slate-500 mt-1">
                Escreva algo sobre a conclusão desta atividade. Ficará salva nas notas de atualização.
              </p>
            </div>

            {/* Título da Atividade em Destaque */}
            <div className="w-full px-4 py-2.5 bg-slate-50/90 border border-slate-200/80 rounded-2xl mb-4 text-center">
              <p className="text-xs font-bold text-slate-700 italic truncate" title={task.activity}>
                "{task.activity}"
              </p>
            </div>

            {/* Espaço para escrever a nota */}
            <div className="mb-5">
              <label className="block text-[11px] font-black text-slate-600 uppercase tracking-wider mb-1.5 ml-1">
                Detalhes da conclusão
              </label>
              <textarea
                autoFocus
                rows={4}
                value={completionNote}
                onChange={(e) => setCompletionNote(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                    e.preventDefault();
                    handleCompleteWithNote();
                  }
                }}
                placeholder="Descreva o resultado, encaminhamento ou observações sobre a conclusão desta atividade..."
                className="w-full p-3.5 bg-slate-50 focus:bg-white border border-slate-200 focus:border-[#008779] rounded-2xl text-xs sm:text-sm font-medium text-slate-800 placeholder-slate-400 outline-none focus:ring-2 focus:ring-[#008779]/20 transition resize-none"
              />
            </div>

            {/* Botões de ação */}
            <div className="space-y-2.5">
              <button
                type="submit"
                disabled={!completionNote.trim()}
                className="w-full py-3.5 bg-[#008779] hover:bg-[#007367] disabled:opacity-40 text-white rounded-2xl text-sm font-black transition tracking-wide text-center shadow-sm active:scale-[0.99] flex items-center justify-center gap-2"
              >
                <Check size={18} strokeWidth={3} /> Salvar nota e concluir
              </button>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setStep('ask_note')}
                  className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-2xl text-xs sm:text-sm font-black transition flex items-center justify-center gap-1.5"
                >
                  <ArrowLeft size={15} /> Voltar
                </button>
                <button
                  type="button"
                  onClick={handleCompleteWithoutNote}
                  className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-2xl text-xs sm:text-sm font-bold transition"
                >
                  Concluir sem nota
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

