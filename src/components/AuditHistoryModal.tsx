import React, { useEffect, useState } from 'react';
import { History, X } from 'lucide-react';
import { getStudentAuditLogs } from '../firebase/services';
import { AuditLog, StudentEnrollment } from '../types/domain';
import {
  auditActionLabel,
  formatBRL,
  formatDateTimeBR,
  roleLabel,
} from '../utils/validators';

interface AuditHistoryModalProps {
  student: StudentEnrollment | null;
  onClose: () => void;
}

export const AuditHistoryModal: React.FC<AuditHistoryModalProps> = ({
  student,
  onClose,
}) => {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!student) return;
    let active = true;
    setLoading(true);
    setError(null);

    getStudentAuditLogs(student.id)
      .then((list) => {
        if (active) setLogs(list);
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error ? err.message : 'Não foi possível carregar o histórico.',
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [student]);

  if (!student) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/45 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="audit-history-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 max-h-[85vh] flex flex-col">
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200 shrink-0">
          <div>
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-blue-700" />
              <h3 id="audit-history-title" className="text-lg font-semibold text-slate-900">
                Histórico da Matrícula
              </h3>
            </div>
            <p className="text-xs text-slate-600 mt-1">
              {student.fullName} · {student.courseName} ({formatBRL(student.coursePrice)})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar histórico"
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-4 overflow-y-auto flex-1 pr-1">
          {loading ? (
            <p className="py-8 text-center text-sm text-slate-500">
              Carregando registros de auditoria...
            </p>
          ) : error ? (
            <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800">
              {error}
            </div>
          ) : logs.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-500">
              Ainda não há eventos registrados nesta matrícula. Novas ações aparecerão aqui automaticamente.
            </div>
          ) : (
            <ol className="divide-y divide-slate-100">
              {logs.map((item) => (
                <li key={item.id} className="py-3.5 first:pt-1 last:pb-1">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-sm font-medium text-slate-900">
                      {auditActionLabel(item.action)}
                    </span>
                    <span className="text-xs font-mono tabular-nums text-slate-400 shrink-0">
                      {formatDateTimeBR(item.createdAt)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                    {item.summary}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Por {item.actorName} · {roleLabel(item.actorRole)}
                  </p>
                </li>
              ))}
            </ol>
          )}
        </div>

        <div className="pt-4 mt-4 border-t border-slate-200 flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 border border-slate-300 text-slate-700 text-sm font-medium rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};
