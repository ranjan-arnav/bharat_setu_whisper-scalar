import { generateOpenAI, OPENAI_MODEL, OPENAI_COMPLEX_MODEL } from '@/lib/openai-provider';

// Keep this interface for existing routes while their provider is OpenAI.
export class AzureKeyCredential {
  constructor(public key: string) {}
}

export function isUnexpected(res: any) {
  return Number(res.status) >= 400 || !res.body?.choices || !!res.body?.error;
}

export default function ModelClient(_endpoint: string, _credential: AzureKeyCredential) {
  return {
    path: (_path: string) => ({
      post: async (options: any): Promise<any> => {
        const body = options.body || {};
        const messages = body.messages || [];
        let instructions = '';
        const input: Array<{ role: 'user' | 'assistant'; content: any }> = [];
        for (let i = 0; i < messages.length; i++) {
          const message = messages[i];
          if (message.role === 'system' || message.role === 'developer') {
            instructions += `${message.content}\n`;
          } else {
            const isImageMessage = message.role === 'user' && i === messages.length - 1 && body.imageBase64;
            input.push({
              role: message.role === 'assistant' ? 'assistant' : 'user',
              content: isImageMessage ? [
                { type: 'input_text', text: String(message.content) },
                { type: 'input_image', image_url: `data:${body.imageMimeType || 'image/jpeg'};base64,${body.imageBase64}` },
              ] : String(message.content),
            });
          }
        }
        try {
          const content = await generateOpenAI(input, {
            instructions,
            model: body.imageBase64 ? OPENAI_COMPLEX_MODEL : OPENAI_MODEL,
            maxOutputTokens: body.max_tokens || 700,
            json: body.response_format?.type === 'json_object',
          });
          return { status: '200', body: { choices: [{ message: { content } }] } };
        } catch (error) {
          return { status: '502', body: { error: { message: error instanceof Error ? error.message : 'OpenAI request failed' } } };
        }
      },
    }),
  };
}
