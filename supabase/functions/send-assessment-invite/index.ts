// Generates a candidate invitation for a talent assessment template and
// emails them a tokenized, no-login link to take it. Requires:
//   supabase secrets set RESEND_API_KEY=re_...
//   supabase secrets set APP_URL=https://your-app.example.com   (optional, defaults below)
import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders, handleOptions } from '../_shared/cors.ts';

const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY');
const APP_URL = Deno.env.get('APP_URL') ?? 'http://localhost:5173';
const EMAIL_FROM = Deno.env.get('ASSESSMENT_EMAIL_FROM') ?? 'AdPilot Assessments <onboarding@resend.dev>';

interface RequestBody {
  templateId: string;
  candidateEmail: string;
  candidateName?: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

Deno.serve(async (req) => {
  const preflight = handleOptions(req);
  if (preflight) return preflight;

  try {
    if (!RESEND_API_KEY) {
      throw new Error('RESEND_API_KEY secret is not configured');
    }

    const { templateId, candidateEmail, candidateName }: RequestBody = await req.json();
    if (!templateId || !candidateEmail) {
      throw new Error('templateId and candidateEmail are required');
    }
    if (!EMAIL_RE.test(candidateEmail)) {
      throw new Error('candidateEmail is not a valid email address');
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    // Scoped to the caller's JWT so RLS enforces workspace membership.
    const userClient = createClient(supabaseUrl, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization')! } },
    });

    const { data: { user } } = await userClient.auth.getUser();
    if (!user) throw new Error('Not authenticated');

    const { data: template, error: templateError } = await userClient
      .from('assessment_templates')
      .select('id, title')
      .eq('id', templateId)
      .single();
    if (templateError || !template) {
      throw new Error(templateError?.message ?? 'Template not found or not accessible');
    }

    const { data: blocks, error: blocksError } = await userClient
      .from('assessment_blocks')
      .select('id, assessment_statements(id)')
      .eq('template_id', templateId);
    if (blocksError) throw new Error(blocksError.message);
    if (!blocks || blocks.length === 0) {
      throw new Error('Template has no questions yet — add at least one block of 4 statements');
    }
    const incompleteBlock = blocks.find((b) => (b.assessment_statements?.length ?? 0) !== 4);
    if (incompleteBlock) {
      throw new Error('Every question block must have exactly 4 statements before inviting candidates');
    }

    const token = generateToken();

    // Insert via the user-scoped client so RLS enforces owner/admin role
    // and self-attribution (invited_by = auth.uid()) at the database level.
    const { data: invitation, error: insertError } = await userClient
      .from('assessment_invitations')
      .insert({
        template_id: templateId,
        candidate_email: candidateEmail,
        candidate_name: candidateName ?? null,
        token,
        invited_by: user.id,
        status: 'sent',
        sent_at: new Date().toISOString(),
      })
      .select('id')
      .single();
    if (insertError || !invitation) {
      throw new Error(insertError?.message ?? 'Failed to create invitation');
    }

    const testUrl = `${APP_URL}/assessment/${token}`;
    await sendInviteEmail(candidateEmail, candidateName, template.title, testUrl);

    return new Response(JSON.stringify({ invitationId: invitation.id, emailSent: true }), {
      headers: { ...corsHeaders, 'content-type': 'application/json' },
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: (error as Error).message }), {
      status: 400,
      headers: { ...corsHeaders, 'content-type': 'application/json' },
    });
  }
});

function generateToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function sendInviteEmail(
  to: string,
  candidateName: string | undefined,
  templateTitle: string,
  testUrl: string,
) {
  const greeting = candidateName ? `Hi ${candidateName},` : 'Hi,';
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${RESEND_API_KEY}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      from: EMAIL_FROM,
      to: [to],
      subject: `You've been invited to complete: ${templateTitle}`,
      html: `<p>${greeting}</p>
<p>You've been invited to complete the <strong>${templateTitle}</strong> assessment.</p>
<p><a href="${testUrl}">Start the assessment</a></p>
<p>This link is unique to you — please don't share it. It expires in 14 days.</p>`,
    }),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Failed to send invite email: ${response.status} ${text}`);
  }
}
