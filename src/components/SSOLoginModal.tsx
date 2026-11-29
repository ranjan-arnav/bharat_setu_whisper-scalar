'use client';

import React, { useState } from 'react';

interface SSOLoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (session: any) => void;
}

export const SSOLoginModal: React.FC<SSOLoginModalProps> = ({ isOpen, onClose, onSuccess }) => {
  const [selectedProvider, setSelectedProvider] = useState<'MERI_PEHCHAN' | 'JAN_PEHCHAN' | 'DIGILOCKER_OAUTH'>('MERI_PEHCHAN');
  const [loading, setLoading] = useState(false);

  if (!isOpen) return null;

  const handleSSOAuthenticate = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/interop/sso', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: selectedProvider, authCode: 'SSO-AUTH-CODE-10029' })
      });
      const data = await res.json();
      if (data.success && data.session) {
        onSuccess(data.session);
        onClose();
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 border border-black/10 dark:border-white/10 rounded-2xl max-w-sm w-full p-5 text-slate-900 dark:text-white shadow-2xl relative animate-in fade-in zoom-in-95 duration-200">
        
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-black/10 dark:border-white/10 pb-3 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#138808]/10 text-[#138808] border border-[#138808]/20 flex items-center justify-center">
              <span className="material-symbols-outlined text-lg">shield_person</span>
            </div>
            <div>
              <h3 className="font-black text-sm text-slate-900 dark:text-white">MeriPehchan National SSO</h3>
              <p className="text-[10px] text-slate-500 dark:text-gray-400">Federated India Stack Single Sign-On</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 text-slate-400"
          >
            <span className="material-symbols-outlined text-base">close</span>
          </button>
        </div>

        {/* Identity Provider Selection */}
        <div className="space-y-2.5 mb-5">
          <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block">
            Select Federated Provider
          </label>

          <button
            type="button"
            onClick={() => setSelectedProvider('MERI_PEHCHAN')}
            className={`w-full p-3 rounded-xl border text-left flex items-center justify-between transition ${
              selectedProvider === 'MERI_PEHCHAN'
                ? 'bg-[#138808]/10 border-[#138808] text-slate-900 dark:text-white'
                : 'bg-black/5 dark:bg-white/5 border-black/10 dark:border-white/10 text-slate-600 dark:text-gray-300'
            }`}
          >
            <div>
              <span className="font-bold text-xs block">MeriPehchan National SSO</span>
              <span className="text-[10px] text-slate-500 dark:text-gray-400">One Login across 2,500+ Indian Portals</span>
            </div>
            {selectedProvider === 'MERI_PEHCHAN' && (
              <span className="material-symbols-outlined text-[#138808] text-base">check_circle</span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setSelectedProvider('DIGILOCKER_OAUTH')}
            className={`w-full p-3 rounded-xl border text-left flex items-center justify-between transition ${
              selectedProvider === 'DIGILOCKER_OAUTH'
                ? 'bg-[#138808]/10 border-[#138808] text-slate-900 dark:text-white'
                : 'bg-black/5 dark:bg-white/5 border-black/10 dark:border-white/10 text-slate-600 dark:text-gray-300'
            }`}
          >
            <div>
              <span className="font-bold text-xs block">DigiLocker OAuth 2.0</span>
              <span className="text-[10px] text-slate-500 dark:text-gray-400">UIDAI Aadhaar Masked Vault Identity</span>
            </div>
            {selectedProvider === 'DIGILOCKER_OAUTH' && (
              <span className="material-symbols-outlined text-[#138808] text-base">check_circle</span>
            )}
          </button>
        </div>

        {/* Submit Button */}
        <button
          onClick={handleSSOAuthenticate}
          disabled={loading}
          className="w-full py-3 bg-gradient-to-r from-[#138808] to-[#0f6c06] hover:opacity-95 text-white rounded-xl font-bold text-xs transition flex items-center justify-center gap-2 shadow-lg shadow-green-700/20 disabled:opacity-50"
        >
          <span className={`material-symbols-outlined text-sm ${loading ? 'animate-spin' : ''}`}>
            {loading ? 'sync' : 'key'}
          </span>
          {loading ? 'Authenticating with Gateway...' : 'Delegate Federated Login Token'}
        </button>
      </div>
    </div>
  );
};
