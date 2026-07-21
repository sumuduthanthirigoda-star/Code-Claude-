import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient';

interface UserProfile {
  id: string;
  full_name: string | null;
  business_name: string | null;
  meta_ad_account_id: string | null;
}

export function useUserProfile() {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchProfile() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        setLoading(false);
        return;
      }

      const { data, error } = await supabase
        .from('users_profile')
        .select('id, full_name, business_name, meta_ad_account_id')
        .eq('id', user.id)
        .single();

      if (error) console.error('Error fetching profile:', error.message);
      setProfile(data);
      setLoading(false);
    }

    fetchProfile();
  }, []);

  return { profile, loading };
}
