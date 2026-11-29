import { join } from 'path';

/**
 * Folder for the local case store and uploaded attachments.
 * - DATA_DIR if set
 * - /tmp on Vercel (the project folder is read-only there; /tmp is writable
 *   but temporary, which is fine for a demo deployment)
 * - .local-data in the project folder everywhere else (Docker mounts a volume here)
 */
export function dataDir(...parts: string[]): string {
  const base = process.env.DATA_DIR?.trim()
    || (process.env.VERCEL ? '/tmp/bharat-setu' : join(process.cwd(), '.local-data'));
  return join(base, ...parts);
}
