import {notFound} from 'next/navigation';
import {PublicPodcasts} from '@/components/editorial/home/PublicPodcasts';
export default async function PodcastsPage({params}:{params:Promise<{locale:string;id:string}>}){const {locale,id}=await params;if(locale!=='en'&&locale!=='es')notFound();return <PublicPodcasts locale={locale} episodeId={id}/>;}
