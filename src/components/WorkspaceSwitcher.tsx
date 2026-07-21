import { useState, type FormEvent } from 'react';
import type { Workspace } from '../hooks/useWorkspaces';

interface WorkspaceSwitcherProps {
  workspaces: Workspace[];
  activeWorkspaceId: string | null;
  onSelect: (id: string) => void;
  onCreate: (name: string) => Promise<{ error: string | null }>;
}

export function WorkspaceSwitcher({
  workspaces,
  activeWorkspaceId,
  onSelect,
  onCreate,
}: WorkspaceSwitcherProps) {
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function handleCreate(event: FormEvent) {
    event.preventDefault();
    const { error } = await onCreate(name.trim());
    if (error) {
      setError(error);
      return;
    }
    setName('');
    setCreating(false);
    setError(null);
  }

  return (
    <div className="workspace-switcher">
      {workspaces.length > 0 && (
        <select
          value={activeWorkspaceId ?? ''}
          onChange={(e) => onSelect(e.target.value)}
          aria-label="Active workspace"
        >
          {workspaces.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </select>
      )}

      {creating ? (
        <form onSubmit={handleCreate} className="workspace-create-form">
          <input
            type="text"
            placeholder="Business name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoFocus
            required
          />
          <button type="submit">Add</button>
          <button type="button" className="link-button" onClick={() => setCreating(false)}>
            Cancel
          </button>
        </form>
      ) : (
        <button type="button" className="link-button" onClick={() => setCreating(true)}>
          + New workspace
        </button>
      )}
      {error && <p className="auth-error">{error}</p>}
    </div>
  );
}
