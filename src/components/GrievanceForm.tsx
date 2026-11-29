'use client';

import { useState, useRef } from 'react';
import Image from 'next/image';
import { useAppStore, type TrackedItem } from '@/lib/store';
import { buildBackendUserId } from '@/lib/backend-identity';
import { SUNITA_FLOW } from '@/lib/demo-data';
import { FlagStripe } from '@/components/ui/GoiElements';
import { useTranslation } from '@/lib/i18n/useTranslation';



const CATEGORY_EMOJIS: Record<string, string> = {
  water: '💧', road: '🛣️', electricity: '⚡', sanitation: '🧹', streetlight: '🔦', other: '📋',
};

const CATEGORY_ICONS: Record<string, string> = {
  water: 'water_drop', road: 'add_road', electricity: 'bolt',
  sanitation: 'cleaning_services', streetlight: 'lightbulb', other: 'category',
};

type Step = 'form' | 'analyzing' | 'result';

// Note: ANALYSIS_STEPS labels will be translated inline when rendered
const ANALYSIS_STEPS = [
  'Analyzing photo with Azure Vision AI...',
  'Extracting DIGIPIN location...',
  'Running Content Safety check...',
  'Auto-categorizing grievance...',
  'Generating priority ticket...',
  'Routing to appropriate department...',
];

