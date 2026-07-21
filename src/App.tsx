import { useUserProfile } from './hooks/useUserProfile';
import './App.css';

function App() {
  const { profile, loading } = useUserProfile();

  return (
    <div className="app-shell">
      <header className="topbar">
        <span className="brand">AdPilot</span>
        <span className="tagline">AI-driven Meta Ads for small business</span>
      </header>

      <main className="dashboard">
        <section className="card">
          <h1>Dashboard</h1>
          {loading ? (
            <p className="muted">Loading your workspace...</p>
          ) : profile ? (
            <p>
              Welcome back, <strong>{profile.full_name ?? 'there'}</strong>.
            </p>
          ) : (
            <p className="muted">Sign in to connect your Meta Ads account.</p>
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
