import { createClient } from '@supabase/supabase-js';

const DEFAULT_SUPABASE_URL = 'https://puxxntpotgzjtqbhqzlw.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY = 'sb_publishable_CKys5YwbxVRQoip7H5nENw_w6zod-dp';

function resolveValidSupabaseUrl(raw: unknown): string {
  if (typeof raw === 'string') {
    const cleaned = raw.trim().replace(/^['"]|['"]$/g, '');
    if (cleaned) {
      try {
        const parsed = new URL(cleaned);
        if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
          return cleaned;
        }
      } catch {
        // Fall through to default valid URL
      }
    }
  }
  return DEFAULT_SUPABASE_URL;
}

function resolveAnonKey(raw: unknown): string {
  if (typeof raw === 'string') {
    const cleaned = raw.trim().replace(/^['"]|['"]$/g, '');
    if (cleaned && !cleaned.startsWith('MY_')) {
      return cleaned;
    }
  }
  return DEFAULT_SUPABASE_ANON_KEY;
}

/**
 * Public Supabase client configuration.
 * Only the project URL and publishable/anon key belong in client apps.
 * Never place service-role keys, GitHub secrets, or LLM keys in client code.
 */
export const SUPABASE_URL = resolveValidSupabaseUrl(import.meta.env.VITE_SUPABASE_URL);
export const SUPABASE_ANON_KEY = resolveAnonKey(import.meta.env.VITE_SUPABASE_ANON_KEY);

export const STORAGE_BUCKET = 'project-docs';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  },
});

export async function getAccessToken(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}
