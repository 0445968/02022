import {unifiedPodcastDirectoryEnabled} from '@/lib/podcasts/unified-directory-server';
import {UnifiedPodcasts} from '@/components/editorial/home/UnifiedPodcasts';
import {validPodcastId} from '@/lib/podcasts/rss';
import {notFound} from 'next/navigation';
import {PublicPodcasts} from '@/components/editorial/home/PublicPodcasts';
export default async function PodcastsPage({params}:{params:Promise<{locale:string;id:string}>}){const {locale,id}=await params;if(locale!=='en'&&locale!=='es')notFound();if(unifiedPodcastDirectoryEnabled()){if(!validPodcastId(id))notFound();return <UnifiedPodcasts locale={locale} showId={id}/>;}return <PublicPodcasts locale={locale} showId={id}/>;}
