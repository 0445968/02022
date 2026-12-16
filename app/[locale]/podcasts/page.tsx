import {unifiedPodcastDirectoryEnabled} from '@/lib/podcasts/unified-directory-server';
import {UnifiedPodcasts} from '@/components/editorial/home/UnifiedPodcasts';
import {notFound} from 'next/navigation';
import {PublicPodcasts} from '@/components/editorial/home/PublicPodcasts';
export default async function PodcastsPage({params}:{params:Promise<{locale:string}>}){const {locale}=await params;if(locale!=='en'&&locale!=='es')notFound();if(unifiedPodcastDirectoryEnabled())return <UnifiedPodcasts locale={locale}/>;return <PublicPodcasts locale={locale}/>;}
