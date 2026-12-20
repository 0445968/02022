import {createClient} from '@/lib/db/supabase-server';
import {getOriginal} from '@/lib/services/multimedia-library';
import {originalId} from '@/lib/permissions/multimedia-originals';
import {acceptsRecording} from '@/lib/permissions/story-recording-start';
import type {SupabaseClient} from '@supabase/supabase-js';
import {isEditorialSpec} from '@/lib/permissions/editorial-formats';
import {unifiedEditorialDraftsEnabled} from '@/lib/permissions/unified-editorial-gate';
import {isArticleLayout} from '@/lib/permissions/article-layout';
import {isStoryType,storyTypesEnabled} from '@/lib/permissions/story-types';
import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth/session';
import { mayCreateStory, mayAssignStoryAuthor, mayRestoreStoryVersion, mayEditHomepage, mayPublishHomepage, mayManageBreakingNews, mayManageByline, mayCreateTag } from '@/lib/permissions/editorial-route-gates';
import { createStory } from '@/lib/services/stories';

export async function POST(request: Request) {
  const user = await getCurrentUser();

  if (!user || !(await mayCreateStory(user))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
  }

  let body: { primaryOriginalId?:unknown; headline?: string; language?: 'en' | 'es'; authorId?: string; storyType?:unknown; articleLayout?:unknown; editorialSpec?:unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  if(!body||typeof body!=='object'||Array.isArray(body))return NextResponse.json({error:'Invalid request'},{status:400});
  if(body.storyType!==undefined&&(!storyTypesEnabled()||!isStoryType(body.storyType)))return NextResponse.json({error:'Invalid or unavailable story type'},{status:422});
  if(body.articleLayout!==undefined&&!isArticleLayout(body.articleLayout))return NextResponse.json({error:'Invalid article layout'},{status:422});
  if(body.editorialSpec!==undefined&&(!unifiedEditorialDraftsEnabled()||!isEditorialSpec(body.editorialSpec)))return NextResponse.json({error:'Invalid or unavailable editorial format'},{status:422});
  // Prevent author re-assignment through the create endpoint without the
  // independent story.assign capability. Server user ID is authoritative.
  if (body.authorId && body.authorId !== user.id &&
      !(await mayAssignStoryAuthor(user))) {
    return NextResponse.json({ error: 'Assignment permission required' }, { status: 403 });
  }

  let primaryOriginalId:string|undefined;
  if(body.primaryOriginalId!==undefined){
    if(!originalId(body.primaryOriginalId)||!isEditorialSpec(body.editorialSpec))return NextResponse.json({error:'Invalid recording selection'},{status:422});
    const original=await getOriginal(createClient() as unknown as SupabaseClient,body.primaryOriginalId).catch(()=>null);
    if(!original||original.owner_id!==user.id||!acceptsRecording(body.editorialSpec.format,original.mime))
      return NextResponse.json({error:'Recording unavailable or incompatible with this format'},{status:422});
    primaryOriginalId=original.id;
  }
  const result = await createStory({
    primaryOriginalId,
    headline: body.headline,
    language: body.language,
    storyType:isStoryType(body.storyType)?body.storyType:undefined,
    editorialSpec:isEditorialSpec(body.editorialSpec)?body.editorialSpec:undefined,
    articleLayout:isArticleLayout(body.articleLayout)?body.articleLayout:undefined,
    authorId: body.authorId ?? user.id,
    createdById: user.id,
  });

  if (!result) {
    return NextResponse.json({ error: 'Failed to create story' }, { status: 500 });
  }

  return NextResponse.json(result);
}
