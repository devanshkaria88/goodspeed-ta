/** The authenticated principal, extracted from a verified Supabase JWT. */
export interface AuthUser {
  id: string;
  email: string | null;
  role: string | null;
}
