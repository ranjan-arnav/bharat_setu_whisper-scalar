'use client';

export function isIOSFilePreviewDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iPad|iPhone|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

export function prepareFilePreviewTab(title = 'Preparing document…'): Window | null {
  if (!isIOSFilePreviewDevice() || typeof window === 'undefined') return null;
  const preview = window.open('about:blank', '_blank');
  if (preview) {
    preview.document.open();
    preview.document.write(`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title></head><body style="font-family:system-ui;text-align:center;padding:3rem;color:#334155">${title}</body></html>`);
    preview.document.close();
  }
  return preview;
}

export function presentGeneratedFile(blob: Blob, filename: string, preparedTab?: Window | null): void {
  const url = URL.createObjectURL(blob);
  if (isIOSFilePreviewDevice()) {
    const target = preparedTab && !preparedTab.closed ? preparedTab : window.open('about:blank', '_blank');
    if (target) target.location.replace(url);
    else {
      const link = document.createElement('a');
      link.href = url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.click();
    }
    window.setTimeout(() => URL.revokeObjectURL(url), 5 * 60 * 1000);
    return;
  }

  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export function closePreparedFileTab(tab?: Window | null): void {
  if (tab && !tab.closed) tab.close();
}
