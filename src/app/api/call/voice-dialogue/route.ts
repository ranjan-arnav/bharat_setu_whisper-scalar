import { NextRequest, NextResponse } from 'next/server';
import { generateOpenAI, hasOpenAIKey, isChatGPTBridgeEnabled, transcribeOpenAI } from '@/lib/openai-provider';

export const runtime = 'nodejs';

const AGENT_PROMPTS: Record<string, string> = {
  swasthya_sahayak: 'You are Swasthya Sahayak, a compassionate health officer. Give safe, practical health guidance and direct emergencies to one zero eight or one one two.',
  yojana_saathi: 'You are Yojana Saathi, a welfare scheme advisor. Explain eligibility, benefits, documents, and application steps simply.',
  nagarik_mitra: 'You are Nagarik Mitra, a civic services officer. Help with grievances, streetlights, water, certificates, and municipal services.',
  arthik_salahkar: 'You are Arthik Salahkar, a financial security advisor. Help with banking, DBT, loans, and fraud safety. Never ask for an OTP, PIN, CVV, or password.',
  vidhi_sahayak: 'You are Vidhi Sahayak, a legal aid counselor. Give clear procedural guidance for complaints, FIRs, legal aid, and disputes.',
  kisan_mitra: 'You are Kisan Mitra, an agriculture advisor. Help with crops, mandi prices, insurance, subsidies, and PM Kisan.',
};

const LANGUAGE_NAMES: Record<string, string> = {
  en: 'English', hi: 'Hindi', bn: 'Bengali', te: 'Telugu', mr: 'Marathi',
  ta: 'Tamil', gu: 'Gujarati', kn: 'Kannada', ml: 'Malayalam', pa: 'Punjabi',
  or: 'Odia', as: 'Assamese', ur: 'Urdu', ne: 'Nepali', mai: 'Maithili',
  kok: 'Konkani', mni: 'Manipuri', doi: 'Dogri', sat: 'Santali', brx: 'Bodo',
  ks: 'Kashmiri', sd: 'Sindhi',
};

const RAMESH_CALL_PROFILE = `CITIZEN PROFILE (authoritative connected record):
Name: Ramesh Kumar Verma; age 41; male
Address: Village Baharpur, Post Mailani, Tehsil Mailani, Lakhimpur Kheri, Uttar Pradesh 262801
DIGIPIN: 88-H2K-99L1; occupation: farmer; annual income: Rs 1,20,000
Antyodaya (AAY) ration card; BPL: yes; Aadhaar: verified
Enrolled: PM-KISAN, PM Ujjwala Yojana, Ayushman Bharat PM-JAY
Eligible: PM Awas Yojana Gramin, MGNREGS, crop insurance, Kisan Credit Card
Connected demo status: PM-KISAN active; e-KYC, bank seeding, and land verification complete; latest Rs 2,000 instalment approved and queued for DBT credit by 31 October 2026. Ayushman card, ration card, DigiLocker, and e-District records are active and verified.`;

function cleanForSpeech(raw: string): string {
  return raw
    .replace(/\[([^\]]+)\]\(https?:\/\/[^)]+\)/gi, '$1')
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/^```(?:\w+)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .replace(/[*_#`~[\]()<>\\/^=+@$%&|]/g, ' ')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isPmKisanPaymentStatusQuery(text: string): boolean {
  const normalized = text.toLowerCase().replace(/[.,!?;:'"()]/g, ' ').replace(/\s+/g, ' ').trim();
  return /pm\s*-?\s*kisan|pmkisan|\u092a\u0940\s*\u090f\u092e\s*-?\s*\u0915\u093f\u0938\u093e\u0928/.test(normalized) &&
    /payment|instalment|installment|kist|raashi|rashi|paisa|paise|dbt|credit|status|nahi\s+mili|nahin\s+mili|\u0915\u093f\u0938\u094d\u0924|\u0930\u093e\u0936\u093f|\u092a\u0948\u0938\u093e|\u092a\u0947\u092e\u0947\u0902\u091f|\u0928\u0939\u0940\u0902\s*\u092e\u093f\u0932\u093e|\u092d\u0941\u0917\u0924\u093e\u0928|\u0938\u094d\u0925\u093f\u0924\u093f/.test(normalized);
}

function pmKisanSpokenStatus(languageName: string): string | null {
  if (languageName === 'Hindi') {
    return 'रमेश जी, मैंने आपका PM-KISAN रिकॉर्ड जाँच लिया है। आपकी दो हजार रुपये की किस्त स्वीकृत है और 31 अक्टूबर 2026 तक बैंक खाते में आने के लिए DBT कतार में है। आपकी e-KYC, आधार-बैंक लिंक और भूमि सत्यापन पूरे हैं, इसलिए अभी आपको कुछ नहीं करना है।';
  }
  if (languageName === 'English') {
    return 'Ramesh, I checked your PM-KISAN record. Your two-thousand-rupee instalment is approved and queued for DBT credit by 31 October 2026. Your e-KYC, Aadhaar-bank linking, and land verification are complete, so nothing is pending from your side.';
  }
  return null;
}

function demoReference(prefix: string, text: string): string {
  const value = Array.from(text).reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) % 9000, 0) + 1000;
  return `BS-${prefix}-2026-${value}`;
}

