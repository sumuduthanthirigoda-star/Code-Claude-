import type { MetaConnection } from '../hooks/useMetaConnection';

interface MetaConnectionPanelProps {
  connection: MetaConnection | null;
  loading: boolean;
  connecting: boolean;
  error: string | null;
  onConnect: () => void;
}

export function MetaConnectionPanel({
  connection,
  loading,
  connecting,
  error,
  onConnect,
}: MetaConnectionPanelProps) {
  return (
    <section className="card">
      <h2>Meta ad account</h2>

      {loading ? (
        <p className="muted">Loading connection status...</p>
      ) : connection?.status === 'connected' ? (
        <p className="muted">
          Connected — ad account {connection.ad_account_id}, page {connection.page_id}.
        </p>
      ) : (
        <>
          <p className="muted">Connect a Facebook/Instagram ad account to publish campaigns.</p>
          <button type="button" className="btn" onClick={onConnect} disabled={connecting}>
            {connecting ? 'Redirecting...' : 'Connect Meta ads'}
          </button>
        </>
      )}
      {connection?.status === 'error' && (
        <p className="auth-error">Last connection attempt failed. Try reconnecting.</p>
      )}
      {error && <p className="auth-error">{error}</p>}
    </section>
  );
}
