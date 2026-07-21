import { useAuth } from './hooks/useAuth';
import { useUserProfile } from './hooks/useUserProfile';
import { useWorkspaces } from './hooks/useWorkspaces';
import { useCampaigns } from './hooks/useCampaigns';
import { useStoreConnections } from './hooks/useStoreConnections';
import { AuthForm } from './components/AuthForm';
import { WorkspaceSwitcher } from './components/WorkspaceSwitcher';
import { CampaignsPanel } from './components/CampaignsPanel';
import { StoreConnectionPanel } from './components/StoreConnectionPanel';
import './App.css';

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
  const { campaigns, loading: campaignsLoading, createCampaign } = useCampaigns(activeWorkspaceId);
  const { connections, loading: connectionsLoading, addConnection } =
    useStoreConnections(activeWorkspaceId);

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
              onCreate={createCampaign}
            />
            <StoreConnectionPanel
              connections={connections}
              loading={connectionsLoading}
              onAdd={addConnection}
            />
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
