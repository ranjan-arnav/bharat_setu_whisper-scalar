// In-process ML classifiers (no Python service needed — runs on Vercel and in
// Docker alike). These are exact TypeScript ports of the scikit-learn models
// trained in BACKEND/classifier and exported with export_js_models.py:
//
//   intent      TF-IDF (char_wb 2–5-grams) + LinearSVC, sigmoid-calibrated (3 folds)
//   finance     TF-IDF (word 1–2-grams) + LogisticRegression
//   civic-risk  TF-IDF (word 1–2-grams) + LogisticRegression
//
// scripts/check-classifier-parity.mjs verifies the outputs match scikit-learn.

import intentModel from './models/intent.json';
import financeModel from './models/finance.json';
import civicRiskModel from './models/civic-risk.json';

type VectorizerSpec = {
  analyzer: string;
  ngramRange: number[];
  lowercase: boolean;
  sublinearTf: boolean;
  norm: string | null;
  terms: string[];
  idf: number[];
};

type Vectorizer = VectorizerSpec & { index: Map<string, number> };

function buildVectorizer(spec: VectorizerSpec): Vectorizer {
  const index = new Map<string, number>();
  spec.terms.forEach((term, i) => index.set(term, i));
  return { ...spec, index };
}

// sklearn's char_wb analyzer: collapse whitespace runs, pad each word with a
// space on both sides, emit n-grams that never cross word boundaries.
function charWbNgrams(text: string, minN: number, maxN: number): string[] {
  const out: string[] = [];
  const words = text.replace(/\s\s+/g, ' ').split(/\s+/).filter(Boolean);
  for (const word of words) {
    const w = Array.from(` ${word} `); // code points, like Python str
    const wLen = w.length;
    for (let n = minN; n <= maxN; n++) {
      let offset = 0;
      out.push(w.slice(offset, offset + n).join(''));
      while (offset + n < wLen) {
        offset += 1;
        out.push(w.slice(offset, offset + n).join(''));
      }
      if (offset === 0) break; // short word counted once
    }
  }
  return out;
}

// sklearn's default word analyzer: token_pattern (?u)\b\w\w+\b, then n-grams.
function wordNgrams(text: string, minN: number, maxN: number): string[] {
  // Python's \w in Unicode mode = letters, numbers, underscore (RegExp() keeps
  // the 'u' flag out of the ES5 type-check target).
  const tokens = text.match(new RegExp('[\\p{L}\\p{N}_]{2,}', 'gu')) || [];
  const out: string[] = [];
  for (let n = minN; n <= maxN; n++) {
    if (n === 1) { out.push(...tokens); continue; }
    for (let i = 0; i + n <= tokens.length; i++) out.push(tokens.slice(i, i + n).join(' '));
  }
  return out;
}

/** Sparse TF-IDF vector: feature index → weight. */
function vectorize(vec: Vectorizer, raw: string): Map<number, number> {
  const text = vec.lowercase ? raw.toLowerCase() : raw;
  const [minN, maxN] = vec.ngramRange;
  const grams = vec.analyzer === 'char_wb' ? charWbNgrams(text, minN, maxN) : wordNgrams(text, minN, maxN);
  const counts = new Map<number, number>();
  for (const g of grams) {
    const i = vec.index.get(g);
    if (i !== undefined) counts.set(i, (counts.get(i) || 0) + 1);
  }
  let norm = 0;
  for (const [i, c] of Array.from(counts.entries())) {
    const tf = vec.sublinearTf ? 1 + Math.log(c) : c;
    const v = tf * vec.idf[i];
    counts.set(i, v);
    norm += v * v;
  }
  if (vec.norm === 'l2' && norm > 0) {
    const s = Math.sqrt(norm);
    for (const [i, v] of Array.from(counts.entries())) counts.set(i, v / s);
  }
  return counts;
}

function dot(x: Map<number, number>, w: number[]): number {
  let s = 0;
  for (const [i, v] of Array.from(x.entries())) s += v * w[i];
  return s;
}

export type Prediction = { label: string; confidence: number; scores: Record<string, number> };

function toPrediction(classes: string[], proba: number[]): Prediction {
  let best = 0;
  for (let k = 1; k < proba.length; k++) if (proba[k] > proba[best]) best = k;
  const scores: Record<string, number> = {};
  classes.forEach((c, k) => { scores[c] = Math.round(proba[k] * 10000) / 10000; });
  return { label: classes[best], confidence: Math.round(proba[best] * 10000) / 10000, scores };
}

// ── Intent: calibrated LinearSVC ───────────────────────────────────────────
type SvcFold = { classIndex: number[]; coef: number[][]; intercept: number[]; sigmoid: number[][] };
const intent = {
  classes: intentModel.classes as string[],
  vec: buildVectorizer(intentModel.vectorizer as VectorizerSpec),
  folds: intentModel.folds as SvcFold[],
};

export function intentProbabilities(text: string): number[] {
  const x = vectorize(intent.vec, text);
  const n = intent.classes.length;
  const avg = new Array(n).fill(0);
  for (const fold of intent.folds) {
    const proba = new Array(n).fill(0);
    fold.coef.forEach((w, j) => {
      const d = dot(x, w) + fold.intercept[j];
      const [a, b] = fold.sigmoid[j];
      proba[fold.classIndex[j]] = 1 / (1 + Math.exp(a * d + b));
    });
    const sum = proba.reduce((s, p) => s + p, 0);
    for (let k = 0; k < n; k++) avg[k] += (sum > 0 ? proba[k] / sum : 1 / n) / intent.folds.length;
  }
  return avg;
}

/** Which of the five agents a message belongs to. */
export function classifyIntent(text: string): Prediction {
  return toPrediction(intent.classes, intentProbabilities(text));
}

// ── Logistic regression models (finance sub-intent, civic risk) ───────────
type LogReg = { classes: string[]; vec: Vectorizer; coef: number[][]; intercept: number[] };
function loadLogReg(model: { classes: string[]; vectorizer: unknown; coef: number[][]; intercept: number[] }): LogReg {
  return { classes: model.classes, vec: buildVectorizer(model.vectorizer as VectorizerSpec), coef: model.coef, intercept: model.intercept };
}
const finance = loadLogReg(financeModel);
const civicRisk = loadLogReg(civicRiskModel);

export function logRegProbabilities(model: LogReg, text: string): number[] {
  const x = vectorize(model.vec, text);
  const z = model.coef.map((w, k) => dot(x, w) + model.intercept[k]);
  const max = Math.max(...z);
  const e = z.map((v) => Math.exp(v - max));
  const sum = e.reduce((s, v) => s + v, 0);
  return e.map((v) => v / sum);
}

export function financeProbabilities(text: string) { return logRegProbabilities(finance, text); }
export function civicRiskProbabilities(text: string) { return logRegProbabilities(civicRisk, text); }

/** Finance sub-intent (bank_deposit, upi_issue, loan_query, fraud_alert, …). */
export function classifyFinance(text: string): Prediction {
  return toPrediction(finance.classes, financeProbabilities(text));
}

const RISK_BASE: Record<string, number> = { critical: 90, high: 74, medium: 56 };

/** Civic risk level and 40–97 score, same formula as the Python service. */
export function predictCivicRisk(text: string): Prediction & { riskScore: number } {
  const p = toPrediction(civicRisk.classes, civicRiskProbabilities(text));
  const base = RISK_BASE[p.label] ?? 56;
  const riskScore = Math.max(40, Math.min(97, Math.round(base * (0.8 + p.confidence * 0.2))));
  return { ...p, riskScore };
}
