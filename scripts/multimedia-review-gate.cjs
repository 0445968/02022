'use strict';
const branch='review/multimedia-2026-12-15',ref='mfyxyyclygeeklvbhawi';
function assertMultimediaReview(env){
 if(env.VERCEL_GIT_COMMIT_REF!==branch)return false;
 if(env.VERCEL_ENV!=='preview'||(env.VERCEL_TARGET_ENV&&env.VERCEL_TARGET_ENV!=='preview')||env.DEV_AUTH_BYPASS!=='false'||env.PCR_MODERN_PRODUCTION_APPROVED==='true'||env.PCR_PRODUCTION_BUILD_APPROVED==='true')throw Error('Multimedia review requires isolated authenticated preview');
 if(env.NEXT_PUBLIC_SUPABASE_URL!=='https://'+ref+'.supabase.co'||env.SUPABASE_SERVICE_ROLE_KEY!=='preview-disabled'||env.CT_STAFF_ACCESS_V2_ENABLED!=='true'||env.CT_MEDIA_PRIVATE_DRAFTS_ENABLED!=='true')throw Error('Multimedia review environment mismatch');
 const key=env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
 try{const p=JSON.parse(Buffer.from(key.split('.')[1],'base64url').toString());if(p.ref!==ref||p.role!=='anon'||env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!==key)throw Error('wrong key');}catch{throw Error('Multimedia review requires review-only anonymous credentials');}
 if(env.CT_PODCAST_DISTRIBUTION_ENABLED==='true'||env.NEXT_PUBLIC_CT_PODCAST_ANALYTICS_ENABLED==='true'||env.CT_TRANSLATION_WORKER_ENABLED==='true')throw Error('External services disabled in review');
 return true;
}
module.exports={assertMultimediaReview};
