import { createApiClient } from '@goodspeed/api-client';
import { getSupabase, isSupabaseConfigured } from './supabase';

export const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

/** The current Supabase access token, or null when not signed in / not configured. */
export async function getAccessToken(): Promise<string | null> {
  if (!isSupabaseConfigured) return null;
  const { data } = await getSupabase().auth.getSession();
  return data.session?.access_token ?? null;
}

/**
 * The single typed API client for the browser. Every request automatically
 * carries the current Supabase access token, so the API can verify it and
 * enforce RLS. Types come from the generated OpenAPI client.
 */
export const api = createApiClient({
  baseUrl: apiBaseUrl,
  getToken: getAccessToken,
});
