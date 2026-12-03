/**
 * The panel a signed-in account is looking at. It chooses which menu the shell
 * shows and nothing else: access stays with `RoleProtectedRoute` and the API
 * (docs/engine/e4-agency-shell.md §2.8).
 */
export type Workspace = 'admin' | 'agency' | 'partner';

/**
 * The last workspace, for the pages every workspace shares (Profile and
 * Notifications). Kept apart from the hook so `AuthProvider`, which is mounted
 * on public pages, can clear it without pulling in the dashboard routes.
 */
const LAST_WORKSPACE_KEY = 'last-workspace';

export function getLastWorkspace(): string | null {
  return localStorage.getItem(LAST_WORKSPACE_KEY);
}

export function setLastWorkspace(workspace: Workspace): void {
  localStorage.setItem(LAST_WORKSPACE_KEY, workspace);
}

export function clearLastWorkspace(): void {
  localStorage.removeItem(LAST_WORKSPACE_KEY);
}
