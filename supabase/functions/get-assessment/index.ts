// Public endpoint (verify_jwt = false) for a candidate to load their
// assessment by the tokenized link from their invite email. No Supabase
// session exists for candidates, so this always uses the service_role key
// and never returns each statement's trait/direction — that scoring key
// must stay server-side or the forced-choice format could be gamed.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders, handleOptions } from '../_shared/cors.ts';

interface RequestBody {
  token: string;
}

Deno.serve(async (req) => {
  const preflight = handleOptions(req);
  if (preflight) return preflight;

  try {
    const { token }: RequestBody = await req.json();
    if (!token) throw new Error('token is required');

    const serviceClient = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    const { data: invitation, error: invitationError } = await serviceClient
      .from('assessment_invitations')
      .select('id, template_id, candidate_name, status, expires_at')
      .eq('token', token)
      .single();
    if (invitationError || !invitation) {
      throw new Error('This assessment link is invalid');
    }

    if (invitation.status === 'completed') {
      return json({ status: 'completed' });
    }

    if (new Date(invitation.expires_at) < new Date()) {
      if (invitation.status !== 'expired') {
        await serviceClient
          .from('assessment_invitations')
          .update({ status: 'expired' })
          .eq('id', invitation.id);
      }
      return json({ status: 'expired' });
    }

    if (invitation.status === 'sent') {
      await serviceClient
        .from('assessment_invitations')
        .update({ status: 'in_progress', started_at: new Date().toISOString() })
        .eq('id', invitation.id);
    }

    const { data: template, error: templateError } = await serviceClient
      .from('assessment_templates')
      .select('title, role_title, time_limit_minutes')
      .eq('id', invitation.template_id)
      .single();
    if (templateError || !template) throw new Error('Template not found');

    const { data: blocks, error: blocksError } = await serviceClient
      .from('assessment_blocks')
      .select('id, position, assessment_statements(id, text, position)')
      .eq('template_id', invitation.template_id)
      .order('position', { ascending: true });
    if (blocksError) throw new Error(blocksError.message);

    const orderedBlocks = (blocks ?? []).map((block) => ({
      id: block.id,
      position: block.position,
      statements: [...(block.assessment_statements ?? [])].sort((a, b) => a.position - b.position),
    }));

    const { data: responses, error: responsesError } = await serviceClient
      .from('assessment_responses')
      .select('block_id, most_statement_id, least_statement_id')
      .eq('invitation_id', invitation.id);
    if (responsesError) throw new Error(responsesError.message);

    return json({
      status: 'in_progress',
      candidateName: invitation.candidate_name,
      template: {
        title: template.title,
        roleTitle: template.role_title,
        timeLimitMinutes: template.time_limit_minutes,
      },
      blocks: orderedBlocks,
      responses: responses ?? [],
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: (error as Error).message }), {
      status: 400,
      headers: { ...corsHeaders, 'content-type': 'application/json' },
    });
  }
});

function json(body: unknown) {
  return new Response(JSON.stringify(body), {
    headers: { ...corsHeaders, 'content-type': 'application/json' },
  });
}
