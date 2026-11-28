import 'server-only';
import {createClient} from '@/lib/db/supabase-server';
import {storyTranslationsEnabled} from '@/lib/services/story-translations';
import {createTranslationEditorBoundary} from '@/lib/permissions/translation-editor-request';
import type {createTranslationWorker,createTranslationWorkerPreview} from '@/lib/permissions/translation-worker-contract';
/** Server-side factory only. No default query port, environment credentials,
 * exposed endpoint or automatic transport; callers must supply the isolated worker.
 */
export function createVerifiedTranslationEditor(preview:ReturnType<typeof createTranslationWorkerPreview>,execute:ReturnType<typeof createTranslationWorker>){
 return createTranslationEditorBoundary({
  enabled:()=>storyTranslationsEnabled()&&process.env.CT_TRANSLATION_WORKER_ENABLED==='true',
  verifiedActor:async()=>{const db=createClient();const {data:{user},error}=await db.auth.getUser();return error||!user||user.is_anonymous||!user.email_confirmed_at?null:user.id;},
  preview,execute
 });
}
