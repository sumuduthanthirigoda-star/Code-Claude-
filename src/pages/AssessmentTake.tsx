import { useEffect, useState } from 'react';
import { useAssessmentTake } from '../hooks/useAssessmentTake';
import '../App.css';
import './AssessmentTake.css';

interface Selection {
  most: string | null;
  least: string | null;
}

function formatTime(totalSeconds: number) {
  const clamped = Math.max(0, totalSeconds);
  const minutes = Math.floor(clamped / 60);
  const seconds = clamped % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function AssessmentTake({ token }: { token: string }) {
  const { status, data, error, submitBlock } = useAssessmentTake(token);
  const [blockIndex, setBlockIndex] = useState(0);
  const [selections, setSelections] = useState<Record<string, Selection>>({});
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    if (!data) return;
    const initial: Record<string, Selection> = {};
    for (const response of data.responses) {
      initial[response.block_id] = {
        most: response.most_statement_id,
        least: response.least_statement_id,
      };
    }
    setSelections(initial);
    setSecondsLeft(data.template.timeLimitMinutes * 60);
  }, [data]);

  useEffect(() => {
    if (secondsLeft === null || secondsLeft <= 0 || finished) return;
    const timer = setInterval(() => setSecondsLeft((s) => (s !== null ? s - 1 : s)), 1000);
    return () => clearInterval(timer);
  }, [secondsLeft, finished]);

  const currentBlock = data?.blocks[blockIndex] ?? null;
  const currentSelection = currentBlock ? selections[currentBlock.id] ?? { most: null, least: null } : null;
  const timeUp = secondsLeft !== null && secondsLeft <= 0;

  const canAdvance = Boolean(
    currentSelection?.most && currentSelection?.least && currentSelection.most !== currentSelection.least,
  );

  if (status === 'loading') {
    return (
      <div className="app-shell centered">
        <p className="muted">Loading assessment...</p>
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div className="app-shell centered">
        <p className="auth-error">{error ?? 'This assessment link is invalid.'}</p>
      </div>
    );
  }

  if (status === 'expired') {
    return (
      <div className="app-shell centered">
        <p className="muted">This assessment link has expired. Please contact the sender for a new invite.</p>
      </div>
    );
  }

  if (status === 'completed' || finished) {
    return (
      <div className="app-shell centered">
        <div className="card assessment-done">
          <h1>Thank you</h1>
          <p className="muted">Your responses have been recorded. You may now close this window.</p>
        </div>
      </div>
    );
  }

  if (!data || !currentBlock || !currentSelection) return null;

  function selectMost(statementId: string) {
    if (!currentBlock) return;
    setSelections((prev) => {
      const existing = prev[currentBlock.id] ?? { most: null, least: null };
      return {
        ...prev,
        [currentBlock.id]: {
          most: statementId,
          least: existing.least === statementId ? null : existing.least,
        },
      };
    });
  }

  function selectLeast(statementId: string) {
    if (!currentBlock) return;
    setSelections((prev) => {
      const existing = prev[currentBlock.id] ?? { most: null, least: null };
      return {
        ...prev,
        [currentBlock.id]: {
          least: statementId,
          most: existing.most === statementId ? null : existing.most,
        },
      };
    });
  }

  async function goNext() {
    if (!data || !currentBlock || !currentSelection || !currentSelection.most || !currentSelection.least) return;
    setSubmitting(true);
    setSubmitError(null);
    const { error, completed } = await submitBlock(
      currentBlock.id,
      currentSelection.most,
      currentSelection.least,
    );
    setSubmitting(false);

    if (error) {
      setSubmitError(error);
      return;
    }
    if (completed || blockIndex === data.blocks.length - 1) {
      setFinished(true);
      return;
    }
    setBlockIndex((i) => i + 1);
  }

  function goBack() {
    setBlockIndex((i) => Math.max(0, i - 1));
  }

  function skip() {
    if (!data) return;
    if (blockIndex === data.blocks.length - 1) {
      setFinished(true);
      return;
    }
    setBlockIndex((i) => i + 1);
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <span className="brand">AdPilot Assessments</span>
      </header>

      <main className="dashboard assessment-dashboard">
        <div className="card assessment-card">
          <div className="assessment-meta-bar">
            <span className="muted">
              Test for {data.template.roleTitle ?? data.template.title}
            </span>
            <span className="muted">
              Progress: {blockIndex + 1}/{data.blocks.length}
              {'  '}Time: {secondsLeft !== null ? formatTime(secondsLeft) : '--:--'}
            </span>
          </div>

          <h2>Question {blockIndex + 1}</h2>
          <p className="muted assessment-instructions">
            Each group below contains four statements expressing personal viewpoints. Select the
            one statement that reflects the viewpoint most like yours in this group, and click the
            &lsquo;most&rsquo; circle. Then, from the remaining choices, select the one statement
            that least reflects your viewpoint, and click the &lsquo;least&rsquo; circle.
          </p>

          <div className="statement-table">
            <div className="statement-header-row">
              <span />
              <span className="statement-header">Most</span>
              <span className="statement-header">Least</span>
            </div>

            {currentBlock.statements.map((statement) => (
              <div className="statement-row" key={statement.id}>
                <span className="statement-text">{statement.text}</span>
                <span className="radio-cell">
                  <input
                    type="radio"
                    name={`most-${currentBlock.id}`}
                    checked={currentSelection.most === statement.id}
                    disabled={timeUp}
                    onChange={() => selectMost(statement.id)}
                    aria-label={`Most like me: ${statement.text}`}
                  />
                </span>
                <span className="radio-cell">
                  <input
                    type="radio"
                    name={`least-${currentBlock.id}`}
                    checked={currentSelection.least === statement.id}
                    disabled={timeUp}
                    onChange={() => selectLeast(statement.id)}
                    aria-label={`Least like me: ${statement.text}`}
                  />
                </span>
              </div>
            ))}
          </div>
        </div>

        {submitError && <p className="auth-error">{submitError}</p>}
        {timeUp && <p className="auth-error">Time&apos;s up — you can no longer change your answers.</p>}

        <div className="assessment-actions">
          <button type="button" className="btn" onClick={goBack} disabled={blockIndex === 0 || submitting}>
            Back
          </button>
          <div className="assessment-actions-right">
            <button type="button" className="btn" onClick={skip} disabled={submitting || timeUp}>
              Skip
            </button>
            <button type="button" className="btn" onClick={goNext} disabled={!canAdvance || submitting || timeUp}>
              {submitting ? 'Saving...' : blockIndex === data.blocks.length - 1 ? 'Finish' : 'Next Question'}
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
