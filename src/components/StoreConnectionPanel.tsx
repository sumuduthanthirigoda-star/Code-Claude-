import { useState, type FormEvent } from 'react';
import type { StoreConnection, StoreProvider } from '../hooks/useStoreConnections';

interface StoreConnectionPanelProps {
  connections: StoreConnection[];
  loading: boolean;
  onAdd: (input: {
    provider: StoreProvider;
    storeUrl: string;
    accessToken: string;
    apiKey?: string;
  }) => Promise<{ error: string | null }>;
  onSync: (connectionId: string) => Promise<{ error: string | null; synced?: number }>;
}

const PROVIDER_LABELS: Record<StoreProvider, string> = {
  shopify: 'Shopify',
  woocommerce: 'WooCommerce',
  custom_rest: 'Custom REST API',
};

export function StoreConnectionPanel({ connections, loading, onAdd, onSync }: StoreConnectionPanelProps) {
  const [provider, setProvider] = useState<StoreProvider>('shopify');
  const [storeUrl, setStoreUrl] = useState('');
  const [accessToken, setAccessToken] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    const { error } = await onAdd({
      provider,
      storeUrl: storeUrl.trim(),
      accessToken: accessToken.trim(),
      apiKey: apiKey.trim() || undefined,
    });
    setSubmitting(false);

    if (error) {
      setError(error);
      return;
    }
    setStoreUrl('');
    setAccessToken('');
    setApiKey('');
    setError(null);
  }

  async function handleSync(connectionId: string) {
    setSyncingId(connectionId);
    setSyncMessage(null);
    const { error, synced } = await onSync(connectionId);
    setSyncingId(null);
    setSyncMessage(error ? `Sync failed: ${error}` : `Synced ${synced ?? 0} products.`);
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
        {provider === 'woocommerce' && (
          <input
            type="text"
            placeholder="Consumer key"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            required
          />
        )}
        <input
          type="password"
          placeholder={provider === 'woocommerce' ? 'Consumer secret' : 'Access token'}
          value={accessToken}
          onChange={(e) => setAccessToken(e.target.value)}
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
              <button
                type="button"
                className="btn btn-small"
                onClick={() => handleSync(c.id)}
                disabled={syncingId === c.id}
              >
                {syncingId === c.id ? 'Syncing...' : 'Sync now'}
              </button>
            </li>
          ))}
        </ul>
      )}
      {syncMessage && <p className="muted">{syncMessage}</p>}
    </section>
  );
}
