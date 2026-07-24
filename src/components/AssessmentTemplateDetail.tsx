import { useState, type FormEvent } from 'react';
import { useAssessmentTemplate } from '../hooks/useAssessmentTemplate';
import type { AssessmentTrait } from '../hooks/useAssessments';
import type { AssessmentTemplate } from '../hooks/useAssessments';

interface AssessmentTemplateDetailProps {
  template: AssessmentTemplate;
  traits: AssessmentTrait[];
}

function StatementForm({
  onAdd,
  traits,
}: {
  onAdd: (input: { text: string; traitId: string; direction: 1 | -1 }) => Promise<{ error: string | null }>;
  traits: AssessmentTrait[];
}) {
  const [text, setText] = useState('');
  const [traitId, setTraitId] = useState(traits[0]?.id ?? '');
  const [direction, setDirection] = useState<'1' | '-1'>('1');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!traitId) {
      setError('Create a trait first.');
      return;
    }
    setSubmitting(true);
    const { error } = await onAdd({ text, traitId, direction: direction === '1' ? 1 : -1 });
    setSubmitting(false);
    if (error) {
      setError(error);
      return;
    }
    setText('');
    setError(null);
  }

  return (
    <form onSubmit={handleSubmit} className="statement-form">
      <input
        type="text"
        placeholder="Statement text"
        value={text}
        onChange={(e) => setText(e.target.value)}
        required
      />
      <select value={traitId} onChange={(e) => setTraitId(e.target.value)}>
        {traits.map((t) => (
          <option key={t.id} value={t.id}>
            {t.name}
          </option>
        ))}
      </select>
      <select value={direction} onChange={(e) => setDirection(e.target.value as '1' | '-1')}>
        <option value="1">Endorsing = high trait</option>
        <option value="-1">Endorsing = low trait</option>
      </select>
      <button type="submit" className="btn btn-small" disabled={submitting}>
        {submitting ? 'Adding...' : 'Add statement'}
      </button>
      {error && <p className="auth-error">{error}</p>}
    </form>
  );
}

export function AssessmentTemplateDetail({ template, traits }: AssessmentTemplateDetailProps) {
  const { blocks, invitations, loading, error, addBlock, addStatement, sendInvite } =
    useAssessmentTemplate(template.id);
  const [candidateEmail, setCandidateEmail] = useState('');
  const [candidateName, setCandidateName] = useState('');
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [inviting, setInviting] = useState(false);

  async function handleInvite(event: FormEvent) {
    event.preventDefault();
    setInviting(true);
    const { error } = await sendInvite(candidateEmail, candidateName);
    setInviting(false);
    if (error) {
      setInviteError(error);
      return;
    }
    setCandidateEmail('');
    setCandidateName('');
    setInviteError(null);
  }

  if (loading) return <p className="muted">Loading template...</p>;

  return (
    <div className="campaign-detail">
      {error && <p className="auth-error">{error}</p>}

      <h3>Questions</h3>
      {blocks.length === 0 && <p className="muted">No question blocks yet.</p>}
      {blocks.map((block, index) => (
        <div key={block.id} className="assessment-block-editor">
          <p className="muted">Question {index + 1} — {block.statements.length}/4 statements</p>
          <ul className="statement-list">
            {block.statements.map((statement) => {
              const trait = traits.find((t) => t.id === statement.trait_id);
              return (
                <li key={statement.id}>
                  {statement.text}{' '}
                  <span className="muted">
                    ({trait?.name ?? 'unknown trait'}, {statement.direction === 1 ? '+' : '-'})
                  </span>
                </li>
              );
            })}
          </ul>
          {block.statements.length < 4 && traits.length > 0 && (
            <StatementForm onAdd={(input) => addStatement(block.id, input)} traits={traits} />
          )}
        </div>
      ))}

      {traits.length === 0 ? (
        <p className="muted">Add at least one trait above before building questions.</p>
      ) : (
        <button type="button" className="btn btn-small" onClick={addBlock}>
          Add question block
        </button>
      )}

      <h3>Invite a candidate</h3>
      <form onSubmit={handleInvite} className="campaign-form">
        <input
          type="email"
          placeholder="candidate@email.com"
          value={candidateEmail}
          onChange={(e) => setCandidateEmail(e.target.value)}
          required
        />
        <input
          type="text"
          placeholder="Candidate name (optional)"
          value={candidateName}
          onChange={(e) => setCandidateName(e.target.value)}
        />
        <button type="submit" disabled={inviting}>
          {inviting ? 'Sending...' : 'Send invite'}
        </button>
        {inviteError && <p className="auth-error">{inviteError}</p>}
      </form>

      <h3>Invitations</h3>
      {invitations.length === 0 ? (
        <p className="muted">No invitations sent yet.</p>
      ) : (
        <ul className="creative-list">
          {invitations.map((invitation) => (
            <li key={invitation.id} className="creative-card">
              <strong>{invitation.candidate_name ?? invitation.candidate_email}</strong>{' '}
              <span className="muted">({invitation.candidate_email})</span>
              <p className="muted">Status: {invitation.status}</p>
              {invitation.scores.length > 0 && (
                <p>
                  {invitation.scores
                    .map((s) => `${s.trait_name}: ${s.raw_score}/${s.appearances}`)
                    .join(' · ')}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
