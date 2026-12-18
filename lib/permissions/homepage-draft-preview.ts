import type {HomepageLayoutSelection,HomepagePlacement,FrontPageStoryOption} from '@/lib/services/front-page';

/** The preview is read-only and never changes the saved arrangement. Only
 * current available selected story identities are mapped to display rows. */
export function draftPreviewPlacements(selections:readonly HomepageLayoutSelection[],stories:ReadonlyMap<string,FrontPageStoryOption>,unavailable:ReadonlySet<string>){
 const placements:HomepagePlacement[]=[];
 let missing=0;
 for(const row of selections){
  const story=stories.get(row.storyId);
  if(!story||unavailable.has(row.storyId)||!story.publishedAt||!Number.isFinite(Date.parse(story.publishedAt))||Date.parse(story.publishedAt)>Date.now()){missing++;continue;}
  placements.push({id:'preview:'+row.slot+':'+row.position,slot:row.slot,position:row.position,categoryId:row.categoryId,startsAt:null,endsAt:null,active:true,createdBy:null,updatedBy:null,createdAt:story.publishedAt,updatedAt:story.publishedAt,story});
 }
 return {placements,missing};
}
