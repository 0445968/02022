import {notFound} from 'next/navigation';
import {EditorialVideosBlock} from '@/components/editorial/home/EditorialVideosBlock';
export default async function VideosPage({params}:{params:Promise<{locale:string}>}){const {locale}=await params;if(locale!=='en'&&locale!=='es')notFound();return <div className="pb-12"><EditorialVideosBlock locale={locale}/></div>;}
