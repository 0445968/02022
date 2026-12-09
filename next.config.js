// PCR release candidate: only local synthetic builds or explicitly approved
// production-target builds. The existing migrated review DB is not a valid
// legacy acceptance target. Never print environment values.
const hosted = process.env.VERCEL === '1' || Boolean(process.env.VERCEL_ENV);
if (hosted) {
  if (process.env.VERCEL_ENV !== 'production') {
    throw new Error('PCR release: hosted preview builds are disabled; use the isolated local acceptance suite.');
  }
  if (process.env.PCR_PRODUCTION_BUILD_APPROVED !== 'true' ||
      process.env.NEXT_PUBLIC_SUPABASE_URL !== 'https://yqqzohrlhiitctwacdad.supabase.co' ||
      process.env.DEV_AUTH_BYPASS !== 'false' ||
      process.env.CT_OWNER_LAUNCH_MODE !== 'true') {
    throw new Error('PCR release: production build approval, database URL, and owner-mode configuration must match.');
  }
  if (Object.entries(process.env).some(([name, value]) =>
    name.startsWith('CT_') && name !== 'CT_OWNER_LAUNCH_MODE' &&
    value !== undefined && value !== '' && value !== 'false')) {
    throw new Error('PCR release: unexpected active CT feature configuration.');
  }
}

/** @type {import('next').NextConfig} */
const nextConfig = {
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
