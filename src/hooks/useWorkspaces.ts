import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient';

export interface Workspace {
  id: string;
  name: string;
  meta_ad_account_id: string | null;
  meta_page_id: string | null;
}

const ACTIVE_WORKSPACE_KEY = 'adpilot.activeWorkspaceId';

export function useWorkspaces(userId: string | undefined) {
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!userId) {
      setWorkspaces([]);
      setActiveWorkspaceId(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    const { data, error } = await supabase
      .from('workspaces')
      .select('id, name, meta_ad_account_id, meta_page_id')
      .order('created_at', { ascending: true });

    if (error) {
      setError(error.message);
      setLoading(false);
      return;
    }

    setWorkspaces(data ?? []);
    setActiveWorkspaceId((current) => {
      if (current && data?.some((w) => w.id === current)) return current;
      const stored = localStorage.getItem(ACTIVE_WORKSPACE_KEY);
      if (stored && data?.some((w) => w.id === stored)) return stored;
      return data?.[0]?.id ?? null;
    });
    setLoading(false);
  }, [userId]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    if (activeWorkspaceId) {
      localStorage.setItem(ACTIVE_WORKSPACE_KEY, activeWorkspaceId);
    }
  }, [activeWorkspaceId]);

  async function createWorkspace(name: string) {
    if (!userId) return { error: 'Not authenticated' };

    const { data, error } = await supabase
      .from('workspaces')
      .insert({ name, created_by: userId })
      .select('id, name, meta_ad_account_id, meta_page_id')
      .single();

    if (error) return { error: error.message };

    setWorkspaces((prev) => [...prev, data]);
    setActiveWorkspaceId(data.id);
    return { error: null };
  }

  return {
    workspaces,
    activeWorkspaceId,
    setActiveWorkspaceId,
    activeWorkspace: workspaces.find((w) => w.id === activeWorkspaceId) ?? null,
    loading,
    error,
    createWorkspace,
    refresh,
  };
}
