import { useState, type FormEvent } from 'react';
import { useAssessments } from '../hooks/useAssessments';
import { AssessmentTemplateDetail } from './AssessmentTemplateDetail';

export function AssessmentPanel({ workspaceId }: { workspaceId: string | null }) {
  const { traits, templates, loading, error, createTrait, createTemplate } =
    useAssessments(workspaceId);

  const [traitName, setTraitName] = useState('');
  const [traitDescription, setTraitDescription] = useState('');
  const [traitError, setTraitError] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [roleTitle, setRoleTitle] = useState('');
  const [timeLimitMinutes, setTimeLimitMinutes] = useState('30');
  const [templateError, setTemplateError] = useState<string | null>(null);
  const [creatingTemplate, setCreatingTemplate] = useState(false);

  const [expandedId, setExpandedId] = useState<string | null>(null);

  async function handleCreateTrait(event: FormEvent) {
    event.preventDefault();
    const { error } = await createTrait(traitName, traitDescription);
    if (error) {
      setTraitError(error);
      return;
    }
    setTraitName('');
    setTraitDescription('');
    setTraitError(null);
  }

  async function handleCreateTemplate(event: FormEvent) {
    event.preventDefault();
    setCreatingTemplate(true);
    const { error } = await createTemplate({
      title,
      roleTitle,
      timeLimitMinutes: Number(timeLimitMinutes) || 30,
    });
    setCreatingTemplate(false);
    if (error) {
      setTemplateError(error);
      return;
    }
    setTitle('');
    setRoleTitle('');
    setTemplateError(null);
  }

  if (!workspaceId) return null;

  return (
    <section className="card">
      <h2>Talent assessments</h2>
      <p className="muted">
        Build a forced-choice (Most/Least) personality test, email it to candidates via a
        one-time link, and review their trait scores once completed.
      </p>

      <h3>Traits</h3>
      <form onSubmit={handleCreateTrait} className="campaign-form">
        <input
          type="text"
          placeholder="Trait name (e.g. Decisiveness)"
          value={traitName}
          onChange={(e) => setTraitName(e.target.value)}
          required
        />
        <input
          type="text"
          placeholder="Description (optional)"
          value={traitDescription}
          onChange={(e) => setTraitDescription(e.target.value)}
        />
        <button type="submit">Add trait</button>
        {traitError && <p className="auth-error">{traitError}</p>}
      </form>
      {traits.length > 0 && (
        <div className="platform-toggle">
          {traits.map((t) => (
            <span key={t.id} className="platform-chip active">
              {t.name}
            </span>
          ))}
        </div>
      )}

      <h3>Templates</h3>
      <form onSubmit={handleCreateTemplate} className="campaign-form">
        <input
          type="text"
          placeholder="Template title (e.g. Assistant Manager Test)"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
        />
        <input
          type="text"
          placeholder="Role title (optional)"
          value={roleTitle}
          onChange={(e) => setRoleTitle(e.target.value)}
        />
        <input
          type="number"
          placeholder="Time limit (minutes)"
          value={timeLimitMinutes}
          onChange={(e) => setTimeLimitMinutes(e.target.value)}
          min="1"
        />
        <button type="submit" disabled={creatingTemplate}>
          {creatingTemplate ? 'Creating...' : 'Create template'}
        </button>
        {templateError && <p className="auth-error">{templateError}</p>}
      </form>

      {error && <p className="auth-error">{error}</p>}

      {loading ? (
        <p className="muted">Loading templates...</p>
      ) : templates.length === 0 ? (
        <p className="muted">No templates yet.</p>
      ) : (
        <ul className="campaign-list">
          {templates.map((t) => (
            <li key={t.id} className="campaign-item">
              <button
                type="button"
                className="campaign-row"
                onClick={() => setExpandedId(expandedId === t.id ? null : t.id)}
              >
                <span className="campaign-name">{t.title}</span>
                {t.role_title && <span className="campaign-platforms">{t.role_title}</span>}
                <span className="campaign-status">{t.status}</span>
                <span className="muted">{t.time_limit_minutes} min</span>
              </button>

              {expandedId === t.id && <AssessmentTemplateDetail template={t} traits={traits} />}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
