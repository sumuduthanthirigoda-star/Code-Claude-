import { useState } from 'react';
import { useAdCreatives } from '../hooks/useAdCreatives';
import type { Campaign } from '../hooks/useCampaigns';
import type { Product } from '../hooks/useProducts';

interface CampaignDetailProps {
  campaign: Campaign;
  products: Product[];
  metaConnected: boolean;
  onPublish: (campaignId: string) => Promise<{ error: string | null; metaCampaignId?: string }>;
}

export function CampaignDetail({ campaign, products, metaConnected, onPublish }: CampaignDetailProps) {
  const { creatives, loading, generating, error, generate } = useAdCreatives(campaign.id);
  const [productId, setProductId] = useState('');
  const [publishError, setPublishError] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);

  async function handlePublish() {
    setPublishing(true);
    setPublishError(null);
    const { error } = await onPublish(campaign.id);
    setPublishing(false);
    if (error) setPublishError(error);
  }

  const canPublish =
    metaConnected && creatives.length > 0 && campaign.publish_status !== 'publishing';

  return (
    <div className="campaign-detail">
      <div className="ad-copy-form">
        {products.length > 0 && (
          <select value={productId} onChange={(e) => setProductId(e.target.value)}>
            <option value="">No specific product (general copy)</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
        )}
        <button
          type="button"
          className="btn"
          onClick={() => generate(productId || undefined)}
          disabled={generating}
        >
          {generating ? 'Generating...' : 'Generate ad copy'}
        </button>
      </div>

      {error && <p className="auth-error">{error}</p>}

      {loading ? (
        <p className="muted">Loading ad copy...</p>
      ) : creatives.length === 0 ? (
        <p className="muted">No ad copy generated yet.</p>
      ) : (
        <ul className="creative-list">
          {creatives.map((c) => (
            <li key={c.id} className="creative-card">
              <strong>{c.headline}</strong>
              <p>{c.primary_text}</p>
              {c.description && <p className="muted">{c.description}</p>}
            </li>
          ))}
        </ul>
      )}

      <div className="publish-row">
        <button type="button" className="btn" onClick={handlePublish} disabled={!canPublish || publishing}>
          {campaign.publish_status === 'publishing' || publishing
            ? 'Publishing...'
            : campaign.publish_status === 'published'
              ? 'Re-publish to Meta'
              : 'Publish to Meta'}
        </button>
        {!metaConnected && <span className="muted">Connect a Meta ad account to publish.</span>}
        {campaign.publish_status === 'published' && campaign.meta_campaign_id && (
          <span className="muted">Meta campaign ID: {campaign.meta_campaign_id}</span>
        )}
        {campaign.publish_status === 'error' && <span className="auth-error">Last publish attempt failed.</span>}
        {publishError && <p className="auth-error">{publishError}</p>}
      </div>
    </div>
  );
}
