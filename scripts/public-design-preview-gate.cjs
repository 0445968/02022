'use strict';
const reviewRef='mfyxyyclygeeklvbhawi';
function assertPublicDesignPreview(env){
 if(env.VERCEL_ENV!=='preview'||env.VERCEL_GIT_COMMIT_REF!=='design/public-header-2026-12-12')return false;
 if(env.VERCEL_TARGET_ENV&&env.VERCEL_TARGET_ENV!=='preview')throw Error('Design preview target mismatch');
 if(env.PCR_MODERN_PRODUCTION_APPROVED==='true'||env.PCR_PRODUCTION_BUILD_APPROVED==='true'||env.DEV_AUTH_BYPASS!=='false')throw Error('Design preview authorization mismatch');
 if(env.NEXT_PUBLIC_SUPABASE_URL!=='https://'+reviewRef+'.supabase.co'||env.SUPABASE_SERVICE_ROLE_KEY!=='preview-disabled')throw Error('Design preview requires isolated nonprivileged review configuration');
 const key=env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
 try{const p=JSON.parse(Buffer.from(key.split('.')[1],'base64url').toString());if(p.ref!==reviewRef||p.role!=='anon'||env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!==key)throw Error('wrong key');}catch{throw Error('Design preview requires review anonymous credentials');}
 return true;
}
module.exports={assertPublicDesignPreview};
