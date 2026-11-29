import { NextRequest, NextResponse } from 'next/server';
import { geminiConfig, getGeminiApiKey } from '@/lib/gemini-config';
import { freeTranslate } from '@/lib/free-translate';
import { getAiProvider } from '@/lib/ai-env';
import { openAICompatibleFetch } from '@/lib/openai-provider';

export const runtime = 'nodejs';

// Maps short lang codes to full language names for the LLM prompt
const LANGUAGE_NAMES: Record<string, string> = {
  'hi': 'Hindi (हिंदी)',
  'en': 'English',
  'bn': 'Bengali (বাংলা)',
  'te': 'Telugu (తెలుగు)',
  'mr': 'Marathi (मराठी)',
  'ta': 'Tamil (தமிழ்)',
  'gu': 'Gujarati (ગુજરાતી)',
  'kn': 'Kannada (ಕನ್ನಡ)',
  'ml': 'Malayalam (മലയാളം)',
  'pa': 'Punjabi (ਪੰਜਾਬੀ)',
  'or': 'Odia (ଓଡ଼ିଆ)',
  'as': 'Assamese (অसमীয়া)',
  'ur': 'Urdu (اردو)',
};

async function extractTextFromPdf(file: File): Promise<string> {
  const arrayBuffer = await file.arrayBuffer();
  try {
    const { PDFParse } = await import('pdf-parse');
    const parser = new PDFParse({ data: Buffer.from(arrayBuffer) });
    try {
      const result = await parser.getText();
      return String(result?.text || '').trim();
    } finally {
      await parser.destroy();
    }
  } catch (err) {
    console.warn('PDF Parse note:', err);
    // If not a valid PDF binary or parse failed, return empty string so fallback is used
    return '';
  }
}

async function renderPdfPages(file: File): Promise<string[]> {
  const arrayBuffer = await file.arrayBuffer();
  try {
    const { PDFParse } = await import('pdf-parse');
    const parser = new PDFParse({ data: Buffer.from(arrayBuffer) });
    try {
      const result = await parser.getScreenshot({ first: 3, desiredWidth: 1100 });
      return (result.pages || []).map((page) => page.dataUrl).filter(Boolean);
    } finally {
      await parser.destroy();
    }
  } catch (err) {
    console.warn('PDF page rendering note:', err);
    return [];
  }
}

