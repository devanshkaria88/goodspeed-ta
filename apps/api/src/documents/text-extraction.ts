import { BadRequestException } from '@nestjs/common';

/** The fields we use from a multer upload, without depending on its global types. */
export interface UploadedFileLike {
  originalname: string;
  mimetype: string;
  buffer: Buffer;
  size: number;
}

interface UnpdfModule {
  getDocumentProxy(data: Uint8Array): Promise<unknown>;
  extractText(
    pdf: unknown,
    options: { mergePages: boolean },
  ): Promise<{ totalPages: number; text: string | string[] }>;
}

// unpdf is ESM-only. This indirection hides the dynamic import from TypeScript's
// CommonJS downleveling, so Node loads unpdf natively as ESM at runtime.
const importEsm = new Function('specifier', 'return import(specifier)') as <T>(
  specifier: string,
) => Promise<T>;

/** Extract plain text from an uploaded PDF or TXT file. */
export async function extractDocumentText(file: UploadedFileLike): Promise<string> {
  const name = file.originalname.toLowerCase();
  const isPdf = file.mimetype === 'application/pdf' || name.endsWith('.pdf');
  const isText =
    file.mimetype === 'text/plain' ||
    file.mimetype === 'text/markdown' ||
    name.endsWith('.txt') ||
    name.endsWith('.md');

  if (isPdf) {
    const { getDocumentProxy, extractText } = await importEsm<UnpdfModule>('unpdf');
    const pdf = await getDocumentProxy(new Uint8Array(file.buffer));
    const { text } = await extractText(pdf, { mergePages: true });
    return Array.isArray(text) ? text.join('\n') : text;
  }
  if (isText) {
    return file.buffer.toString('utf-8');
  }

  throw new BadRequestException('Unsupported file type. Upload a PDF or TXT file.');
}

/** Derive a readable document title from an uploaded file name. */
export function titleFromFilename(filename: string): string {
  const base = filename
    .replace(/\.[^./\\]+$/, '')
    .replace(/[._-]+/g, ' ')
    .trim();
  return base || 'Untitled upload';
}
