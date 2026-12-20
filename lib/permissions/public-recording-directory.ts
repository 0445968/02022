/** Development previews may opt in independently. Production additionally
 * requires the owner recording release and the approved private media stack. */
export function publicRecordingDirectoryEnabled(kind:'VIDEO'|'PODCAST',env:Record<string,string|undefined>){
 if(env['CT_UNIFIED_'+kind+'_DIRECTORY_ENABLED']!=='true')return false;
 if(env.VERCEL_ENV!=='production')return env.VERCEL_TARGET_ENV!=='production'&&env.PCR_MODERN_PRODUCTION_APPROVED!=='true';
 return (!env.VERCEL_TARGET_ENV||env.VERCEL_TARGET_ENV==='production')&&
  env.PCR_MODERN_PRODUCTION_APPROVED==='true'&&env.DEV_AUTH_BYPASS==='false'&&env.CT_OWNER_LAUNCH_MODE==='false'&&
  env.CT_PRIVATE_MEDIA_BUCKET==='media-origin'&&env.CT_PRIVATE_PUBLIC_MEDIA_DELIVERY_ENABLED==='true'&&
  env.CT_UNIFIED_EDITORIAL_DRAFTS_ENABLED==='true'&&env.CT_UNIFIED_OWNER_RELEASE_ENABLED==='true'&&
  env.CT_UNIFIED_RECORDING_PUBLICATION_ENABLED==='true'&&env.CT_PCR_OWNER_EDITORIAL_PUBLICATION_ENABLED==='true'&&
  env.CT_STAFF_ACCESS_V2_ENABLED==='true'&&env.CT_STORY_TYPES_ENABLED==='true'&&env.CT_MEDIA_PRIVATE_DRAFTS_ENABLED==='true';
}
