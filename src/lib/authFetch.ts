import { auth } from './firebase.ts';

/**
 * Attaches the signed-in Firebase ID token as Authorization: Bearer <token>
 * for all protected server-side AI routes.
 */
export async function aiFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers || {});
  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }
  const user = auth.currentUser;
  if (user) {
    try {
      const token = await user.getIdToken();
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
    } catch {
      // Proceed without token; server will enforce auth rules
    }
  }
  return fetch(url, { ...init, headers });
}
