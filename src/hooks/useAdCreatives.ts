import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient';

export interface AdCreative {
  id: string;
  headline: string;
  primary_text: string;
  description: string | null;
  model: string;
  created_at: string;
}

export function useAdCreatives(campaignId: string) {
  const [creatives, setCreatives] = useState<AdCreative[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('ad_creatives')
      .select('id, headline, primary_text, description, model, created_at')
      .eq('campaign_id', campaignId)
      .order('created_at', { ascending: false });

    if (error) setError(error.message);
    else setCreatives(data ?? []);
    setLoading(false);
  }, [campaignId]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  async function generate(productId?: string) {
    setGenerating(true);
    setError(null);

    const { data, error } = await supabase.functions.invoke('generate-ad-copy', {
      body: { campaignId, productId },
    });

    if (error) {
      setError(error.message);
      setGenerating(false);
      return { error: error.message };
    }

    const { error: insertError } = await supabase.from('ad_creatives').insert({
      campaign_id: campaignId,
      headline: data.headline,
      primary_text: data.primaryText,
      description: data.description || null,
      model: data.model,
    });

    setGenerating(false);

    if (insertError) {
      setError(insertError.message);
      return { error: insertError.message };
    }

    await refresh();
    return { error: null };
  }

  return { creatives, loading, generating, error, generate, refresh };
}
