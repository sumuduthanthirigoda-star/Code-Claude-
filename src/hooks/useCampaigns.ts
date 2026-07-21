import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient';

export type Platform = 'facebook' | 'instagram';
export type PublishStatus = 'not_published' | 'publishing' | 'published' | 'error';

export interface Campaign {
  id: string;
  name: string;
  platforms: Platform[];
  status: 'draft' | 'active' | 'paused' | 'completed';
  daily_budget: number | null;
  meta_campaign_id: string | null;
  publish_status: PublishStatus;
}

const SELECT_FIELDS =
  'id, name, platforms, status, daily_budget, meta_campaign_id, publish_status';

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
      .select(SELECT_FIELDS)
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
      .select(SELECT_FIELDS)
      .single();

    if (error) return { error: error.message };

    setCampaigns((prev) => [data, ...prev]);
    return { error: null };
  }

  async function publishCampaign(campaignId: string) {
    setCampaigns((prev) =>
      prev.map((c) => (c.id === campaignId ? { ...c, publish_status: 'publishing' } : c)),
    );

    const { data, error } = await supabase.functions.invoke('publish-campaign', {
      body: { campaignId },
    });

    await refresh();

    if (error) return { error: error.message };
    return { error: null, metaCampaignId: data?.metaCampaignId as string | undefined };
  }

  return { campaigns, loading, error, createCampaign, publishCampaign, refresh };
}
