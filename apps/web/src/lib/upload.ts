import { apiBaseUrl, getAccessToken } from './api';
import type { DocumentDto } from './api-types';

/**
 * Uploads a PDF/TXT file as a new document. Multipart can't go through
 * openapi-fetch cleanly, so this is a thin transport; the return type is still
 * the generated DocumentDto.
 */
export async function uploadDocument(file: File): Promise<DocumentDto> {
  const token = await getAccessToken();
  const form = new FormData();
  form.append('file', file);

  const response = await fetch(`${apiBaseUrl}/documents/upload`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: form,
  });

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { message?: string } | null;
    throw new Error(body?.message ?? 'Upload failed');
  }
  return response.json() as Promise<DocumentDto>;
}
