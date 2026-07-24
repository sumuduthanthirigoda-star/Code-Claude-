import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient';

export interface AssessmentStatementRow {
  id: string;
  text: string;
  trait_id: string;
  direction: 1 | -1;
  position: number;
}

export interface AssessmentBlockRow {
  id: string;
  position: number;
  statements: AssessmentStatementRow[];
}

export interface AssessmentInvitationRow {
  id: string;
  candidate_email: string;
  candidate_name: string | null;
  status: string;
  sent_at: string | null;
  completed_at: string | null;
  scores: { trait_name: string; raw_score: number; appearances: number }[];
}

const BLOCK_SELECT = 'id, position, assessment_statements(id, text, trait_id, direction, position)';
const INVITATION_SELECT =
  'id, candidate_email, candidate_name, status, sent_at, completed_at, assessment_trait_scores(raw_score, appearances, assessment_traits(name))';

export function useAssessmentTemplate(templateId: string | null) {
  const [blocks, setBlocks] = useState<AssessmentBlockRow[]>([]);
  const [invitations, setInvitations] = useState<AssessmentInvitationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!templateId) {
      setBlocks([]);
      setInvitations([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const [blocksResult, invitationsResult] = await Promise.all([
      supabase
        .from('assessment_blocks')
        .select(BLOCK_SELECT)
        .eq('template_id', templateId)
        .order('position', { ascending: true }),
      supabase
        .from('assessment_invitations')
        .select(INVITATION_SELECT)
        .eq('template_id', templateId)
        .order('created_at', { ascending: false }),
    ]);

    if (blocksResult.error) {
      setError(blocksResult.error.message);
    } else {
      setBlocks(
        (blocksResult.data ?? []).map((b) => ({
          id: b.id,
          position: b.position,
          statements: [...(b.assessment_statements ?? [])].sort((a, c) => a.position - c.position),
        })),
      );
    }

    if (invitationsResult.error) {
      setError(invitationsResult.error.message);
    } else {
      setInvitations(
        (invitationsResult.data ?? []).map((i) => ({
          id: i.id,
          candidate_email: i.candidate_email,
          candidate_name: i.candidate_name,
          status: i.status,
          sent_at: i.sent_at,
          completed_at: i.completed_at,
          scores: (i.assessment_trait_scores ?? []).map((s) => {
            const traitRow = Array.isArray(s.assessment_traits)
              ? s.assessment_traits[0]
              : s.assessment_traits;
            return {
              trait_name: traitRow?.name ?? 'Unknown',
              raw_score: s.raw_score,
              appearances: s.appearances,
            };
          }),
        })),
      );
    }

    setLoading(false);
  }, [templateId]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  async function addBlock() {
    if (!templateId) return { error: 'No template selected' };
    const { data, error } = await supabase
      .from('assessment_blocks')
      .insert({ template_id: templateId, position: blocks.length + 1 })
      .select(BLOCK_SELECT)
      .single();
    if (error) return { error: error.message };
    setBlocks((prev) => [...prev, { id: data.id, position: data.position, statements: [] }]);
    return { error: null };
  }

  async function addStatement(
    blockId: string,
    input: { text: string; traitId: string; direction: 1 | -1 },
  ) {
    const block = blocks.find((b) => b.id === blockId);
    if (!block) return { error: 'Block not found' };
    if (block.statements.length >= 4) return { error: 'Each question can only have 4 statements' };

    const { data, error } = await supabase
      .from('assessment_statements')
      .insert({
        block_id: blockId,
        trait_id: input.traitId,
        text: input.text,
        direction: input.direction,
        position: block.statements.length + 1,
      })
      .select('id, text, trait_id, direction, position')
      .single();
    if (error) return { error: error.message };

    setBlocks((prev) =>
      prev.map((b) => (b.id === blockId ? { ...b, statements: [...b.statements, data] } : b)),
    );
    return { error: null };
  }

  async function sendInvite(candidateEmail: string, candidateName: string) {
    if (!templateId) return { error: 'No template selected' };
    const { data, error } = await supabase.functions.invoke('send-assessment-invite', {
      body: { templateId, candidateEmail, candidateName: candidateName || undefined },
    });
    if (error) return { error: error.message };
    if (data?.error) return { error: data.error };
    await refresh();
    return { error: null };
  }

  return { blocks, invitations, loading, error, addBlock, addStatement, sendInvite, refresh };
}
