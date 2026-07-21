import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient';

export type StoreProvider = 'shopify' | 'woocommerce' | 'custom_rest';

export interface StoreConnection {
  id: string;
  provider: StoreProvider;
  store_url: string;
  status: 'disconnected' | 'connected' | 'error';
  last_synced_at: string | null;
}

export function useStoreConnections(workspaceId: string | null) {
  const [connections, setConnections] = useState<StoreConnection[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!workspaceId) {
      setConnections([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const { data, error } = await supabase
      .from('store_connections')
      .select('id, provider, store_url, status, last_synced_at')
      .eq('workspace_id', workspaceId)
      .order('created_at', { ascending: false });

    if (error) {
      setError(error.message);
    } else {
      setConnections(data ?? []);
    }
    setLoading(false);
  }, [workspaceId]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  async function addConnection(input: {
    provider: StoreProvider;
    storeUrl: string;
    accessToken: string;
    apiKey?: string;
  }) {
    if (!workspaceId) return { error: 'No active workspace' };

    const { data, error } = await supabase
      .from('store_connections')
      .insert({ workspace_id: workspaceId, provider: input.provider, store_url: input.storeUrl })
      .select('id, provider, store_url, status, last_synced_at')
      .single();

    if (error) return { error: error.message };

    const { error: credsError } = await supabase.functions.invoke('save-store-credentials', {
      body: { connectionId: data.id, accessToken: input.accessToken, apiKey: input.apiKey },
    });

    if (credsError) {
      await supabase.from('store_connections').delete().eq('id', data.id);
      return { error: credsError.message };
    }

    setConnections((prev) => [data, ...prev]);
    return { error: null };
  }

  async function syncConnection(connectionId: string) {
    const { data, error } = await supabase.functions.invoke('sync-catalog', {
      body: { connectionId },
    });
    await refresh();
    if (error) return { error: error.message };
    return { error: null, synced: data?.synced as number | undefined };
  }

  return { connections, loading, error, addConnection, syncConnection, refresh };
}
