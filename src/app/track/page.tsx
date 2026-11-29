'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';

interface WorkflowStep {
  stepId: string;
  department: string;
  actionRequired: string;
  status: 'COMPLETED' | 'IN_PROGRESS' | 'PENDING' | 'REJECTED';
  assignedOfficer: string;
  slaDeadline: string;
  completedAt?: string;
  notes?: string;
}

interface UATNRecord {
  uatn: string;
  citizenName: string;
  applicationType: string;
  submittedAt: string;
  currentStepIndex: number;
  overallStatus: string;
  steps: WorkflowStep[];
}

export default function UnifiedTrackingPage() {
  const [inputUatn, setInputUatn] = useState('UATN-2026-88421');
  const [record, setRecord] = useState<UATNRecord | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchUatn('UATN-2026-88421');
  }, []);

  const fetchUatn = async (code: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/interop/track?uatn=${encodeURIComponent(code)}`);
      const data = await res.json();
      if (data.success && data.record) {
        setRecord(data.record);
      } else {
        setError('UATN tracking record not found. Please verify tracking ID.');
      }
    } catch {
      setError('Unable to fetch tracking record.');
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (inputUatn.trim()) fetchUatn(inputUatn.trim());
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#060c16] text-slate-900 dark:text-white p-4 md:p-8 font-sans">
      <div className="max-w-3xl mx-auto space-y-4">
        
        {/* Navigation & Header */}
        <div className="flex items-center justify-between border-b border-black/10 dark:border-white/10 pb-3">
          <Link href="/" className="flex items-center gap-1.5 text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white text-xs font-bold transition">
            <span className="material-symbols-outlined text-sm">arrow_back</span> Back to Portal
          </Link>
          <div className="flex items-center gap-2">
            <span className="bg-[#138808]/10 text-[#138808] border border-[#138808]/20 text-[10px] font-bold px-2.5 py-0.5 rounded-full flex items-center gap-1">
              <span className="material-symbols-outlined text-xs">verified</span> Single Window UATN
            </span>
          </div>
        </div>

        {/* Search Bar */}
        <div className="bg-white dark:bg-white/[0.03] border border-black/10 dark:border-white/10 rounded-2xl p-5 shadow-sm">
          <h1 className="text-base font-black text-slate-900 dark:text-white mb-1 flex items-center gap-2">
            <span className="material-symbols-outlined text-[#138808] text-xl">hub</span>
            Interoperable Multi-Agency Application Tracker
          </h1>
          <p className="text-[11px] text-slate-500 dark:text-gray-400 mb-3 leading-relaxed">
            Track multi-department workflows (Revenue ➔ Agriculture ➔ DISCOM ➔ Panchayat) under a single Unified Application Tracking Number (UATN).
          </p>

          <form onSubmit={handleSearch} className="flex gap-2">
            <div className="relative flex-1">
              <span className="material-symbols-outlined text-slate-400 text-sm absolute left-3 top-2.5">search</span>
              <input
                type="text"
                value={inputUatn}
                onChange={(e) => setInputUatn(e.target.value)}
                placeholder="Enter UATN (e.g. UATN-2026-88421)"
                className="w-full bg-slate-50 dark:bg-slate-900 border border-black/10 dark:border-white/10 rounded-xl py-2 pl-9 pr-3 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#138808]"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 bg-[#138808] hover:bg-[#0f6c06] text-white rounded-xl text-xs font-bold transition flex items-center gap-1 shadow-sm disabled:opacity-50"
            >
              {loading ? 'Searching...' : 'Track UATN'}
            </button>
          </form>
        </div>

        {error && (
          <div className="bg-red-500/10 border border-red-500/20 text-red-500 p-3 rounded-xl text-xs flex items-center gap-2 font-bold">
            <span className="material-symbols-outlined text-base">error</span> {error}
          </div>
        )}

        {/* Record Results Display */}
        {record && (
          <div className="bg-white dark:bg-white/[0.03] border border-black/10 dark:border-white/10 rounded-2xl p-5 space-y-4 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-black/10 dark:border-white/10 pb-3 gap-2">
              <div>
                <span className="text-[10px] font-mono text-[#138808] bg-[#138808]/10 border border-[#138808]/20 px-2 py-0.5 rounded font-bold">
                  {record.uatn}
                </span>
                <h2 className="text-sm font-black text-slate-900 dark:text-white mt-1">{record.applicationType}</h2>
                <p className="text-[11px] text-slate-500 dark:text-gray-400">
                  Beneficiary: <strong className="text-slate-800 dark:text-white">{record.citizenName}</strong> • Submitted: {new Date(record.submittedAt).toLocaleDateString()}
                </p>
              </div>

              <div className="self-start sm:self-auto bg-slate-50 dark:bg-white/[0.02] border border-black/5 dark:border-white/5 px-3 py-1.5 rounded-xl text-right">
                <span className="text-[9px] text-slate-400 uppercase block font-bold">Workflow Status</span>
                <span className="text-xs font-black text-[#138808]">{record.overallStatus.replace('_', ' ')}</span>
              </div>
            </div>

            {/* Inter-Departmental Multi-Step Pipeline */}
            <div>
              <h3 className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider mb-3 flex items-center gap-1.5">
                <span className="material-symbols-outlined text-sm text-[#138808]">timeline</span>
                Cross-Department Approval Pipeline
              </h3>

              <div className="space-y-3">
                {record.steps.map((step, idx) => {
                  const isCompleted = step.status === 'COMPLETED';
                  const isInProgress = step.status === 'IN_PROGRESS';

                  return (
                    <div
                      key={step.stepId}
                      className={`relative pl-7 pb-3 border-l-2 ${
                        idx === record.steps.length - 1
                          ? 'border-transparent'
                          : isCompleted
                            ? 'border-[#138808]'
                            : 'border-slate-200 dark:border-white/10'
                      }`}
                    >
                      {/* Status Dot */}
                      <div className={`absolute -left-3 top-0 w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                        isCompleted
                          ? 'bg-[#138808] text-white'
                          : isInProgress
                            ? 'bg-blue-600 text-white animate-pulse'
                            : 'bg-slate-200 dark:bg-white/10 text-slate-500'
                      }`}>
                        {isCompleted ? (
                          <span className="material-symbols-outlined text-sm">check</span>
                        ) : (
                          <span>{idx + 1}</span>
                        )}
                      </div>

                      <div className="bg-slate-50 dark:bg-white/[0.02] border border-black/5 dark:border-white/5 rounded-xl p-3">
                        <div className="flex items-start justify-between mb-1 gap-2">
                          <h4 className="text-xs font-bold text-slate-900 dark:text-white">{step.department}</h4>
                          <span className={`text-[9px] font-bold px-2 py-0.5 rounded ${
                            isCompleted
                              ? 'bg-green-500/10 text-green-600'
                              : isInProgress
                                ? 'bg-blue-500/10 text-blue-600'
                                : 'bg-slate-200 dark:bg-white/10 text-slate-500'
                          }`}>
                            {step.status}
                          </span>
                        </div>

                        <p className="text-[11px] text-slate-600 dark:text-gray-300 mb-2 leading-relaxed">{step.actionRequired}</p>

                        <div className="grid grid-cols-2 gap-2 text-[10px] text-slate-500 pt-2 border-t border-black/5 dark:border-white/5">
                          <div>Assigned Officer: <strong className="text-slate-800 dark:text-gray-200">{step.assignedOfficer}</strong></div>
                          <div className="flex items-center gap-1">
                            <span className="material-symbols-outlined text-xs text-amber-500">schedule</span>
                            SLA: {new Date(step.slaDeadline).toLocaleDateString()}
                          </div>
                        </div>

                        {step.notes && (
                          <p className="text-[10px] text-[#138808] bg-[#138808]/10 p-2 rounded-lg border border-[#138808]/20 mt-2 italic">
                            "{step.notes}"
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

          </div>
        )}

      </div>
    </div>
  );
}
