/** @type {import('next').NextConfig} */
const reviewNavigationExperiment = process.env.VERCEL_ENV === 'preview' &&
  process.env.VERCEL_GIT_COMMIT_REF === 'feature/ct15-framework-rehearsal-2026-11-24';
const nextConfig = {
  // Only full-prefetched routes use this short client router lifetime.
  // Do not enable general dynamic page caching, and never enable in production.
  ...(reviewNavigationExperiment ? {experimental:{staleTimes:{dynamic:0,static:120}}} : {}),
  images: { unoptimized: true },
  async headers() {
    return [{source: '/:locale(en|es)/staff-invite', headers: [
      {key: 'Referrer-Policy', value: 'no-referrer'},
      {key: 'Cache-Control', value: 'private, no-store, max-age=0'},
      {key: 'X-Robots-Tag', value: 'noindex, nofollow'},
    ]}];
  },
};

module.exports = nextConfig;
