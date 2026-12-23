import { createAuthClient } from 'better-auth/react';
import { magicLinkClient } from 'better-auth/client/plugins';

export const authClient = createAuthClient({
  baseURL: import.meta.env.PUBLIC_APP_URL,
  plugins: [magicLinkClient()],
});

export const { useSession, signIn, signUp, signOut } = authClient;