export default function GrievanceForm({ onClose }: { onClose: () => void }) {
  const { userProfile, addGrievance, addTrackedItem } = useAppStore();
  const { t } = useTranslation();

  const categories = [
    { value: 'water', icon: CATEGORY_ICONS.water, emoji: CATEGORY_EMOJIS.water, label: t('catWater') },
    { value: 'road', icon: CATEGORY_ICONS.road, emoji: CATEGORY_EMOJIS.road, label: t('catRoad') },
    { value: 'electricity', icon: CATEGORY_ICONS.electricity, emoji: CATEGORY_EMOJIS.electricity, label: t('catElectricity') },
    { value: 'sanitation', icon: CATEGORY_ICONS.sanitation, emoji: CATEGORY_EMOJIS.sanitation, label: t('catSanitation') },
    { value: 'streetlight', icon: CATEGORY_ICONS.streetlight, emoji: CATEGORY_EMOJIS.streetlight, label: t('catStreetlight') },
    { value: 'other', icon: CATEGORY_ICONS.other, emoji: CATEGORY_EMOJIS.other, label: t('catOther') },
  ];
  const [step, setStep] = useState<Step>('form');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('');
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [analysisResult, setAnalysisResult] = useState<typeof SUNITA_FLOW | null>(null);
  const [analysisStep, setAnalysisStep] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uncertainty, setUncertainty] = useState<any>(null);
  const [isVisionLoading, setIsVisionLoading] = useState(false);



  const [dragActive, setDragActive] = useState(false);

  const acceptImage = (file: File | undefined | null) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      alert(t('errorImageType', 'Please choose a photo (JPG, PNG or WebP).'));
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      alert(t('errorImageSize', '⚠️ Image must be under 5 MB. Please choose a smaller photo.'));
      return;
    }
    setImageFile(file);
    const reader = new FileReader();
    reader.onload = (ev) => setImagePreview(ev.target?.result as string);
    reader.readAsDataURL(file);
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    acceptImage(e.target.files?.[0]);
    e.target.value = ''; // allow choosing the same photo again after removing it
  };

  const submitGrievance = async () => {
    if (!description.trim()) return;
    setStep('analyzing');

    // Simulate step-by-step analysis (shared with render-side ANALYSIS_STEPS)
    for (let i = 0; i < ANALYSIS_STEPS.length; i++) {
      setAnalysisStep(i);
      await new Promise((r) => setTimeout(r, 700));
    }

    // Try real API first
    try {
      const formData = new FormData();
      formData.append('description', description);
      formData.append('category', category || 'General');
      formData.append('digipin', userProfile.digipin);
      formData.append('language', userProfile.language);
      formData.append('userId', buildBackendUserId(useAppStore.getState()));
      if (imageFile) formData.append('image', imageFile);

      const res = await fetch('/api/grievance', { method: 'POST', body: formData });
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          // ── NEW: ML ENHANCEMENTS ──
          
          // 1. Multimodal Vision Check
          if (imageFile) {
            setIsVisionLoading(true);
            try {
              const visionRes = await fetch('/api/ml/multimodal', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ 
                  imageUrl: imagePreview, 
                  description,
                  category: category || 'General' 
                })
              });
              if (visionRes.ok) {
                const visionData = await visionRes.json();
                data.grievance.imageAnalysis = visionData.analysis;
              }
            } catch (e) { console.error("Vision AI failed", e); }
            finally { setIsVisionLoading(false); }
          }

          // 2. Uncertainty Estimation
          try {
            const uncertaintyRes = await fetch('/api/ml/uncertainty', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ 
                description, 
                category: category || 'General',
                ward: userProfile.state || 'District'
              })
            });
            if (uncertaintyRes.ok) {
              const uData = await uncertaintyRes.json();
              setUncertainty(uData.estimation);
            }
          } catch (e) { console.error("Uncertainty AI failed", e); }

          setAnalysisResult({
            ...SUNITA_FLOW,
            photoAnalysis: data.grievance.imageAnalysis || { caption: '', tags: [], objects: [] },
            grievanceTicket: {
              id: data.grievance.id,
              status: "Submitted" as const,
              department: data.grievance.department || "General Administration",
              ward: data.grievance.ward || userProfile.state || 'Not specified',
              priority: data.grievance.priority || "Medium",
              digipin: data.grievance.digipin || userProfile.digipin || 'Not specified',
              estimatedResolution: data.grievance.estimatedResolution || 'Not available'
            }
          });
          
          addGrievance({
            id: data.grievance.id,
            description,
            category: category || 'General',
            digipin: userProfile.digipin,
            status: 'Submitted',
            imageCaption: data.grievance.imageAnalysis?.caption || (imageFile ? 'AI analyzed image evidence' : undefined),
            submittedAt: new Date().toISOString(),
          });
          
          addTrackedItem({
            id: data.grievance.id,
            type: 'grievance',
            title: description.length > 55 ? description.slice(0, 55) + '…' : description,
            description: `${category || 'General'} • Saved in Bharat Setu`,
            status: 'Active',
            createdAt: Date.now(),
            agentKey: 'nagarik_mitra',
            refId: data.grievance.id,
            emoji: '📋',
            eta: data.grievance.estimatedResolution || '48 hours',
          } as TrackedItem);
          
          setStep('result');
          return;
        }
      }
      throw new Error('The grievance could not be saved.');
    } catch (error) {
      console.error('API call failed:', error);
      alert(error instanceof Error ? error.message : 'Could not save grievance. Please try again.');
      setStep('form');
    }
  };

  return (
    <div className="fixed inset-0 z-[100] bg-slate-50 dark:bg-[#0a1628] flex flex-col max-w-[430px] mx-auto" style={{ animation: 'slideUp 0.3s ease-out' }}>
      <FlagStripe />
      {/* Header */}
      <div className="flex items-center gap-3 px-4 py-3 bg-white/95 dark:bg-[#0f1f3a]/95 backdrop-blur-xl border-b border-black/10 dark:border-white/10">
        <button onClick={onClose} className="p-1">
          <span className="material-symbols-outlined text-slate-500 dark:text-gray-400">arrow_back</span>
        </button>
        <div className="flex-1">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">{t('grievanceTitle')}</h2>
          <p className="text-[10px] text-slate-500 dark:text-gray-400">{t('Photo + DIGIPIN → Auto-routed ticket', 'Photo + DIGIPIN → Auto-routed ticket')}</p>
        </div>
        <div className="flex items-center gap-1 bg-blue-500/20 px-2 py-1 rounded-full">
          <span className="w-1.5 h-1.5 bg-blue-400 rounded-full animate-pulse"></span>
          <span className="text-[9px] text-blue-400 font-bold">{t('nagarikMitra', 'Nagarik Mitra')}</span>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4">
        {step === 'form' && (
          <div className="space-y-5">
            {/* Photo Upload */}
            <div>
              <label className="text-xs font-bold text-slate-500 dark:text-gray-400 uppercase tracking-wider mb-2 block">
                📸 {t('Photo Evidence (Optional)', 'Photo Evidence (Optional)')}
              </label>
              {imagePreview ? (
                <div className="relative rounded-2xl overflow-hidden border border-black/10 dark:border-white/10">
                  <div className="relative w-full h-48">
                    <Image src={imagePreview} alt="Uploaded" fill unoptimized className="object-cover" sizes="(max-width: 430px) 100vw, 430px" />
                  </div>
                  <button
                    onClick={() => { setImagePreview(null); setImageFile(null); }}
                    className="absolute top-2 right-2 bg-black/60 rounded-full p-1"
                  >
                    <span className="material-symbols-outlined text-slate-900 dark:text-white text-sm">close</span>
                  </button>
                  <div className="absolute bottom-2 left-2 bg-black/60 backdrop-blur-sm rounded-lg px-2 py-1 flex items-center gap-1">
                    <span className="material-symbols-outlined text-blue-400 text-sm">photo_camera</span>
                    <span className="text-[10px] text-blue-400 font-bold">{t('Image Uploaded', 'Image Uploaded')}</span>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={(e) => { e.preventDefault(); setDragActive(true); }}
                  onDragEnter={(e) => { e.preventDefault(); setDragActive(true); }}
                  onDragLeave={() => setDragActive(false)}
                  onDrop={(e) => { e.preventDefault(); setDragActive(false); acceptImage(e.dataTransfer.files?.[0]); }}
                  className={`w-full h-36 border-2 border-dashed rounded-2xl flex flex-col items-center justify-center gap-2 transition-all ${dragActive ? 'border-[#FF9933] bg-[#FF9933]/10' : 'border-black/10 dark:border-white/15 hover:bg-black/5 dark:hover:bg-white/5'}`}
                >
                  <span className="material-symbols-outlined text-3xl text-gray-500">add_a_photo</span>
                  <span className="text-xs text-slate-500 dark:text-gray-400">{t('Tap to add photo', 'Tap to add photo')} · {t('or drop it here', 'or drop it here')}</span>
                  <span className="text-[10px] text-gray-500">{t('AI will auto-analyze the issue', 'AI will auto-analyze the issue')}</span>
                </button>
              )}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleImageUpload}
                className="hidden"
                aria-label={t('uploadPhotoOfIssue', 'Upload photo of issue')}
                title={t('uploadPhoto', 'Upload photo')}
              />
            </div>

            {/* DIGIPIN Display */}
            <div className="bg-gradient-to-r from-blue-50 to-blue-100 dark:from-slate-800 dark:to-blue-900/50 rounded-xl p-3 border border-black/10 dark:border-white/10 flex items-center gap-3">
              <span className="material-symbols-outlined text-green-400">satellite_alt</span>
              <div className="flex-1">
                <div className="text-[10px] text-green-400 font-bold uppercase">{t("isroDigipinLabel")}</div>
                <div className="font-mono text-lg font-bold text-slate-900 dark:text-white tracking-wider">{userProfile.digipin}</div>
                <div className="text-[9px] text-slate-500 dark:text-gray-400">{t('precision4mAutoDetected', '4x4m precision • Auto-detected')}</div>
              </div>
              <span className="material-symbols-outlined text-slate-500 dark:text-gray-400">my_location</span>
            </div>

            {/* Category */}

            <div>
              <label className="text-xs font-bold text-slate-500 dark:text-gray-400 uppercase tracking-wider mb-2 block">
                {t('Category', 'Category')}
              </label>
              <div className="grid grid-cols-2 gap-2">
                {categories.map((cat) => (
                  <button
                    key={cat.value}
                    onClick={() => setCategory(cat.value)}
                    className={`flex items-center gap-2 p-3 rounded-xl border text-left transition-all text-xs ${category === cat.value
                        ? 'bg-[#FF9933]/15 border-[#FF9933]/40 text-slate-900 dark:text-white'
                        : 'bg-black/5 dark:bg-white/5 border-black/10 dark:border-white/10 text-slate-600 dark:text-gray-300 hover:bg-white/8'
                      }`}
                  >
                    <span className="material-symbols-outlined text-sm">{cat.icon}</span>
                    {cat.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Description */}
            <div>
              <label className="text-xs font-bold text-slate-500 dark:text-gray-400 uppercase tracking-wider mb-2 block">
                {t('Description / विवरण', 'Description / विवरण')}
              </label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={t('grievancePlaceholder')}
                rows={4}
                className="w-full bg-black/5 dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-xl px-4 py-3 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-gray-500 outline-none focus:border-[#FF9933]/40 transition-all resize-none"
              />
            </div>

            {/* Submit */}
            <button
              onClick={submitGrievance}
              disabled={!description.trim()}
              className="w-full bg-gradient-to-r from-[#FF9933] to-[#E68A2E] text-slate-900 dark:text-white font-bold py-4 rounded-2xl shadow-lg shadow-orange-500/20 disabled:opacity-40 transition-all active:scale-[0.98] flex items-center justify-center gap-2"
            >
              <span className="material-symbols-outlined">send</span>
              {t('grievanceSubmit')}
            </button>

            {/* Safety note */}
            <div className="flex items-start gap-2 bg-green-500/10 border border-green-500/20 rounded-xl p-3">
              <span className="material-symbols-outlined text-green-400 text-sm mt-0.5">shield</span>
              <p className="text-[10px] text-green-700 dark:text-green-400/80">
                {t('Azure Content Safety protects your data. PII is automatically masked before processing.', 'Azure Content Safety protects your data. PII is automatically masked before processing.')}
              </p>
            </div>
          </div>
        )}

        {step === 'analyzing' && (
          <div className="flex flex-col items-center justify-center h-full gap-6 py-12">
            <div className="w-20 h-20 rounded-full bg-gradient-to-br from-[#FF9933] to-[#138808] flex items-center justify-center animate-pulse">
              <span className="material-symbols-outlined text-slate-900 dark:text-white text-3xl">smart_toy</span>
            </div>
            <div className="text-center">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-1">{t('AI Processing', 'AI Processing')}</h3>
              <p className="text-sm text-slate-500 dark:text-gray-400">{t('nagarikMitra', 'Nagarik Mitra')} {t("analyzingGrievance")}</p>
            </div>
            <div className="w-full max-w-xs space-y-3">
              {ANALYSIS_STEPS.map((stepText, i) => (
                <div key={i} className="flex items-center gap-3">
                  {i < analysisStep ? (
                    <span className="material-symbols-outlined text-green-400 text-lg">check_circle</span>
                  ) : i === analysisStep ? (
                    <div className="w-5 h-5 border-2 border-[#FF9933] border-t-transparent rounded-full animate-spin"></div>
                  ) : (
                    <span className="material-symbols-outlined text-gray-600 text-lg">radio_button_unchecked</span>
                  )}
                  <span className={`text-xs ${i <= analysisStep ? 'text-slate-900 dark:text-white' : 'text-gray-500'}`}>
                    {t(stepText, stepText)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {step === 'result' && analysisResult && (
          <div className="space-y-4">
            {/* Success Banner */}
            <div className="bg-gradient-to-r from-green-500/20 to-green-600/10 border border-green-500/30 rounded-2xl p-4 text-center">
              <span className="material-symbols-outlined text-green-400 text-4xl">task_alt</span>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white mt-2">Saved in Bharat Setu</h3>
              <p className="text-xs text-slate-600 dark:text-gray-300 mt-1">External department submission has not been confirmed.</p>
              <p className="font-mono text-xl font-bold text-green-400 mt-1">
                {analysisResult.grievanceTicket.id}
              </p>
            </div>

            {/* AI Analysis Card */}
            {imagePreview && analysisResult.photoAnalysis.caption && (
              <div className="bg-black/5 dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-2xl p-4">
                <div className="flex items-center gap-2 mb-3">
                  <span className="material-symbols-outlined text-blue-400">visibility</span>
                  <h4 className="text-xs font-bold text-blue-400 uppercase">{t('Vision Analysis', 'Vision Analysis')}</h4>
                </div>
                <p className="text-sm text-slate-600 dark:text-gray-300 mb-2">{analysisResult.photoAnalysis.caption}</p>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {analysisResult.photoAnalysis.tags.slice(0, 5).map((tag) => (
                    <span key={tag} className="bg-blue-500/15 text-blue-600 dark:text-blue-300 text-[10px] px-2 py-0.5 rounded-full border border-blue-500/20">
                      {tag}
                    </span>
                  ))}
                </div>
                <div className="flex items-center gap-1.5 pt-2 border-t border-black/5 dark:border-white/5">
                  <span className="material-symbols-outlined text-[10px] text-slate-400">info</span>
                  <span className="text-[9px] text-slate-400">
                    Image analysis is informational only.
                  </span>
                </div>
              </div>
            )}

            {/* Ticket Details */}
            <div className="bg-black/5 dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between mb-1">
                <h4 className="text-xs font-bold text-slate-500 dark:text-gray-400 uppercase">{t('Ticket Details', 'Ticket Details')}</h4>
                <div className="flex items-center gap-1 bg-purple-500/10 border border-purple-500/20 px-2 py-0.5 rounded-full">
                  <span className="material-symbols-outlined text-purple-400 text-[10px]">psychology</span>
                  <span className="text-[9px] text-purple-400 font-bold">Suggested routing</span>
                </div>
              </div>
              {[
                [t('Department', 'Department'), analysisResult.grievanceTicket.department],
                [t('Ward', 'Ward'), analysisResult.grievanceTicket.ward],
                [t('Priority', 'Priority'), t(analysisResult.grievanceTicket.priority, analysisResult.grievanceTicket.priority)],
                [t('DIGIPIN', 'DIGIPIN'), userProfile.digipin || analysisResult.grievanceTicket.digipin],
                [t('Est. Resolution', 'Est. Resolution'), analysisResult.grievanceTicket.estimatedResolution],
              ].map(([label, value]) => (
                <div key={label} className="flex justify-between items-center border-b border-white/5 pb-2 last:border-0">
                  <span className="text-xs text-slate-500 dark:text-gray-400">{label}</span>
                  <span className="text-xs font-bold text-slate-900 dark:text-white">{value}</span>
                </div>
              ))}
            </div>

            {/* AI Uncertainty & Confidence Radar */}
            {uncertainty && (
              <div className="bg-indigo-500/10 border border-indigo-500/20 rounded-2xl p-4">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-indigo-400">query_stats</span>
                    <h4 className="text-xs font-bold text-indigo-400 uppercase">{t('Triage Confidence', 'Triage Confidence')}</h4>
                  </div>
                  <span className={`text-[10px] font-black px-2 py-0.5 rounded ${uncertainty.confidence > 0.8 ? 'bg-green-500/20 text-green-400' : 'bg-amber-500/20 text-amber-400'}`}>
                    {Math.round(uncertainty.confidence * 100)}% Match
                  </span>
                </div>
                
                <div className="relative h-2 bg-black/10 dark:bg-white/10 rounded-full mb-3 overflow-hidden">
                   <div 
                      className="absolute top-0 left-0 h-full bg-indigo-500 transition-all duration-1000" 
                      style={{ width: `${uncertainty.confidence * 100}%` }} 
                   />
                </div>

                <div className="space-y-2">
                   <p className="text-[10px] text-slate-500 dark:text-gray-400 font-bold uppercase tracking-wider">{t('AI Internal Reasoning', 'AI Internal Reasoning')}:</p>
                   <p className="text-xs text-slate-600 dark:text-gray-300 italic border-l-2 border-indigo-500/30 pl-2">
                     &quot;{uncertainty.reasoning}&quot;
                   </p>
                   <div className="flex flex-wrap gap-2 mt-2">
                      {uncertainty.alternatives?.map((alt: string, i: number) => (
                        <span key={i} className="text-[8px] bg-black/5 dark:bg-white/5 text-slate-400 px-1.5 py-0.5 rounded border border-white/5">
                          Alt: {alt}
                        </span>
                      ))}
                   </div>
                </div>
              </div>
            )}


            {/* Close */}
            <button
              onClick={onClose}
              className="w-full bg-black/10 dark:bg-white/10 border border-black/10 dark:border-white/10 text-slate-900 dark:text-white font-bold py-3 rounded-2xl hover:bg-white/15 transition-all"
            >
              {t('Done', 'Done')}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
