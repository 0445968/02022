import 'server-only';
import type {SupabaseClient} from '@supabase/supabase-js';
import {createClient} from '@/lib/db/supabase-server';
import {terminologyEnabled} from '@/lib/services/translation-terminology';
import {storyTranslationsEnabled} from '@/lib/services/story-translations';
import {pollTranslationsEnabled} from '@/lib/services/poll-translations';
import {parseTerminologyGuidance} from '@/lib/permissions/translation-terminology-guidance';
export async function readTranslationTerminologyGuidance(kind:'story'|'poll',id:string,expected:string){
 if(!terminologyEnabled()||process.env.CT_TRANSLATION_TERMINOLOGY_GUIDANCE_ENABLED!=='true'||!(kind==='story'?storyTranslationsEnabled():pollTranslationsEnabled()))return null;
 try{const db=createClient() as unknown as SupabaseClient;const {data:{user},error:authError}=await db.auth.getUser();if(authError||!user||user.is_anonymous||!user.email_confirmed_at)return null;
 const {data,error}=await db.rpc('staff_read_translation_terminology_guidance',{p_kind:kind,p_id:id,p_expected:expected});
 if(error)return null;return parseTerminologyGuidance(data,expected);
 }catch{return null;}
}
