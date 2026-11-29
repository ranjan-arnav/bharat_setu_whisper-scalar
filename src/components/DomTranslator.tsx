'use client';

// Translates every visible English UI string on the page (and inside the
// same-origin screen iframes) using the bundled phrasebook for the user's
// language. This covers text that is not wrapped in t(), so every element on
// every screen follows the chosen language. Original English is remembered so
// switching languages (or back to English) works without a reload.

import { useEffect } from 'react';
import { useAppStore } from '@/lib/store';
import { resolveLang, type LangCode } from '@/lib/i18n/translations';
import { isPhrasebookLoaded, isTranslatableDynamic, loadPhrasebook, lookupPhrase, requestDynamic, subscribeI18n } from '@/lib/i18n/runtime';

const ATTRS = ['placeholder', 'title', 'aria-label', 'alt'] as const;
const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'CODE', 'PRE', 'TEXTAREA', 'SVG', 'MATH']);

// Original English per text node / attribute, so we can re-translate or restore.
const textOriginal = new WeakMap<Text, string>();
const textApplied = new WeakMap<Text, string>();
const attrOriginal = new WeakMap<Element, Map<string, string>>();

function isSkipped(el: Element | null): boolean {
  for (let node = el; node; node = node.parentElement) {
    if (SKIP_TAGS.has(node.tagName)) return true;
    if (node.getAttribute('translate') === 'no') return true;
    const cls = node.getAttribute('class') || '';
    if (cls.includes('material-symbols') || cls.includes('material-icons') || cls.includes('notranslate')) return true;
    if ((node as HTMLElement).isContentEditable) return true;
  }
  return false;
}

function translateValue(lang: LangCode, english: string): string | null {
  const trimmed = english.trim();
  if (!trimmed || !/[A-Za-z]{2}/.test(trimmed)) return null;
  if (/^[A-Z]{1,3}$/.test(trimmed)) return null; // initials and short codes stay as-is
  if (/\.(pdf|png|jpe?g|webp|heic|gif|docx?|xlsx?|txt|csv|mp3|m4a|wav)$/i.test(trimmed)) return null; // file names
  const hit = lookupPhrase(lang, trimmed);
  if (!hit) {
    // Not in the bundled phrasebook (server data, names of cases…): translate
    // once in the background; the result is cached for this language.
    if (isPhrasebookLoaded(lang) && isTranslatableDynamic(trimmed)) requestDynamic(lang, trimmed);
    return null;
  }
  const lead = english.match(/^\s*/)?.[0] ?? '';
  const trail = english.match(/\s*$/)?.[0] ?? '';
  return `${lead}${hit}${trail}`;
}

function translateTextNode(node: Text, lang: LangCode) {
  const current = node.nodeValue ?? '';
  // If React (or anything) changed the text since we translated it, the new
  // value is the new English source.
  if (textApplied.get(node) !== current) textOriginal.set(node, current);
  const original = textOriginal.get(node) ?? current;
  const next = lang === 'en' ? original : translateValue(lang, original) ?? original;
  if (next !== current) node.nodeValue = next;
  textApplied.set(node, next);
}

function translateAttributes(el: Element, lang: LangCode) {
  let originals = attrOriginal.get(el);
  for (const attr of ATTRS) {
    const value = el.getAttribute(attr);
    if (value === null) continue;
    if (!originals) { originals = new Map(); attrOriginal.set(el, originals); }
    const stored = originals.get(attr);
    const applied = stored !== undefined ? (lang === 'en' ? stored : translateValue(lang, stored) ?? stored) : undefined;
    const source = stored !== undefined && value === applied ? stored : value;
    originals.set(attr, source);
    const next = lang === 'en' ? source : translateValue(lang, source) ?? source;
    if (next !== value) el.setAttribute(attr, next);
  }
}

function translateTree(root: Node, lang: LangCode) {
  if (root.nodeType === Node.TEXT_NODE) {
    if (!isSkipped((root as Text).parentElement)) translateTextNode(root as Text, lang);
    return;
  }
  if (root.nodeType !== Node.ELEMENT_NODE && root.nodeType !== Node.DOCUMENT_NODE) return;
  const doc = root.nodeType === Node.DOCUMENT_NODE ? (root as Document) : root.ownerDocument;
  if (!doc) return;
  const start = root.nodeType === Node.DOCUMENT_NODE ? (root as Document).body : (root as Element);
  if (!start || (start.nodeType === Node.ELEMENT_NODE && isSkipped(start as Element))) return;

  const walker = doc.createTreeWalker(start, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      if (node.nodeType === Node.ELEMENT_NODE) {
        const el = node as Element;
        if (SKIP_TAGS.has(el.tagName)) return NodeFilter.FILTER_REJECT;
        const cls = el.getAttribute('class') || '';
        if (el.getAttribute('translate') === 'no' || cls.includes('material-symbols') || cls.includes('material-icons') || cls.includes('notranslate')) {
          return NodeFilter.FILTER_REJECT;
        }
      }
      return NodeFilter.FILTER_ACCEPT;
    },
  });
  if (start.nodeType === Node.ELEMENT_NODE) {
    translateAttributes(start as Element, lang);
    if ((start as Element).tagName === 'IFRAME') attachFrame(start as HTMLIFrameElement);
  }
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.nodeType === Node.TEXT_NODE) translateTextNode(node as Text, lang);
    else {
      translateAttributes(node as Element, lang);
      if ((node as Element).tagName === 'IFRAME') attachFrame(node as HTMLIFrameElement);
    }
  }
}

// ── Observers for the main document and same-origin iframes ──────────────
let currentLang: LangCode = 'en';
const observed = new WeakSet<Document>();
const frames = new WeakSet<HTMLIFrameElement>();
const pending = new Set<Node>();
let scheduled = false;

function flush() {
  scheduled = false;
  const nodes = Array.from(pending);
  pending.clear();
  for (const node of nodes) if (node.isConnected) translateTree(node, currentLang);
}

function schedule(node: Node) {
  pending.add(node);
  if (!scheduled) {
    scheduled = true;
    requestAnimationFrame(flush);
  }
}

function observe(doc: Document) {
  if (observed.has(doc) || !doc.body) return;
  observed.add(doc);
  const observer = new MutationObserver((mutations) => {
    for (const m of mutations) {
      if (m.type === 'characterData') schedule(m.target);
      else if (m.type === 'attributes') schedule(m.target);
      else m.addedNodes.forEach((n) => schedule(n));
    }
  });
  observer.observe(doc.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: [...ATTRS] });
  translateTree(doc, currentLang);
}

function attachFrame(frame: HTMLIFrameElement) {
  const hook = () => {
    try {
      const doc = frame.contentDocument;
      if (doc?.body) observe(doc);
    } catch { /* cross-origin frame: ignore */ }
  };
  if (!frames.has(frame)) {
    frames.add(frame);
    frame.addEventListener('load', hook);
  }
  hook();
}

function retranslateAll() {
  translateTree(document, currentLang);
  document.querySelectorAll('iframe').forEach((frame) => {
    try {
      const doc = (frame as HTMLIFrameElement).contentDocument;
      if (doc?.body) translateTree(doc, currentLang);
    } catch { /* ignore */ }
  });
}

export default function DomTranslator() {
  const language = useAppStore((s) => s.userProfile?.language);
  const lang = resolveLang(language);

  useEffect(() => {
    observe(document);
    return subscribeI18n(() => retranslateAll());
  }, []);

  useEffect(() => {
    currentLang = lang;
    void loadPhrasebook(lang).then(retranslateAll);
    retranslateAll();
  }, [lang]);

  return null;
}
