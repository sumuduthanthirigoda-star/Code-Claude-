import { useState, type FormEvent } from 'react';
import type { Campaign, Platform } from '../hooks/useCampaigns';
import type { Product } from '../hooks/useProducts';
import { CampaignDetail } from './CampaignDetail';

interface CampaignsPanelProps {
  campaigns: Campaign[];
  loading: boolean;
  products: Product[];
  metaConnected: boolean;
  onCreate: (input: {
    name: string;
    platforms: Platform[];
    dailyBudget: number | null;
  }) => Promise<{ error: string | null }>;
  onPublish: (campaignId: string) => Promise<{ error: string | null; metaCampaignId?: string }>;
}

export function CampaignsPanel({
  campaigns,
  loading,
  products,
  metaConnected,
  onCreate,
  onPublish,
}: CampaignsPanelProps) {
  const [name, setName] = useState('');
  const [platforms, setPlatforms] = useState<Platform[]>(['facebook', 'instagram']);
  const [dailyBudget, setDailyBudget] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  function togglePlatform(platform: Platform) {
    setPlatforms((prev) =>
      prev.includes(platform) ? prev.filter((p) => p !== platform) : [...prev, platform],
    );
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (platforms.length === 0) {
      setError('Select at least one placement.');
      return;
    }

    setSubmitting(true);
    const { error } = await onCreate({
      name,
      platforms,
      dailyBudget: dailyBudget ? Number(dailyBudget) : null,
    });
    setSubmitting(false);

    if (error) {
      setError(error);
      return;
    }

    setName('');
    setDailyBudget('');
    setPlatforms(['facebook', 'instagram']);
    setError(null);
  }

  return (
    <section className="card">
      <h2>Campaigns</h2>

      <form onSubmit={handleSubmit} className="campaign-form">
        <input
          type="text"
          placeholder="Campaign name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />

        <div className="platform-toggle">
          <button
            type="button"
            className={platforms.includes('facebook') ? 'platform-chip active' : 'platform-chip'}
            onClick={() => togglePlatform('facebook')}
          >
            Facebook
          </button>
          <button
            type="button"
            className={platforms.includes('instagram') ? 'platform-chip active' : 'platform-chip'}
            onClick={() => togglePlatform('instagram')}
          >
            Instagram
          </button>
        </div>

        <input
          type="number"
          placeholder="Daily budget (USD)"
          value={dailyBudget}
          onChange={(e) => setDailyBudget(e.target.value)}
          min="1"
          step="0.01"
        />

        {error && <p className="auth-error">{error}</p>}

        <button type="submit" disabled={submitting}>
          {submitting ? 'Creating...' : 'Create campaign'}
        </button>
      </form>

      {loading ? (
        <p className="muted">Loading campaigns...</p>
      ) : campaigns.length === 0 ? (
        <p className="muted">No campaigns yet.</p>
      ) : (
        <ul className="campaign-list">
          {campaigns.map((c) => (
            <li key={c.id} className="campaign-item">
              <button
                type="button"
                className="campaign-row"
                onClick={() => setExpandedId(expandedId === c.id ? null : c.id)}
              >
                <span className="campaign-name">{c.name}</span>
                <span className="campaign-platforms">{c.platforms.join(' + ')}</span>
                <span className="campaign-status">{c.status}</span>
                {c.daily_budget != null && (
                  <span className="campaign-budget">${c.daily_budget}/day</span>
                )}
                <span className="muted">{c.publish_status.replace('_', ' ')}</span>
              </button>

              {expandedId === c.id && (
                <CampaignDetail
                  campaign={c}
                  products={products}
                  metaConnected={metaConnected}
                  onPublish={onPublish}
                />
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
