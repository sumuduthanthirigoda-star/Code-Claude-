import { useEffect, useState } from 'react';
import { useAuth } from './hooks/useAuth';
import { useUserProfile } from './hooks/useUserProfile';
import { useWorkspaces } from './hooks/useWorkspaces';
import { useCampaigns } from './hooks/useCampaigns';
import { useStoreConnections } from './hooks/useStoreConnections';
import { useProducts } from './hooks/useProducts';
import { useMetaConnection } from './hooks/useMetaConnection';
import { AuthForm } from './components/AuthForm';
import { WorkspaceSwitcher } from './components/WorkspaceSwitcher';
import { CampaignsPanel } from './components/CampaignsPanel';
import { StoreConnectionPanel } from './components/StoreConnectionPanel';
import { MetaConnectionPanel } from './components/MetaConnectionPanel';
import { AssessmentPanel } from './components/AssessmentPanel';
import './App.css';

function useOAuthRedirectNotice() {
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const connected = params.get('meta_connected');
    const metaError = params.get('meta_error');

    if (connected) setNotice('Meta ad account connected.');
    else if (metaError) setNotice(`Meta connection failed: ${metaError}`);

    if (connected || metaError) {
      params.delete('meta_connected');
      params.delete('meta_error');
      const query = params.toString();
      window.history.replaceState({}, '', window.location.pathname + (query ? `?${query}` : ''));
    }
  }, []);

  return notice;
}

function App() {
  const { user, loading: authLoading, signInWithPassword, signUp, signOut } = useAuth();
  const { profile, loading: profileLoading } = useUserProfile(user?.id);
  const {
    workspaces,
    activeWorkspaceId,
    setActiveWorkspaceId,
    activeWorkspace,
    loading: workspacesLoading,
    createWorkspace,
  } = useWorkspaces(user?.id);
  const { campaigns, loading: campaignsLoading, createCampaign, publishCampaign } =
    useCampaigns(activeWorkspaceId);
  const { connections, loading: connectionsLoading, addConnection, syncConnection } =
    useStoreConnections(activeWorkspaceId);
  const { products } = useProducts(connections.map((c) => c.id));
  const {
    connection: metaConnection,
    loading: metaLoading,
    connecting: metaConnecting,
    error: metaError,
    connect: connectMeta,
  } = useMetaConnection(activeWorkspaceId);
  const oauthNotice = useOAuthRedirectNotice();

  if (authLoading) {
    return (
      <div className="app-shell centered">
        <p className="muted">Loading...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="app-shell centered">
        <AuthForm signInWithPassword={signInWithPassword} signUp={signUp} />
      </div>
    );
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <span className="brand">AdPilot</span>
        <span className="tagline">AI-driven Meta Ads for small business</span>
        <button type="button" className="link-button" onClick={() => signOut()}>
          Log out
        </button>
      </header>

      <main className="dashboard">
        {oauthNotice && <p className="notice-banner">{oauthNotice}</p>}

        <section className="card">
          <h1>Dashboard</h1>
          {profileLoading ? (
            <p className="muted">Loading your workspace...</p>
          ) : (
            <p>
              Welcome back, <strong>{profile?.full_name ?? user.email}</strong>.
            </p>
          )}
        </section>

        <section className="card">
          <h2>Workspace</h2>
          {workspacesLoading ? (
            <p className="muted">Loading workspaces...</p>
          ) : (
            <WorkspaceSwitcher
              workspaces={workspaces}
              activeWorkspaceId={activeWorkspaceId}
              onSelect={setActiveWorkspaceId}
              onCreate={createWorkspace}
            />
          )}
        </section>

        {activeWorkspace ? (
          <>
            <CampaignsPanel
              campaigns={campaigns}
              loading={campaignsLoading}
              products={products}
              metaConnected={metaConnection?.status === 'connected'}
              onCreate={createCampaign}
              onPublish={publishCampaign}
            />
            <StoreConnectionPanel
              connections={connections}
              loading={connectionsLoading}
              onAdd={addConnection}
              onSync={syncConnection}
            />
            <MetaConnectionPanel
              connection={metaConnection}
              loading={metaLoading}
              connecting={metaConnecting}
              error={metaError}
              onConnect={connectMeta}
            />
            <AssessmentPanel workspaceId={activeWorkspaceId} />
          </>
        ) : (
          !workspacesLoading && (
            <p className="muted">Create a workspace above to start building campaigns.</p>
          )
        )}
      </main>
    </div>
  );
}

export default App;
