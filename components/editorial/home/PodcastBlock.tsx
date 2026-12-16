import {PublicPodcasts} from './PublicPodcasts';
import type {Locale} from '@/types';
export function PodcastBlock({locale}:{locale:Locale}){return <PublicPodcasts locale={locale} limit={4}/>;}
