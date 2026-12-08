import type { NextConfig } from 'next';

const config: NextConfig = {
  // Workspace packages ship TypeScript source.
  transpilePackages: ['@gk-quest/content-schema', '@gk-quest/figures', '@gk-quest/memory-engine'],
  // Type checking runs separately (pnpm typecheck), with the repository's TypeScript.
  typescript: { ignoreBuildErrors: true },
  // STATIC_EXPORT=1 builds a static site (every page is prerendered); BASE_PATH serves it from a sub-path.
  ...(process.env.STATIC_EXPORT ? { output: 'export' as const, trailingSlash: true } : {}),
  ...(process.env.BASE_PATH ? { basePath: process.env.BASE_PATH } : {}),
  // The app needs its own base path to build sign-in links.
  env: { NEXT_PUBLIC_BASE_PATH: process.env.BASE_PATH ?? '' },
  outputFileTracingRoot: new URL('../..', import.meta.url).pathname,
};
export default config;
