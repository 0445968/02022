import {unifiedVideoDirectoryEnabled} from '@/lib/permissions/unified-video-directory';
import {UnifiedVideosBlock} from '@/components/editorial/home/UnifiedVideosBlock';
import {notFound} from 'next/navigation';
import {EditorialVideosBlock} from '@/components/editorial/home/EditorialVideosBlock';
export default async function VideosPage({params}:{params:Promise<{locale:string}>}){const {locale}=await params;if(locale!=='en'&&locale!=='es')notFound();return <div className="pb-12">{unifiedVideoDirectoryEnabled()?<UnifiedVideosBlock locale={locale} limit={24}/>:<EditorialVideosBlock locale={locale}/>}</div>;}
