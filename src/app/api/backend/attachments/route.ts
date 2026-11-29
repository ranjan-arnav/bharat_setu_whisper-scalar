import { dataDir } from '../../../../../BACKEND/src/data-dir';
import { randomUUID } from 'crypto';
import { mkdir, writeFile } from 'fs/promises';
import { join } from 'path';
import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';

const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES: Record<string, string> = {
  'application/pdf': '.pdf',
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

export async function POST(request: NextRequest) {
  try {
    let data: FormData;
    try {
      data = await request.formData();
    } catch {
      return NextResponse.json({ error: 'A document is required.' }, { status: 400 });
    }
    const file = data.get('file');
    if (!(file instanceof File) || !ALLOWED_TYPES[file.type] || file.size === 0 || file.size > MAX_BYTES) {
      return NextResponse.json({ error: 'Choose a PDF or image under 5 MB.' }, { status: 400 });
    }

    const id = randomUUID();
    const directory = dataDir('attachments');
    await mkdir(directory, { recursive: true });
    await writeFile(join(directory, id + ALLOWED_TYPES[file.type]), Buffer.from(await file.arrayBuffer()), { flag: 'wx' });
    return NextResponse.json({ success: true, attachment: { id, name: file.name, type: file.type, size: file.size } });
  } catch (error) {
    console.error('Attachment upload failed:', error);
    return NextResponse.json({ error: 'Unable to store the document. Please try again.' }, { status: 500 });
  }
}

// Officers open a citizen's photo/document from the case view.
export async function GET(request: NextRequest) {
  const id = request.nextUrl.searchParams.get('id') || '';
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'Invalid id' }, { status: 400 });
  const { readFile } = await import('fs/promises');
  for (const [type, ext] of Object.entries(ALLOWED_TYPES)) {
    try {
      const bytes = await readFile(dataDir('attachments', id + ext));
      return new NextResponse(new Uint8Array(bytes), { headers: { 'Content-Type': type, 'Cache-Control': 'private, max-age=3600' } });
    } catch { /* try next extension */ }
  }
  return NextResponse.json({ error: 'Not found' }, { status: 404 });
}
