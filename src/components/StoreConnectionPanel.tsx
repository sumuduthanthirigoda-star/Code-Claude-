import { useState, type FormEvent } from 'react';
import type { StoreConnection, StoreProvider } from '../hooks/useStoreConnections';

interface StoreConnectionPanelProps {
  connections: StoreConnection[];
  loading: boolean;
  onAdd: (input: { provider: StoreProvider; storeUrl: string }) => Promise<{ error: string | null }>;
}

const PROVIDER_LABELS: Record<StoreProvider, string> = {
  shopify: 'Shopify',
  woocommerce: 'WooCommerce',
  custom_rest: 'Custom REST API',
};

export function StoreConnectionPanel({ connections, loading, onAdd }: StoreConnectionPanelProps) {
  const [provider, setProvider] = useState<StoreProvider>('shopify');
  const [storeUrl, setStoreUrl] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    const { error } = await onAdd({ provider, storeUrl: storeUrl.trim() });
    setSubmitting(false);

    if (error) {
      setError(error);
      return;
    }
    setStoreUrl('');
    setError(null);
  }

  return (
    <section className="card">
      <h2>Store connection</h2>
      <p className="muted">
        Pull your product catalog in to generate ads directly from your inventory.
      </p>

      <form onSubmit={handleSubmit} className="store-form">
        <select value={provider} onChange={(e) => setProvider(e.target.value as StoreProvider)}>
          {(Object.keys(PROVIDER_LABELS) as StoreProvider[]).map((p) => (
            <option key={p} value={p}>
              {PROVIDER_LABELS[p]}
            </option>
          ))}
        </select>
        <input
          type="url"
          placeholder="https://your-store.com"
          value={storeUrl}
          onChange={(e) => setStoreUrl(e.target.value)}
          required
        />
        {error && <p className="auth-error">{error}</p>}
        <button type="submit" disabled={submitting}>
          {submitting ? 'Adding...' : 'Add connection'}
        </button>
      </form>

      {loading ? (
        <p className="muted">Loading connections...</p>
      ) : connections.length === 0 ? (
        <p className="muted">No store connected yet.</p>
      ) : (
        <ul className="connection-list">
          {connections.map((c) => (
            <li key={c.id} className="connection-row">
              <span>{PROVIDER_LABELS[c.provider]}</span>
              <span className="muted">{c.store_url}</span>
              <span className={`status-badge status-${c.status}`}>{c.status}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
