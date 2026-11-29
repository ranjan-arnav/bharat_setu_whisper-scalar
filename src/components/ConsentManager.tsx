'use client';

import React, { useState, useEffect } from 'react';

interface ConsentToken {
  tokenId: string;
  citizenAadhaarHash: string;
  sourceDepartment: string;
  targetDepartment: string;
  dataScope: string[];
  purpose: string;
  grantedAt: string;
  expiresAt: string;
  status: 'GRANTED' | 'REVOKED' | 'EXPIRED';
}

interface ConsentManagerProps {
  isOpen: boolean;
  onClose: () => void;
  onConsentGranted?: (token: ConsentToken) => void;
  requestedSource?: string;
  requestedTarget?: string;
  requestedScope?: string[];
  purpose?: string;
}

export const ConsentManager: React.FC<ConsentManagerProps> = ({
  isOpen,
  onClose,
  onConsentGranted,
  requestedSource = 'DIGILOCKER',
  requestedTarget = 'AGRICULTURE',
  requestedScope = ['INCOME_CERTIFICATE', 'LAND_RECORD_8A'],
  purpose = 'Verification for Government Subsidy & Interoperable Service Dispatch'
}) => {
  const [tokens, setTokens] = useState<ConsentToken[]>([]);
  const [loading, setLoading] = useState(false);
  const [granting, setGranting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      fetchTokens();
    }
  }, [isOpen]);

  const fetchTokens = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/interop/consent?citizenHash=b4e2f1***9921');
      const data = await res.json();
      if (data.success) {
        setTokens(data.tokens || []);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleGrantConsent = async () => {
    setGranting(true);
    try {
      const res = await fetch('/api/interop/consent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'CREATE',
          citizenHash: 'b4e2f1***9921',
          sourceDept: requestedSource,
          targetDept: requestedTarget,
          dataScope: requestedScope,
          purpose
        })
      });
      const data = await res.json();
      if (data.success && data.token) {
        setTokens(prev => [data.token, ...prev]);
        if (onConsentGranted) onConsentGranted(data.token);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setGranting(false);
    }
  };

  const handleRevokeConsent = async (tokenId: string) => {
    try {
      const res = await fetch('/api/interop/consent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'REVOKE', tokenId })
      });
      const data = await res.json();
      if (data.success) {
        setTokens(prev => prev.map(t => t.tokenId === tokenId ? { ...t, status: 'REVOKED' } : t));
      }
    } catch (e) {
      console.error(e);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 border border-black/10 dark:border-white/10 rounded-2xl max-w-lg w-full p-5 text-slate-900 dark:text-white shadow-2xl relative animate-in fade-in zoom-in-95 duration-200">
        
        {/* Header */}
        <div className="flex items-center justify-between border-b border-black/10 dark:border-white/10 pb-3 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#138808]/10 text-[#138808] border border-[#138808]/20 flex items-center justify-center">
              <span className="material-symbols-outlined text-lg">verified_user</span>
            </div>
            <div>
              <h3 className="font-black text-sm">Digital Sovereignty Consent Engine</h3>
              <p className="text-[10px] text-slate-500 dark:text-gray-400">Time-Bound Inter-Agency Data Sharing Permission</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 text-slate-400">
            <span className="material-symbols-outlined text-base">close</span>
          </button>
        </div>

        {/* Current Active Consent Box */}
        <div className="bg-slate-50 dark:bg-white/[0.02] border border-black/5 dark:border-white/5 rounded-xl p-3.5 mb-4">
          <div className="flex items-center justify-between text-[10px] font-bold text-[#138808] mb-2">
            <span className="flex items-center gap-1">
              <span className="material-symbols-outlined text-xs">vpn_key</span>
              PENDING DATA SHARE REQUEST
            </span>
            <span className="bg-[#138808]/10 px-2 py-0.5 rounded text-[9px]">72 HOURS VALIDITY</span>
          </div>

          <div className="grid grid-cols-2 gap-2 text-[11px] mb-2.5">
            <div>
              <span className="text-slate-400 block text-[10px]">Source Registry:</span>
              <span className="font-bold text-slate-900 dark:text-white">{requestedSource} Vault</span>
            </div>
            <div>
              <span className="text-slate-400 block text-[10px]">Requesting Agency:</span>
              <span className="font-bold text-slate-900 dark:text-white">{requestedTarget} Dept</span>
            </div>
          </div>

          <div className="text-[11px] mb-2.5">
            <span className="text-slate-400 block text-[10px] mb-1">Approved Document Scope:</span>
            <div className="flex flex-wrap gap-1">
              {requestedScope.map((scope, idx) => (
                <span
                  key={idx}
                  className="bg-white dark:bg-slate-800 text-[#138808] border border-[#138808]/30 px-2 py-0.5 rounded text-[10px] font-mono flex items-center gap-1 font-bold"
                >
                  <span className="material-symbols-outlined text-[11px]">description</span>
                  {scope}
                </span>
              ))}
            </div>
          </div>

          <p className="text-[10px] text-slate-500 italic bg-white dark:bg-slate-800/60 p-2 rounded border border-black/5 dark:border-white/5 mb-3">
            "{purpose}"
          </p>

          <button
            onClick={handleGrantConsent}
            disabled={granting}
            className="w-full py-2.5 bg-[#138808] hover:bg-[#0f6c06] text-white rounded-xl font-bold text-xs transition flex items-center justify-center gap-1.5 shadow-md disabled:opacity-50"
          >
            <span className={`material-symbols-outlined text-sm ${granting ? 'animate-spin' : ''}`}>
              {granting ? 'sync' : 'check_circle'}
            </span>
            {granting ? 'Generating Token...' : 'Grant Federated Authorization Token'}
          </button>
        </div>

        {/* Existing Active Consent Ledger */}
        <div>
          <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2 flex items-center gap-1">
            <span className="material-symbols-outlined text-xs">lock</span>
            Active Citizen Consent Audit Ledger
          </h4>

          <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
            {loading ? (
              <div className="text-center py-3 text-[10px] text-slate-400">Loading audit tokens...</div>
            ) : tokens.length === 0 ? (
              <div className="text-center py-3 text-[10px] text-slate-400">No active consent tokens registered.</div>
            ) : (
              tokens.map(token => (
                <div
                  key={token.tokenId}
                  className="bg-slate-50 dark:bg-white/[0.02] border border-black/5 dark:border-white/5 rounded-xl p-2.5 flex items-center justify-between text-xs"
                >
                  <div>
                    <div className="flex items-center gap-1.5 mb-0.5">
                      <span className="font-mono text-[9px] bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-gray-300 px-1.5 py-0.2 rounded font-bold">
                        {token.tokenId}
                      </span>
                      <span className={`text-[9px] px-1.5 py-0.2 rounded font-bold ${
                        token.status === 'GRANTED' ? 'bg-green-500/10 text-green-600' : 'bg-red-500/10 text-red-600'
                      }`}>
                        {token.status}
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-500 dark:text-gray-400">
                      {token.sourceDepartment} ➔ {token.targetDepartment}
                    </p>
                  </div>
                  {token.status === 'GRANTED' && (
                    <button
                      onClick={() => handleRevokeConsent(token.tokenId)}
                      className="text-[9px] px-2 py-0.5 bg-red-500/10 hover:bg-red-500/20 text-red-500 font-bold rounded transition"
                    >
                      Revoke
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        <div className="mt-3 pt-2.5 border-t border-black/5 dark:border-white/5 flex items-center justify-between text-[9px] text-slate-400">
          <span className="flex items-center gap-1 text-[#138808] font-bold">
            <span className="material-symbols-outlined text-xs">verified</span> India Stack Compliant
          </span>
          <span>Aadhaar SHA-256 Masked</span>
        </div>
      </div>
    </div>
  );
};
