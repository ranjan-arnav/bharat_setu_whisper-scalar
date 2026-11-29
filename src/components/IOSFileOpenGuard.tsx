'use client';

import { useEffect } from 'react';
import { isIOSFilePreviewDevice } from '@/lib/client-file';

export default function IOSFileOpenGuard() {
  useEffect(() => {
    if (!isIOSFilePreviewDevice()) return;
    const handleClick = (event: MouseEvent) => {
      const target = event.target as Element | null;
      const anchor = target?.closest?.('a') as HTMLAnchorElement | null;
      if (!anchor) return;
      const href = anchor.href || '';
      const shouldPreview = anchor.hasAttribute('download') || /\.pdf(?:$|[?#])/i.test(href) || /^(blob:|data:)/i.test(href);
      if (!shouldPreview || anchor.target === '_blank') return;
      event.preventDefault();
      window.open(href, '_blank', 'noopener,noreferrer');
    };
    document.addEventListener('click', handleClick, true);
    return () => document.removeEventListener('click', handleClick, true);
  }, []);
  return null;
}
