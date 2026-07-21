import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient';

export type Platform = 'facebook' | 'instagram';

export interface Campaign {
  id: string;
  name: string;
  platforms: Platform[];
  status: 'draft' | 'active' | 'paused' | 'completed';
  daily_budget: number | null;
}

export function useCampaigns(workspaceId: string | null) {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!workspaceId) {
      setCampaigns([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const { data, error } = await supabase
      .from('campaigns')
      .select('id, name, platforms, status, daily_budget')
      .eq('workspace_id', workspaceId)
      .order('created_at', { ascending: false });

    if (error) {
      setError(error.message);
    } else {
      setCampaigns(data ?? []);
    }
    setLoading(false);
  }, [workspaceId]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  async function createCampaign(input: {
    name: string;
    platforms: Platform[];
    dailyBudget: number | null;
  }) {
    if (!workspaceId) return { error: 'No active workspace' };

    const { data, error } = await supabase
      .from('campaigns')
      .insert({
        workspace_id: workspaceId,
        name: input.name,
        platforms: input.platforms,
        daily_budget: input.dailyBudget,
      })
      .select('id, name, platforms, status, daily_budget')
      .single();

    if (error) return { error: error.message };

    setCampaigns((prev) => [data, ...prev]);
    return { error: null };
  }

  return { campaigns, loading, error, createCampaign, refresh };
}