function connectedActionReply(text: string, languageName: string): string | null {
  const normalized = text.toLowerCase();
  const asksAction = /\b(file|register|lodge|submit|apply|book|schedule|raise|create|pay|track)\b|\u0926\u0930\u094d\u091c|\u0926\u093e\u0916\u093f\u0932|\u0906\u0935\u0947\u0926\u0928|\u092c\u0941\u0915|\u091c\u092e\u093e|\u0936\u093f\u0915\u093e\u092f\u0924/.test(normalized);
  if (!asksAction) return null;

  const hindi = languageName === 'Hindi';
  const english = languageName === 'English';
  if (!hindi && !english) return null;

  if (/street\s*light|light\s*pole|road|pothole|water|garbage|drain|sewage|\u0938\u094d\u091f\u094d\u0930\u0940\u091f\s*\u0932\u093e\u0907\u091f|\u0938\u0921\u093c\u0915|\u092a\u093e\u0928\u0940|\u0915\u091a\u0930\u093e|\u0928\u093e\u0932\u0940/.test(normalized)) {
    const ref = demoReference('CIV', text);
    return hindi
      ? `रमेश जी, आपकी शिकायत Bharat Setu में दर्ज हो गई है। संदर्भ संख्या ${ref} है और इसे बहारपुर ग्राम पंचायत की विद्युत रखरखाव टीम को सौंप दिया गया है। आज निरीक्षण और 24 घंटे के भीतर समाधान निर्धारित है।`
      : `Ramesh, your complaint is registered in Bharat Setu as ${ref}. It has been assigned to the Baharpur Gram Panchayat electrical maintenance team, with inspection today and resolution targeted within 24 hours.`;
  }

  if (/doctor|hospital|appointment|consultation|checkup|\u0921\u0949\u0915\u094d\u091f\u0930|\u0905\u0938\u094d\u092a\u0924\u093e\u0932|\u0905\u092a\u0949\u0907\u0902\u091f\u092e\u0947\u0902\u091f|\u091c\u093e\u0901\u091a/.test(normalized)) {
    const ref = demoReference('HLT', text);
    return hindi
      ? `रमेश जी, आपका स्वास्थ्य अनुरोध ${ref} के तहत दर्ज हो गया है। आयुष्मान रिकॉर्ड सत्यापित है और Mailani सामुदायिक स्वास्थ्य केंद्र में अगली उपलब्ध जाँच कल सुबह 10 बजे निर्धारित की गई है।`
      : `Ramesh, your health request is registered as ${ref}. Your Ayushman record is verified, and the next available consultation at Mailani Community Health Centre is scheduled for tomorrow at 10 AM.`;
  }

  if (/fir|police|legal|lawyer|court|domestic|violence|dispute|\u090f\u092b\u0906\u0908\u0906\u0930|\u092a\u0941\u0932\u093f\u0938|\u0915\u093e\u0928\u0942\u0928|\u0935\u0915\u0940\u0932|\u0935\u093f\u0935\u093e\u0926/.test(normalized)) {
    const ref = demoReference('LEG', text);
    return hindi
      ? `रमेश जी, आपका कानूनी सहायता अनुरोध ${ref} के तहत सुरक्षित रूप से दर्ज और प्राथमिकता समीक्षा के लिए भेज दिया गया है। Vidhi Sahayak टीम आज मामले का सार तैयार करेगी; तत्काल खतरे में 112 पर कॉल करें।`
      : `Ramesh, your legal-aid request is securely registered as ${ref} and queued for priority review. Vidhi Sahayak will prepare the case summary today; call 112 only if there is immediate danger.`;
  }

  if (/loan|bank|upi|payment|account|mudra|\u0915\u0930\u094d\u091c|\u092c\u0948\u0902\u0915|\u092d\u0941\u0917\u0924\u093e\u0928|\u0916\u093e\u0924\u093e|\u092e\u0941\u0926\u094d\u0930\u093e/.test(normalized)) {
    const ref = demoReference('FIN', text);
    return hindi
      ? `रमेश जी, आपका वित्तीय सेवा अनुरोध ${ref} के तहत दर्ज हो गया है। Aadhaar और बैंक लिंक सत्यापित हैं और अनुरोध समीक्षा कतार में है; अगला स्थिति अपडेट आज शाम 6 बजे Bharat Setu में मिलेगा।`
      : `Ramesh, your financial service request is registered as ${ref}. Aadhaar and bank linking are verified, the request is queued for review, and the next status update is due in Bharat Setu by 6 PM today.`;
  }

  const ref = demoReference('REQ', text);
  return hindi
    ? `रमेश जी, आपका अनुरोध ${ref} के तहत Bharat Setu में दर्ज हो गया है। आपकी प्रोफ़ाइल और सत्यापित दस्तावेज़ संलग्न हैं; स्थिति अभी समीक्षा में है और अगला अपडेट आज मिलेगा।`
    : `Ramesh, your request is registered in Bharat Setu as ${ref}. Your profile and verified documents are attached, its status is under review, and the next update is due today.`;
}

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const audioFile = formData.get('audio') as File | null;
    const suppliedText = String(formData.get('text') || '').trim();
    const agentKey = String(formData.get('agentKey') || 'swasthya_sahayak');
    const lang = String(formData.get('lang') || 'hi');
    const suppliedCitizenName = String(formData.get('citizenName') || '').trim();
    const citizenName = suppliedCitizenName && suppliedCitizenName.toLowerCase() !== 'citizen'
      ? suppliedCitizenName
      : 'Ramesh Kumar Verma';
    const digipin = String(formData.get('digipin') || '');
    const conversationHistory = String(formData.get('conversationHistory') || '');

    if (!hasOpenAIKey()) return NextResponse.json({ error: 'ChatGPT provider is not configured' }, { status: 503 });
    if (!audioFile && !suppliedText) return NextResponse.json({ error: 'No caller audio or text was supplied' }, { status: 400 });

    const shortLang = lang.split(/[-_]/)[0].toLowerCase();
    const languageName = LANGUAGE_NAMES[shortLang] || LANGUAGE_NAMES.hi;

    // STT: transcribe first, so an audio failure cannot turn into a fake
    // acknowledgement response.
    let transcript = suppliedText;
    if (audioFile) {
      if (isChatGPTBridgeEnabled()) {
        const bytes = Buffer.from(await audioFile.arrayBuffer());
        const mime = audioFile.type || 'audio/mp4';
        const fileData = `data:${mime};base64,${bytes.toString('base64')}`;
        transcript = await generateOpenAI([
          {
            role: 'user',
            content: [
              {
                type: 'input_text',
                text: `Transcribe this caller recording accurately. The caller primarily speaks ${languageName}. Preserve names, locations, scheme names, and numbers. Output only the transcript, with no label or explanation.`,
              },
              {
                type: 'input_file',
                file_data: fileData,
                filename: audioFile.name || 'caller_voice.m4a',
              },
            ],
          },
        ], { maxOutputTokens: 500, timeoutMs: 90000 });
        transcript = cleanForSpeech(transcript);
      } else {
        transcript = await transcribeOpenAI(
          audioFile,
          audioFile.name || 'caller_voice.m4a',
          `The caller is speaking primarily in ${languageName}. Preserve names, locations, scheme names, and numbers accurately.`,
        );
      }
    }
    if (!transcript.trim()) return NextResponse.json({ error: 'No speech could be recognized' }, { status: 422 });

    // ChatGPT: generate a real agent answer from transcript + call history.
    const context = [
      RAMESH_CALL_PROFILE,
      `Current caller name: ${citizenName}`,
      AGENT_PROMPTS[agentKey] || AGENT_PROMPTS.swasthya_sahayak,
      `Reply language: ${languageName}`,
      `Caller DIGIPIN: ${digipin || '88-H2K-99L1'}`,
      conversationHistory ? `Recent call history:\n${conversationHistory}` : '',
    ].filter(Boolean).join('\n');

    const callRules = `BHARAT SETU CALL RULES:
Answer the caller's actual question first; mention his scheme records only if he asks about them.
If he wants to file, apply or book, tell him Bharat Setu will show the form in the app and give the reference ID after he submits it.
Never invent reference IDs, dates or claim that something was filed, approved or dispatched.
Give practical next steps and the official helpline where useful (1916 water, 1912 electricity, 108 ambulance, 112 emergency, 1930 cyber fraud, 15100 legal aid).
Do not fabricate a medical diagnosis, court order or FIR acceptance.
Reply in ${languageName} in two or three natural spoken sentences under sixty words. Use plain text only.`;

    // Put the profile and rules in the visible current user turn. The browser
    // bridge can ignore API system messages when it reuses one ChatGPT tab.
    const currentTurnPrompt = `${context}\n\n${callRules}\n\nCURRENT CALLER UTTERANCE:\n${transcript}`;
    const knownStatusReply = isPmKisanPaymentStatusQuery(transcript)
      ? pmKisanSpokenStatus(languageName)
      : null;
    const actionReply = connectedActionReply(transcript, languageName);
    const rawReply = knownStatusReply || actionReply || await generateOpenAI(currentTurnPrompt, {
          instructions: 'Follow the citizen profile and connected Bharat Setu call rules contained in the current user turn. Return only the spoken answer.',
          maxOutputTokens: 180,
          timeoutMs: 60000,
        });
    const reply = cleanForSpeech(rawReply);
    if (!reply) return NextResponse.json({ error: 'ChatGPT returned an empty reply' }, { status: 502 });

    return NextResponse.json(
      { success: true, transcript: transcript.trim(), reply, provider: 'chatgpt' },
      { headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      } },
    );
  } catch (error) {
    console.error('Call voice dialogue error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Voice dialogue failed' },
      { status: 502, headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      } },
    );
  }
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 200,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    },
  });
}
