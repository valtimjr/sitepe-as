import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useSession } from '@/components/SessionContextProvider';
import { useCompany } from '@/context/CompanyContext';

export interface UserShift {
  id: string;
  name: string;
  ref_code: string;
  entry_time: string;
  exit_time: string;
}

const cache = new Map<string, UserShift | null>();

/** Turno do usuário (pelo `profile.shift_code` e a empresa), com cache da sessão. */
export const useUserShift = () => {
  const { profile } = useSession();
  const { company } = useCompany();
  const code = profile?.shift_code;
  const key = code ? `${code}|${company}` : null;
  const [shift, setShift] = useState<UserShift | null>(() => (key ? cache.get(key) ?? null : null));

  useEffect(() => {
    if (!key || !code) {
      setShift(null);
      return;
    }
    if (cache.has(key)) {
      setShift(cache.get(key) ?? null);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const { data } = await supabase
          .from('shifts')
          .select('id, name, ref_code, entry_time, exit_time')
          .eq('ref_code', code)
          .eq('company', company)
          .maybeSingle();
        cache.set(key, (data as UserShift | null) ?? null);
        if (!cancelled) setShift((data as UserShift | null) ?? null);
      } catch (err) {
        console.error('Error fetching user shift:', err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [key, code, company]);

  /** Referência para `calculateDailyTimesAndGaps`: o turno carregado ou o código do perfil. */
  return shift || code || null;
};
