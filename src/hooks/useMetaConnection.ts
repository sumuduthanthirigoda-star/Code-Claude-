import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient';

export interface MetaConnection {
  ad_account_id: string | null;
  page_id: string | null;
  status: 'disconnected' | 'connected' | 'error';
}

export function useMetaConnection(workspaceId: string | null) {
  const [connection, setConnection] = useState<MetaConnection | null>(null);
  const [loading, setLoading] = useState(true);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!workspaceId) {
      setConnection(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    const { data } = await supabase
      .from('meta_connections')
      .select('ad_account_id, page_id, status')
      .eq('workspace_id', workspaceId)
      .maybeSingle();

    setConnection(data ?? { ad_account_id: null, page_id: null, status: 'disconnected' });
    setLoading(false);
  }, [workspaceId]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  async function connect() {
    if (!workspaceId) return;

    setConnecting(true);
    setError(null);

    const { data, error } = await supabase.functions.invoke('meta-oauth-start', {
      body: { workspaceId },
    });

    if (error) {
      setError(error.message);
      setConnecting(false);
      return;
    }

    window.location.href = data.url;
  }

  return { connection, loading, connecting, error, connect, refresh };
}
