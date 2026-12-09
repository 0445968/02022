// PCR-04: this branch is an isolated migration rehearsal, not a deployable release.
// Earlier PCR production approval applies only to the legacy candidate.
if (process.env.VERCEL === '1' || process.env.VERCEL_ENV || process.env.VERCEL_TARGET_ENV) {
  throw new Error('PCR modern release: hosted builds blocked until isolated migration and acceptance gates pass.');
}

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
