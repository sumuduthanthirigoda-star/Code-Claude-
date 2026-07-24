import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient';

export interface AssessmentTrait {
  id: string;
  name: string;
  description: string | null;
}

export interface AssessmentTemplate {
  id: string;
  title: string;
  role_title: string | null;
  time_limit_minutes: number;
  status: 'draft' | 'active' | 'archived';
}

export function useAssessments(workspaceId: string | null) {
  const [traits, setTraits] = useState<AssessmentTrait[]>([]);
  const [templates, setTemplates] = useState<AssessmentTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!workspaceId) {
      setTraits([]);
      setTemplates([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const [traitsResult, templatesResult] = await Promise.all([
      supabase
        .from('assessment_traits')
        .select('id, name, description')
        .eq('workspace_id', workspaceId)
        .order('name', { ascending: true }),
      supabase
        .from('assessment_templates')
        .select('id, title, role_title, time_limit_minutes, status')
        .eq('workspace_id', workspaceId)
        .order('created_at', { ascending: false }),
    ]);

    if (traitsResult.error) setError(traitsResult.error.message);
    else setTraits(traitsResult.data ?? []);

    if (templatesResult.error) setError(templatesResult.error.message);
    else setTemplates(templatesResult.data ?? []);

    setLoading(false);
  }, [workspaceId]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  async function createTrait(name: string, description: string) {
    if (!workspaceId) return { error: 'No active workspace' };
    const { data, error } = await supabase
      .from('assessment_traits')
      .insert({ workspace_id: workspaceId, name, description: description || null })
      .select('id, name, description')
      .single();
    if (error) return { error: error.message };
    setTraits((prev) => [...prev, data].sort((a, b) => a.name.localeCompare(b.name)));
    return { error: null };
  }

  async function createTemplate(input: {
    title: string;
    roleTitle: string;
    timeLimitMinutes: number;
  }) {
    if (!workspaceId) return { error: 'No active workspace' };
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { error: 'Not authenticated' };

    const { data, error } = await supabase
      .from('assessment_templates')
      .insert({
        workspace_id: workspaceId,
        title: input.title,
        role_title: input.roleTitle || null,
        time_limit_minutes: input.timeLimitMinutes,
        created_by: user.id,
      })
      .select('id, title, role_title, time_limit_minutes, status')
      .single();
    if (error) return { error: error.message };
    setTemplates((prev) => [data, ...prev]);
    return { error: null };
  }

  return { traits, templates, loading, error, createTrait, createTemplate, refresh };
}
