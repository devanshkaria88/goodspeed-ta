import { createApiClient } from '@goodspeed/api-client';

/**
 * Browser-side API client. Talks to the public API URL baked in at build time.
 * Auth (Bearer token from the Supabase session) is wired in Phase 1.
 */
const baseUrl = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

export const api = createApiClient({ baseUrl });
