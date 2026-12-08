import Link from 'next/link';
import {readTranslationTerminologyGuidance} from '@/lib/services/translation-terminology-guidance';
import {TranslationTerminologyGuidance} from '@/components/editorial/story-editor/TranslationTerminologyGuidance';
import {notFound} from 'next/navigation';
import {getCurrentUser} from '@/lib/auth/session';
import {newsroomLocale} from '@/lib/services/newsroom-workspace';
import {storyTranslationsEnabled,readStoryTranslation} from '@/lib/services/story-translations';
import {readTranslationScopePreview} from '@/lib/services/translation-scope-preview';
import {TranslationScopePreview} from '@/components/editorial/story-editor/TranslationScopePreview';
import {alignmentReviewEnabled,readAlignmentReview} from '@/lib/services/translation-alignment-review';
import {TranslationAlignmentReview} from '@/components/editorial/story-editor/TranslationAlignmentReview';
import {proposalReviewEnabled,readProposalComparison,revisionProposalReviewEnabled,readRevisionProposalComparison} from '@/lib/services/translation-proposal-review';
import {TranslationProposalReview} from '@/components/editorial/story-editor/TranslationProposalReview';
import {StoryTranslationPanel} from '@/components/editorial/story-editor/StoryTranslationPanel';
import {TranslationWorkerPanel} from '@/components/editorial/story-editor/TranslationWorkerPanel';
import {translationWorkerEnabled,translationWorkerTargetEnabled,translationProviderApproved} from '@/lib/services/translation-editor-boundary';
export const dynamic='force-dynamic';
export const metadata={robots:{index:false,follow:false},referrer:'no-referrer'};
export default async function StoryTranslationPage(props:{params:Promise<{id:string}>}){
 if(!storyTranslationsEnabled())notFound();const [params,user]=await Promise.all([props.params,getCurrentUser()]);if(!user)notFound();
 const [locale,state]=await Promise.all([newsroomLocale(user),readStoryTranslation(params.id).catch(()=>null)]);if(!state)notFound();
 const guidance=await readTranslationTerminologyGuidance('story',state.sourceId,state.sourceFingerprint);
 const [preview,alignment]=await Promise.all([readTranslationScopePreview(state),alignmentReviewEnabled()&&state.linked&&state.targetStatus==='published'?readAlignmentReview(state.sourceId,state.sourceFingerprint).catch(()=>null):Promise.resolve(null)]);
 const proposal=proposalReviewEnabled()&&state.linked&&state.targetStatus==='draft'?await readProposalComparison(state.sourceId).catch(()=>null):null;
 const revisionProposal=revisionProposalReviewEnabled()&&state.linked&&state.targetStatus==='published'?await readRevisionProposalComparison(state.sourceId).catch(()=>null):null;
 return <section className="space-y-4 p-4 md:p-6"><Link href={'/newsroom/stories/'+params.id+'/edit'} className="text-sm text-primary underline">{locale==='es'?'Volver al artículo':'Back to story'}</Link><h1 className="font-headline text-2xl font-bold text-deep">{locale==='es'?'Traducciones vinculadas':'Linked translations'}</h1><StoryTranslationPanel initial={state} locale={locale} assistedEnabled={translationWorkerEnabled('story')}/>{state.linked&&['draft','published'].includes(state.targetStatus)&&translationWorkerTargetEnabled(state.targetStatus==='draft'?'draft':'revision')&&<TranslationWorkerPanel key={state.sourceFingerprint+':'+state.revision+':'+state.targetStatus+':'+state.targetUpdatedAt} resourceId={state.sourceId} sourceFingerprint={state.sourceFingerprint} target={state.targetStatus==='draft'?'draft':'revision'} locale={locale} providerApproved={translationProviderApproved()} scopePreview={preview}/>} {guidance&&<TranslationTerminologyGuidance guidance={guidance} locale={locale}/>} {preview&&<TranslationScopePreview preview={preview} locale={locale}/>} {alignment&&<TranslationAlignmentReview initial={alignment} locale={locale}/>} {proposal&&<TranslationProposalReview proposal={proposal} locale={locale}/>} {revisionProposal&&<TranslationProposalReview proposal={revisionProposal} locale={locale} revision/>}</section>;
}
