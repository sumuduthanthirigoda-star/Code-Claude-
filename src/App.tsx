import { useAuth } from './hooks/useAuth';
import { useUserProfile } from './hooks/useUserProfile';
import { AuthForm } from './components/AuthForm';
import './App.css';

function App() {
  const { user, loading: authLoading, signInWithPassword, signUp, signOut } = useAuth();
  const { profile, loading: profileLoading } = useUserProfile(user?.id);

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

        <section className="card-grid">
          <div className="card">
            <h2>Campaigns</h2>
            <p className="muted">No campaigns yet.</p>
          </div>
          <div className="card">
            <h2>Predicted Budget</h2>
            <p className="muted">Connect an ad account to get recommendations.</p>
          </div>
          <div className="card">
            <h2>AI Ad Copy</h2>
            <p className="muted">Generate creative once a campaign is set up.</p>
          </div>
        </section>
      </main>
    </div>
  );
}

export default App;
