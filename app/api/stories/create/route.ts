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

  let body: { headline?: string; language?: 'en' | 'es'; authorId?: string; storyType?:unknown; articleLayout?:unknown; editorialSpec?:unknown };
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

  const result = await createStory({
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
