// Public endpoint (verify_jwt = false) that records one block's forced
// Most/Least choice for a candidate. Enforces the forced-choice
// constraint server-side (never trust the client to have disabled the
// right radio buttons), and once every block in the template has an
// answer, computes final trait scores via the shared ipsative scoring
// algorithm and marks the invitation completed.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders, handleOptions } from '../_shared/cors.ts';
import { computeTraitScores, type BlockResponse, type StatementMeta } from '../_shared/scoring.ts';

interface RequestBody {
  token: string;
  blockId: string;
  mostStatementId: string;
  leastStatementId: string;
}

Deno.serve(async (req) => {
  const preflight = handleOptions(req);
  if (preflight) return preflight;

  try {
    const { token, blockId, mostStatementId, leastStatementId }: RequestBody = await req.json();
    if (!token || !blockId || !mostStatementId || !leastStatementId) {
      throw new Error('token, blockId, mostStatementId and leastStatementId are required');
    }
    if (mostStatementId === leastStatementId) {
      throw new Error("'most' and 'least' must be different statements");
    }

    const serviceClient = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    const { data: invitation, error: invitationError } = await serviceClient
      .from('assessment_invitations')
      .select('id, template_id, status, expires_at')
      .eq('token', token)
      .single();
    if (invitationError || !invitation) throw new Error('This assessment link is invalid');
    if (invitation.status === 'completed') throw new Error('This assessment has already been submitted');
    if (new Date(invitation.expires_at) < new Date()) throw new Error('This assessment link has expired');

    // Validate blockId belongs to this invitation's template, and that both
    // chosen statement ids actually belong to that block — closes off
    // cross-template/cross-block statement id injection from the client.
    const { data: block, error: blockError } = await serviceClient
      .from('assessment_blocks')
      .select('id, template_id, assessment_statements(id)')
      .eq('id', blockId)
      .single();
    if (blockError || !block || block.template_id !== invitation.template_id) {
      throw new Error('Question not found for this assessment');
    }
    const statementIds = new Set((block.assessment_statements ?? []).map((s) => s.id));
    if (!statementIds.has(mostStatementId) || !statementIds.has(leastStatementId)) {
      throw new Error('Selected statements do not belong to this question');
    }

    const { error: upsertError } = await serviceClient
      .from('assessment_responses')
      .upsert(
        {
          invitation_id: invitation.id,
          block_id: blockId,
          most_statement_id: mostStatementId,
          least_statement_id: leastStatementId,
          answered_at: new Date().toISOString(),
        },
        { onConflict: 'invitation_id,block_id' },
      );
    if (upsertError) throw new Error(upsertError.message);

    if (invitation.status === 'sent') {
      await serviceClient
        .from('assessment_invitations')
        .update({ status: 'in_progress', started_at: new Date().toISOString() })
        .eq('id', invitation.id);
    }

    const completed = await maybeCompleteAssessment(serviceClient, invitation.id, invitation.template_id);

    return new Response(JSON.stringify({ saved: true, completed }), {
      headers: { ...corsHeaders, 'content-type': 'application/json' },
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: (error as Error).message }), {
      status: 400,
      headers: { ...corsHeaders, 'content-type': 'application/json' },
    });
  }
});

// deno-lint-ignore no-explicit-any
async function maybeCompleteAssessment(serviceClient: any, invitationId: string, templateId: string) {
  const { count: totalBlocks } = await serviceClient
    .from('assessment_blocks')
    .select('id', { count: 'exact', head: true })
    .eq('template_id', templateId);

  const { count: answeredBlocks } = await serviceClient
    .from('assessment_responses')
    .select('id', { count: 'exact', head: true })
    .eq('invitation_id', invitationId);

  if (!totalBlocks || (answeredBlocks ?? 0) < totalBlocks) {
    return false;
  }

  const { data: blocks, error: blocksError } = await serviceClient
    .from('assessment_blocks')
    .select('id, assessment_statements(id, trait_id, direction)')
    .eq('template_id', templateId);
  if (blocksError) throw new Error(blocksError.message);

  const statements: StatementMeta[] = (blocks ?? []).flatMap((block: { id: string; assessment_statements: { id: string; trait_id: string; direction: 1 | -1 }[] }) =>
    (block.assessment_statements ?? []).map((s) => ({
      id: s.id,
      blockId: block.id,
      traitId: s.trait_id,
      direction: s.direction,
    })),
  );

  const { data: responses, error: responsesError } = await serviceClient
    .from('assessment_responses')
    .select('block_id, most_statement_id, least_statement_id')
    .eq('invitation_id', invitationId);
  if (responsesError) throw new Error(responsesError.message);

  const blockResponses: BlockResponse[] = (responses ?? []).map((r: { block_id: string; most_statement_id: string; least_statement_id: string }) => ({
    blockId: r.block_id,
    mostStatementId: r.most_statement_id,
    leastStatementId: r.least_statement_id,
  }));

  const scores = computeTraitScores(statements, blockResponses);

  if (scores.length > 0) {
    const { error: scoresError } = await serviceClient
      .from('assessment_trait_scores')
      .upsert(
        scores.map((s) => ({
          invitation_id: invitationId,
          trait_id: s.traitId,
          raw_score: s.rawScore,
          appearances: s.appearances,
          computed_at: new Date().toISOString(),
        })),
        { onConflict: 'invitation_id,trait_id' },
      );
    if (scoresError) throw new Error(scoresError.message);
  }

  await serviceClient
    .from('assessment_invitations')
    .update({ status: 'completed', completed_at: new Date().toISOString() })
    .eq('id', invitationId);

  return true;
}
