import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = "https://vtwlcaikxfnhngisgfgu.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_quhpp0-c0W7RmKdXlfYR7g_cgbxx_v5";

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    storageKey: 'sb-vtwlcaikxfnhngisgfgu-auth-token', // Restabelece a chave padrão exata do projeto no Supabase
    storage: window.localStorage,
    flowType: 'pkce'
  },
  global: {
    headers: {
      'x-client-info': 'autoboard-resilient-client'
    }
  }
});
