export function validateVercelBuildEnv(env: Record<string, string | undefined>): void {
  if (!env.VERCEL) return;

  if (!env.VITE_FIREBASE_API_KEY?.trim()) {
    throw new Error('Missing required Vercel build env: VITE_FIREBASE_API_KEY');
  }
  if (!env.VITE_FIREBASE_PROJECT_ID?.trim()) {
    throw new Error('Missing required Vercel build env: VITE_FIREBASE_PROJECT_ID');
  }
  if (env.VITE_USE_FIREBASE_EMULATOR === 'true') {
    throw new Error('Invalid Vercel build env: VITE_USE_FIREBASE_EMULATOR must not be true');
  }
}
