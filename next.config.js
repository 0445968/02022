// Production-only cutover approval is separate from the legacy release.
const {assertHostedRelease,verifyHostedKeys}=require('./scripts/pcr-production-hosted-gate.cjs');
const {assertPublicDesignPreview}=require('./scripts/public-design-preview-gate.cjs');
const {assertMultimediaReview}=require('./scripts/multimedia-review-gate.cjs');
const reviewPreview=assertMultimediaReview(process.env);
const designPreview=assertPublicDesignPreview(process.env);
const hosted=designPreview||reviewPreview?false:assertHostedRelease(process.env);

/** @type {import('next').NextConfig} */
const reviewNavigationExperiment = process.env.VERCEL_ENV === 'preview' &&
  process.env.VERCEL_GIT_COMMIT_REF === 'feature/ct15-framework-rehearsal-2026-11-24';
const nextConfig = {
  // Only full-prefetched routes use this short client router lifetime.
  // Do not enable general dynamic page caching, and never enable in production.
  ...(reviewNavigationExperiment ? {experimental:{staleTimes:{dynamic:0,static:120}}} : {}),
  images: { unoptimized: true },
  async headers() {
    return [...(designPreview||reviewPreview?[{source:'/:path*',headers:[{key:'X-Robots-Tag',value:'noindex, nofollow'}]}]:[]),{source: '/:locale(en|es)/staff-invite', headers: [
      {key: 'Referrer-Policy', value: 'no-referrer'},
      {key: 'Cache-Control', value: 'private, no-store, max-age=0'},
      {key: 'X-Robots-Tag', value: 'noindex, nofollow'},
    ]}];
  },
};

module.exports = async (phase) => {
  if (hosted && phase === 'phase-production-build') {
    await verifyHostedKeys(process.env,require('@supabase/supabase-js').createClient);
  }
  return nextConfig;
};
