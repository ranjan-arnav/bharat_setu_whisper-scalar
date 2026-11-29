'use client';

// Prototype status updates for a newly filed request: Pending → Under Review →
// In Progress. Each step is saved (so the officer dashboard shows it too),
// marked as demo, and announced aloud in the citizen's language.

import { useAppStore, type TrackedItem } from '@/lib/store';
import { buildBackendUserId } from '@/lib/backend-identity';
import { speak } from '@/lib/speak';
import { translateUi } from '@/lib/i18n/runtime';

const STEPS: Array<{ afterMs: number; status: TrackedItem['status']; say: string }> = [
  { afterMs: 30_000, status: 'Under Review', say: 'Update on your request {id}: it is now under review by {department}.' },
  { afterMs: 75_000, status: 'In Progress', say: 'Update on your request {id}: work is now in progress.' },
];

const scheduled = new Set<string>();

export function scheduleDemoProgress(item: Pick<TrackedItem, 'id' | 'title' | 'department'>) {
  if (scheduled.has(item.id) || typeof window === 'undefined') return;
  scheduled.add(item.id);
  for (const step of STEPS) {
    window.setTimeout(() => {
      const state = useAppStore.getState();
      const current = state.trackedItems.find((t) => t.id === item.id);
      // Stop if the case was resolved or moved further by an officer.
      if (!current || current.status === 'Resolved' || (step.status === 'Under Review' && current.status === 'In Progress')) return;
      state.updateTrackedStatus(item.id, step.status);
      void fetch('/api/backend/cases', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: buildBackendUserId(state),
          caseId: item.id,
          status: step.status,
          metadata: { demoStatusUpdate: true, lastStatusChange: new Date().toISOString() },
        }),
      }).catch(() => undefined);
      const lang = (state.userProfile.language || 'hi').split(/[-_]/)[0];
      const message = translateUi(lang, step.say)
        .replace('{id}', item.id)
        .replace('{department}', item.department || translateUi(lang, 'the department'));
      void speak(message, lang);
    }, step.afterMs);
  }
}