async function callOpenAIGenerate(modelName: string, apiKey: string, parts: any[]) {
  const res = await openAICompatibleFetch(`openai:${modelName}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts }],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: 'application/json',
        maxOutputTokens: 1200,
      },
    }),
  });
  return res;
}

// ── No-AI-key path: rule-based reading of text PDFs ──────────────────────────
const DOC_RULES: Array<{ re: RegExp; type: string; dept: string; service: string; requestType: string; needs: string; next: string }> = [
  { re: /pm[\s-]?kisan|kisan samman/i, type: 'PM-KISAN document', dept: 'Ministry of Agriculture & Farmers Welfare', service: 'PM-KISAN Farmer Registration', requestType: 'scheme', needs: 'Aadhaar, bank account linked to Aadhaar, land records.', next: 'Complete e-KYC at pmkisan.gov.in or a CSC. Helpline 155261.' },
  { re: /ayushman|pm[\s-]?jay|abha/i, type: 'Ayushman Bharat document', dept: 'Health & Family Welfare', service: 'Ayushman Card', requestType: 'health', needs: 'Aadhaar and ration card.', next: 'Visit an empanelled hospital or CSC. Helpline 14555.' },
  { re: /electricity|bijli|kwh|units consumed|discom/i, type: 'Electricity bill', dept: 'Electricity Distribution Company', service: 'Bill payment / complaint', requestType: 'grievance', needs: 'Consumer number and last bill.', next: 'Pay before the due date or raise a billing complaint. Helpline 1912.' },
  { re: /first information report|\bF\.?I\.?R\b|police station/i, type: 'Police FIR / notice', dept: 'Police & Legal Services', service: 'FIR follow-up', requestType: 'legal', needs: 'FIR number and ID proof.', next: 'Keep a copy; free legal aid from DLSA at 15100. Emergency 112.' },
  { re: /ration card|nfsa|public distribution/i, type: 'Ration card document', dept: 'Food & Civil Supplies', service: 'Ration Card Services', requestType: 'scheme', needs: 'Aadhaar of all members, address proof.', next: 'Visit the ration office or state food portal.' },
  { re: /awas|pmay|housing/i, type: 'PM Awas Yojana document', dept: 'Rural Development / Housing', service: 'PMAY Application', requestType: 'scheme', needs: 'Aadhaar, income proof, bank details.', next: 'Apply via gram panchayat or municipal body.' },
  { re: /mgnrega|nrega|job card/i, type: 'MGNREGA document', dept: 'Rural Development', service: 'MGNREGA Job Card', requestType: 'scheme', needs: 'Aadhaar and bank account.', next: 'Contact the gram panchayat.' },
  { re: /summons|court|hearing|advocate/i, type: 'Court document', dept: 'Courts / Legal Services', service: 'Legal aid', requestType: 'legal', needs: 'The summons and ID proof.', next: 'Attend on the given date; free legal aid at 15100.' },
];

async function keylessDocumentResult(text: string, fileName: string, lang: string, isPdf: boolean) {
  const clean = text.replace(/\s+/g, ' ').trim();
  // Pick the document type with the most keyword hits (a passing mention of
  // "PM-KISAN" in a long report should not make it a PM-KISAN form).
  const head = clean.slice(0, 1500);
  const scored = DOC_RULES.map((r) => {
    const all = new RegExp(r.re.source, 'gi');
    const hits = (clean.match(all) || []).length + (head.match(all) || []).length * 2 + (r.re.test(fileName) ? 5 : 0);
    return { r, hits };
  }).sort((a, b) => b.hits - a.hits);
  const rule = scored[0] && scored[0].hits >= 3 ? scored[0].r : undefined;
  const date = clean.match(/\b(\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4})\b/)?.[1] || '';
  const ref = clean.match(/\b(?:ref(?:erence)?|application|case|ticket|consumer|fir)\s*(?:no\.?|number|id|#)?\s*[:\-]?\s*((?=[A-Z0-9\/-]*\d)[A-Z0-9][A-Z0-9\/-]{4,})/i)?.[1] || ''; // must contain a digit
  const name = clean.match(/\b(?:name|applicant)\s*[:\-]\s*([A-Za-z .]{3,40})/i)?.[1]?.trim() || '';
  const english = clean.length > 10
    ? [
        `📌 1. What is this document?\n${rule?.type || 'Official document'}${rule ? ` — ${rule.dept}` : ''}${ref ? `. Reference: ${ref}` : ''}${date ? `. Date: ${date}` : ''}.`,
        `💡 2. What is it about?\n${clean.slice(0, 220)}${clean.length > 220 ? '…' : ''}`,
        `📋 3. What does it require?\n${rule?.needs || 'Keep your Aadhaar and any reference number on the document ready.'}`,
        `⚡ 4. Next steps\n${rule?.next || 'Ask any Bharat Setu agent about it, or file it as a request from here.'}`,
      ].join('\n\n')
    : isPdf
      ? 'This PDF has no readable text (it is a scan). Add a free AI key (GROQ_API_KEY or GEMINI_API_KEY) to read scanned pages, or type the key details to an agent.'
      : 'Photo received. Reading photos needs a free AI key (GROQ_API_KEY or GEMINI_API_KEY). You can still file it as a request or describe it to an agent by voice.';
  const summary = lang.startsWith('en') ? english : await freeTranslate(english, lang, 'en');
  const classification = {
    requestType: rule?.requestType || 'information',
    suggestedDepartment: rule?.dept || 'Government Services',
    suggestedService: rule?.service || 'Document explanation',
    priority: 'low',
    rationale: rule ? 'Matched document keywords' : 'No keywords matched',
  };
  const extraction = { fullName: name, address: '', issueDate: date, referenceNumber: ref, documentType: rule?.type || '', issueSummary: clean.slice(0, 120) };
  return {
    summary,
    extractedText: clean.slice(0, 1000),
    sourceType: isPdf ? 'pdf' : 'image',
    extraction,
    classification,
    prefill: {
      fullName: name, address: '', issueDate: date, referenceNumber: ref,
      category: classification.requestType, priority: 'low',
      suggestedDepartment: classification.suggestedDepartment, suggestedService: classification.suggestedService,
      description: [extraction.issueSummary, rule ? `Document Type: ${rule.type}` : '', ref ? `Reference: ${ref}` : ''].filter(Boolean).join('\n'),
    },
    source: 'keyless',
  };
}

export async function POST(request: NextRequest) {
  try {
    let uploaded: File | null = null;
    let lang = 'hi';
    const contentType = request.headers.get('content-type') || '';
    // Read the bytes ourselves instead of relying on request.formData(). Some
    // iPad port-forward/proxy combinations strip the multipart boundary from
    // Content-Type even though the boundary is still present in the body.
    const rawBody = Buffer.from(await request.arrayBuffer());
    const bodyStart = rawBody.subarray(0, Math.min(rawBody.length, 256)).toString('utf8').trimStart();
    if (contentType.includes('application/json') || bodyStart.startsWith('{')) {
      const body = JSON.parse(rawBody.toString('utf8'));
      const fileData = String(body.fileData || '');
      if (fileData) {
        if (fileData.length > 28_000_000) {
          return NextResponse.json({ error: 'This document is too large. Please upload a file smaller than 20 MB.' }, { status: 413 });
        }
        uploaded = new File(
          [Buffer.from(fileData.replace(/^data:[^,]+,/, ''), 'base64')],
          String(body.fileName || 'document'),
          { type: String(body.mimeType || 'application/octet-stream') },
        );
      }
      lang = String(body.lang || 'hi');
    } else {
      const latin = rawBody.toString('latin1');
      const headerBoundary = contentType.match(/boundary=(?:"([^"]+)"|([^;\s]+))/i);
      const firstLineEnd = latin.indexOf('\r\n');
      const bodyBoundary = firstLineEnd > 2 && latin.startsWith('--') ? latin.slice(2, firstLineEnd) : '';
      const boundary = headerBoundary?.[1] || headerBoundary?.[2] || bodyBoundary;
      if (!boundary) {
        return NextResponse.json({ error: 'The upload arrived without file boundary information. Please select the PDF again and retry.' }, { status: 400 });
      }

      const fileHeader = /Content-Disposition:[^\r\n]*name="(?:file|image)"(?:;\s*filename="([^"]*)")?[^\r\n]*\r\n(?:Content-Type:\s*([^\r\n]+)\r\n)?\r\n/i.exec(latin);
      if (fileHeader) {
        const dataStart = (fileHeader.index || 0) + fileHeader[0].length;
        const dataEnd = latin.indexOf(`\r\n--${boundary}`, dataStart);
        if (dataEnd > dataStart) {
          const filename = fileHeader[1] || 'document';
          const inferredMime = filename.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg';
          uploaded = new File([rawBody.subarray(dataStart, dataEnd)], filename, {
            type: (fileHeader[2] || inferredMime).trim(),
          });
        }
      }
      const langMatch = /Content-Disposition:[^\r\n]*name="lang"[^\r\n]*\r\n\r\n([^\r\n]*)/i.exec(latin);
      lang = langMatch?.[1] || 'hi';
    }
    const langName = LANGUAGE_NAMES[lang.split('-')[0]] || 'English';

    if (!uploaded) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 });
    }

    const mime = String(uploaded.type || '').toLowerCase();
    const isPdf = mime === 'application/pdf' || uploaded.name.toLowerCase().endsWith('.pdf');

    const apiKey = getGeminiApiKey();
    if (!apiKey) {
      const text = isPdf ? await extractTextFromPdf(uploaded).catch(() => '') : '';
      return NextResponse.json(await keylessDocumentResult(text, uploaded.name, lang, isPdf));
    }

    let parts: any[] = [];
    let extractedPdfText = '';

    if (isPdf) {
      extractedPdfText = await extractTextFromPdf(uploaded);

      // If PDF has readable text
      if (extractedPdfText && extractedPdfText.length > 10) {
        parts.push({
          text: `Here is the extracted text from the uploaded PDF document named "${uploaded.name}":\n\n"""\n${extractedPdfText.slice(0, 20000)}\n"""`
        });
      } else {
        // Render scanned PDFs to images. Direct PDF attachments through the
        // browser bridge can silently return an empty JSON object on iPad.
        const pageImages = await renderPdfPages(uploaded);
        for (const dataUrl of pageImages) {
          const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
          if (match) parts.push({ inlineData: { mimeType: match[1], data: match[2] } });
        }
        if (pageImages.length === 0) {
          // Could not read or render the PDF locally. Gemini and OpenAI read
          // PDFs natively, so send the file itself; otherwise use the rules.
          const kind = getAiProvider().kind;
          if (kind !== 'gemini' && kind !== 'openai') {
            return NextResponse.json(await keylessDocumentResult(extractedPdfText, uploaded.name, lang, true));
          }
          parts.push({
            inlineData: {
              mimeType: 'application/pdf',
              data: Buffer.from(await uploaded.arrayBuffer()).toString('base64'),
              filename: uploaded.name,
            },
          });
        }
        parts.push({
          text: pageImages.length
            ? `These images are the first ${pageImages.length} pages of the scanned PDF "${uploaded.name}". Read only the visible content.`
            : `This is the PDF document "${uploaded.name}". Read only its visible content.`
        });
      }
    } else {
      // Photo / image upload -> OpenAI vision
      const imageBytes = await uploaded.arrayBuffer();
      const base64Image = Buffer.from(imageBytes).toString('base64');
      const imageMimeType = uploaded.type || 'image/jpeg';

      parts.push({
        inlineData: {
          mimeType: imageMimeType,
          data: base64Image,
        }
      });
      parts.push({
        text: `Here is an image of an official Indian document or letter named "${uploaded.name}". Please read all visible text and layout carefully.`
      });
    }

    const systemPrompt = `You are the AI Document Explainer on the Bharat Setu governance platform.
Your task is to analyze official Indian government documents (applications, scheme forms, letters, notices, ration cards, FIRs, land records, electricity bills, hospital discharge/prescriptions).

Target Language: You MUST write the "summary" value in ${langName}.

Generate a STRICT JSON response adhering exactly to this format:
{
  "summary": "A concise explanation in ${langName}, maximum 160 words total. Use these four short sections:
📌 1. What is this document?
(Name of the document/scheme, issuing government department or ministry)

💡 2. What is it about?
(Explain the core purpose, what benefit or action it grants, key amounts/rules)

📋 3. What does it require?
(List all mandatory documents, required eligibility details like land records/Aadhaar/income/age, and prerequisites)

⚡ 4. Next Steps / Action to Take
(Clear instructions on where and how to submit, official portals or CSC centres, helpline numbers)",
  "extractedText": "Key text or transcript extracted from the document",
  "extraction": {
    "fullName": "Name of citizen/applicant if found, or empty string",
    "address": "Address or location if found, or empty string",
    "issueDate": "Date on document (DD/MM/YYYY) if found, or empty string",
    "referenceNumber": "Application/Case/Reference/Ticket ID if found, or empty string",
    "documentType": "e.g. PM-Kisan Samman Nidhi Application Form",
    "issueSummary": "1-sentence summary of the document"
  },
  "classification": {
    "requestType": "scheme | grievance | health | legal | finance | information",
    "suggestedDepartment": "Accurate department name (e.g. 'Ministry of Agriculture & Farmers Welfare', 'Health & Family Welfare', 'Revenue & Land Records', 'Municipal Corporation', 'Police & Legal Services', 'Banking & Financial Services')",
    "suggestedService": "Specific service name (e.g. 'PM-Kisan Farmer Registration', 'Ayushman Card Generation', 'Civic Grievance Redressal')",
    "priority": "critical | high | medium | low",
    "rationale": "Brief reason for classification"
  }
}

Rules:
- Keep the entire summary under 160 words, with 1-2 short sentences per section. Keep extractedText under 800 characters.
- Return plain text inside JSON values. Do not create Markdown links.
- For PM-KISAN, PM-Awas, Ayushman Bharat, MGNREGA, or other welfare forms: ALWAYS classify as requestType: "scheme" with the respective Ministry.
- Do NOT classify agricultural/farmer or general scheme forms as legal/police.
- Ensure the summary is informative, polite, and directly addresses what the citizen needs to know and what they must prepare.`;

    parts.push({ text: systemPrompt });

    const primaryModel = geminiConfig.model || 'gemini-3.6-flash';
    let response = await callOpenAIGenerate(primaryModel, apiKey, parts);

    if (!response.ok) {
      const err = await response.text();
      console.error('Document Assistant AI error, using rule-based reading:', err.slice(0, 200));
      return NextResponse.json(await keylessDocumentResult(extractedPdfText, uploaded.name, lang, isPdf));
    }

    const data = await response.json();
    const rawContent = data.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
    let parsedResult: any = {};

    // The bridge may return JSON wrapped in markdown fences, prose, or as an
    // escaped JSON string. Normalize all of those forms before rendering so
    // citizens never see the transport object itself.
    const decodeEntities = (value: string) => value
      .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
      .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
      .replace(/&quot;/gi, '"')
      .replace(/&amp;/gi, '&')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>');

    const extractStringField = (value: string, field: string): string => {
      const text = decodeEntities(value);
      const marker = new RegExp(`"${field}"\\s*:\\s*"`, 'i').exec(text);
      if (!marker) return '';
      const start = (marker.index || 0) + marker[0].length - 1;
      let escaped = false;
      for (let i = start + 1; i < text.length; i += 1) {
        const char = text[i];
        if (char === '"' && !escaped) {
          try { return JSON.parse(text.slice(start, i + 1)); } catch { return ''; }
        }
        escaped = char === '\\' ? !escaped : false;
      }
      return '';
    };

    const parseStructuredResponse = (value: unknown): any | null => {
      if (typeof value !== 'string') return value && typeof value === 'object' ? value : null;
      let text = decodeEntities(value).trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
      for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
          const parsed = JSON.parse(text);
          if (typeof parsed === 'string') { text = parsed.trim(); continue; }
          return parsed;
        } catch { /* try extracting the outermost object below */ }
        const start = text.indexOf('{');
        const end = text.lastIndexOf('}');
        if (start < 0 || end <= start) break;
        text = text.slice(start, end + 1);
      }
      // ChatGPT may finish the summary but hit its output limit while writing
      // later fields. Recover the completed summary instead of showing JSON.
      const recoveredSummary = extractStringField(text, 'summary');
      return recoveredSummary ? { summary: recoveredSummary } : null;
    };

    parsedResult = parseStructuredResponse(rawContent) || { summary: rawContent };
    // Some models put the entire structured object inside `summary`.
    const nested = parseStructuredResponse(parsedResult.summary);
    if (nested && typeof nested === 'object' && nested.summary) parsedResult = nested;

    const extraction = parsedResult.extraction || {};
    const classification = parsedResult.classification || {};
    const documentType = String(parsedResult.extraction?.documentType || '').toLowerCase();
    if (/audit|technical|log|bitchat|messaging|export/.test(documentType)) {
      classification.requestType = 'information';
      classification.suggestedDepartment = 'Not applicable — technical document';
      classification.suggestedService = 'Document interpretation';
      classification.priority = 'low';
    }
    let summary = String(parsedResult.summary || '').trim();
    if (!summary || summary === '{}' || summary === '[]') {
      return NextResponse.json({ error: 'The document was received, but its contents could not be read. Please retry or upload clear page images.' }, { status: 422 });
    }
    // Models occasionally place the complete JSON object in `summary`.
    // Unwrap it at the API boundary so clients receive display text.
    if (typeof summary === 'string' && summary.trim().startsWith('{')) {
      try {
        const wrapped = JSON.parse(summary) as { summary?: unknown };
        if (typeof wrapped.summary === 'string') summary = wrapped.summary;
      } catch {
        // Preserve non-JSON text.
      }
    }
    summary = decodeEntities(String(summary))
      .replace(/\[([^\]]+)\]\((?:https?:\/\/)?[^)]+\)/g, '$1')
      .trim();
    const summaryWords = summary.split(/\s+/);
    if (summaryWords.length > 190) summary = `${summaryWords.slice(0, 190).join(' ')}…`;
    const summaryLower = summary.toLowerCase();
    if (/academic|mini-project|mini project|project synopsis|university|institute of technology/.test(summaryLower)) {
      classification.requestType = 'information';
      classification.suggestedDepartment = classification.suggestedDepartment || 'Not applicable — academic document';
      classification.suggestedService = classification.suggestedService || 'Academic document explanation';
      classification.priority = 'low';
    }
    classification.requestType ||= 'information';
    classification.suggestedDepartment ||= 'Not identified';
    classification.suggestedService ||= 'Document explanation';
    classification.priority ||= 'low';
    const ocrText = parsedResult.extractedText || extractedPdfText || '';

    const prefill = {
      fullName: extraction.fullName || '',
      address: extraction.address || '',
      issueDate: extraction.issueDate || '',
      referenceNumber: extraction.referenceNumber || '',
      category: classification.requestType || 'scheme',
      priority: classification.priority || 'medium',
      suggestedDepartment: classification.suggestedDepartment || 'Government Services',
      suggestedService: classification.suggestedService || 'Document Processing',
      description: [
        extraction.issueSummary,
        extraction.documentType ? `Document Type: ${extraction.documentType}` : '',
        extraction.referenceNumber ? `Reference: ${extraction.referenceNumber}` : '',
      ].filter(Boolean).join('\n'),
    };

    return NextResponse.json({
      summary,
      extractedText: ocrText.substring(0, 1000),
      sourceType: isPdf ? 'pdf' : 'image',
      extraction,
      classification,
      prefill,
    });

  } catch (error: unknown) {
    console.error('Document Assistant Error:', error);
    const message = error instanceof Error ? error.message : 'Internal server error processing document';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
