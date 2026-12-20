// Modern PCR release: checked on hosted builds, never grants authorization.
'use strict';
const flags=Object.freeze({
  "DEV_AUTH_BYPASS": "false",
  "CT_OWNER_LAUNCH_MODE": "false",
  "CT_STAFF_ACCESS_V2_ENABLED": "true",
  "CT_PRIVATE_PUBLIC_MEDIA_DELIVERY_ENABLED": "true",
  "CT_PRIVATE_MEDIA_BUCKET": "media-origin",
  "CT_MEDIA_PRIVATE_DRAFTS_ENABLED": "true",
  "CT_STAFF_ONBOARDING_ENABLED": "true",
  "CT_READER_ACCOUNT_ENABLED": "true",
  "CT_STORY_TYPES_ENABLED": "true",
  "CT_STORY_REVIEW_ENABLED": "true",
  "CT_REVIEWED_PUBLICATION_ENABLED": "true",
  "CT_EDITORIAL_PRIVILEGES_ENABLED": "true",
  "CT_PCR_OWNER_EDITORIAL_PUBLICATION_ENABLED": "true",
  "CT_STORY_TRANSLATIONS_ENABLED": "true",
  "CT_WORK_ASSIGNMENTS_ENABLED": "true",
  "CT_WORK_OVERVIEW_ENABLED": "true",
  "CT_WORK_SEARCH_ENABLED": "true",
  "CT_EDITORIAL_CALENDAR_ENABLED": "true",
  "CT_HOMEPAGE_HISTORY_ENABLED": "true",
  "CT_HOMEPAGE_VISIBILITY_ENABLED": "true",
  "CT_NEWSROOM_DASHBOARD_METRICS_ENABLED": "true",
  "CT_NEWSROOM_QUICK_LINKS_ENABLED": "true",
  "CT_REVIEWED_SCHEDULING_ENABLED": "false",
  "CT_TRANSLATION_WORKER_ENABLED": "false",
  "CT_TRANSLATION_AZURE_APPROVED": "false"
});
const expectedProject='yqqzohrlhiitctwacdad';
const expectedOrigin='https://'+expectedProject+'.supabase.co';
const expectedBranch='release/pcr-modern-owner-2026-12-08';
function keyKind(key,kind){
 if(typeof key!=='string'||!key)return false;
 if(kind==='anon'&&key.startsWith('sb_publishable_'))return true;
 if(kind==='service_role'&&key.startsWith('sb_secret_'))return true;
 try{const parts=key.split('.');if(parts.length!==3)return false;const payload=JSON.parse(Buffer.from(parts[1],'base64url').toString('utf8'));return payload.role===kind&&payload.ref===expectedProject;}catch{return false;}
}
function assertHostedRelease(env){
 const hosted=env.VERCEL==='1'||!!env.VERCEL_ENV||!!env.VERCEL_TARGET_ENV;
 if(!hosted)return false;
 if(env.VERCEL_ENV!=='production'||(env.VERCEL_TARGET_ENV&&env.VERCEL_TARGET_ENV!=='production')||env.VERCEL_GIT_COMMIT_REF!==expectedBranch||env.PCR_MODERN_PRODUCTION_APPROVED!=='true')throw Error('PCR modern hosted gate: approved production release branch required.');
 if(env.NEXT_PUBLIC_SUPABASE_URL!==expectedOrigin)throw Error('PCR modern hosted gate: wrong database origin.');
 for(const [name,expected] of Object.entries(flags))if(env[name]!==expected)throw Error('PCR modern hosted gate: expected feature configuration missing or incorrect: '+name);
 const draft='CT_UNIFIED_EDITORIAL_DRAFTS_ENABLED';
 const approval='CT_UNIFIED_OWNER_RELEASE_ENABLED';
 const recording='CT_UNIFIED_RECORDING_PUBLICATION_ENABLED';
 const revision='CT_UNIFIED_RECORDING_REVISION_ENABLED';
 const structured='CT_UNIFIED_STRUCTURED_PUBLICATION_ENABLED';
 const directories=['CT_UNIFIED_VIDEO_DIRECTORY_ENABLED','CT_UNIFIED_PODCAST_DIRECTORY_ENABLED'];
 if(directories.some(k=>env[k]==='true')&&env[recording]!=='true')throw Error('Public directories require recording publication.');
 const allowed=new Set([draft,approval,recording,revision,structured,...directories]);
 if(env[approval]==='true'&&(env[draft]!=='true'||(env[recording]!=='true'&&env[structured]!=='true')))throw Error('Unified owner release requires drafts and a publication mode.');
 if([recording,revision,structured].some(k=>env[k]==='true')&&env[approval]!=='true')throw Error('Unified publication approval missing.');
 if(env[revision]==='true'&&env[recording]!=='true')throw Error('Recording revisions require recording publication.');
 for(const [name,value] of Object.entries(env)){
  if(allowed.has(name)&&value==='true')continue;
  if(name.startsWith('CT_')&&!(name in flags)&&value!==undefined&&value!==''&&value!=='false')throw Error('PCR modern hosted gate: untested active feature: '+name);
 }
 if(!keyKind(env.NEXT_PUBLIC_SUPABASE_ANON_KEY,'anon')||!keyKind(env.SUPABASE_SERVICE_ROLE_KEY,'service_role')||env.NEXT_PUBLIC_SUPABASE_ANON_KEY===env.SUPABASE_SERVICE_ROLE_KEY)throw Error('PCR modern hosted gate: incorrect public/server credential types.');
 return true;
}
async function verifyHostedKeys(env,createClient){
 if(!assertHostedRelease(env))throw Error('PCR modern hosted key check: production only.');
 // Never print credentials, response bodies, user IDs or provider errors.
 const options={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:(input,init)=>fetch(input,{...init,redirect:'error',signal:AbortSignal.timeout(15000)})}};
 try{
  const anon=createClient(expectedOrigin,env.NEXT_PUBLIC_SUPABASE_ANON_KEY,options);
  const service=createClient(expectedOrigin,env.SUPABASE_SERVICE_ROLE_KEY,options);
  const publicResult=await anon.from('stories').select('id',{count:'exact'}).eq('status','published').limit(1);
  if(publicResult.error||!Array.isArray(publicResult.data)||publicResult.data.length>1)throw Error('public');
  // A new site has zero published stories. Require a successful counted anonymous read.
  if(!Number.isInteger(publicResult.count)||publicResult.count<0||publicResult.data.length!==Math.min(1,publicResult.count))throw Error('public count');
  const adminResult=await service.auth.admin.listUsers({page:1,perPage:1});
  if(adminResult.error||!Array.isArray(adminResult.data?.users)||adminResult.data.users.length!==1)throw Error('admin');
 }catch{throw Error('PCR modern hosted gate: production read-only public and privileged Auth checks failed.');}
 console.log('PCR modern hosted gate: public and server credentials verified against production; read-only.');
}
module.exports={flags,assertHostedRelease,verifyHostedKeys};
