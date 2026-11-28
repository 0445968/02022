import 'server-only';
import {createClient} from '@/lib/db/supabase-server';
import {storyTranslationsEnabled} from '@/lib/services/story-translations';
import {pollTranslationsEnabled} from '@/lib/services/poll-translations';
export async function verifiedTranslationActor(){const db=createClient();const {data:{user},error}=await db.auth.getUser();return error||!user||user.is_anonymous||!user.email_confirmed_at?null:user.id;}
export function translationWorkerEnabled(kind:'story'|'poll'){return process.env.CT_TRANSLATION_WORKER_ENABLED==='true'&&(kind==='poll'?pollTranslationsEnabled():storyTranslationsEnabled());}
export function translationProviderApproved(){return process.env.CT_TRANSLATION_AZURE_APPROVED==='true';}
import {createTranslationEditorBoundary} from '@/lib/permissions/translation-editor-request';
import type {createTranslationWorker,createTranslationWorkerPreview} from '@/lib/permissions/translation-worker-contract';
/** Server-side factory only. No default query port, environment credentials,
 * exposed endpoint or automatic transport; callers must supply the isolated worker.
 */
export function createVerifiedTranslationEditor(preview:ReturnType<typeof createTranslationWorkerPreview>,execute:ReturnType<typeof createTranslationWorker>,kind:'story'|'poll'='story'){
 return createTranslationEditorBoundary({
  enabled:()=>translationWorkerEnabled(kind),
  verifiedActor:verifiedTranslationActor,
  preview,execute
 });
}
