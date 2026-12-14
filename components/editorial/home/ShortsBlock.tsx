'use client';
import {useEffect,useState} from 'react';
import type {SupabaseClient} from '@supabase/supabase-js';
import {createClient} from '@/lib/db/supabase-client';
import {SHORTS_BUCKET} from '@/lib/permissions/video-shorts-contract';
import type {Locale} from '@/types';
type PublicShort={id:string;title:string;caption:string;video:string;cover:string};
export function ShortsBlock({locale}:{locale:Locale}){
 const [items,setItems]=useState<PublicShort[]>([]);
 useEffect(()=>{let active=true;const db=createClient() as unknown as SupabaseClient;async function load(){try{const {data,error}=await db.from('video_shorts').select('id,title,caption,video_path,cover_path').eq('status','published').eq('language',locale).lte('published_at',new Date().toISOString()).order('published_at',{ascending:false}).limit(12);if(error||!data)return;const rows=await Promise.all(data.map(async row=>{const [v,c]=await Promise.all([db.storage.from(SHORTS_BUCKET).createSignedUrl(row.video_path,600),db.storage.from(SHORTS_BUCKET).createSignedUrl(row.cover_path,600)]);return v.data?.signedUrl&&c.data?.signedUrl?{id:row.id,title:row.title,caption:row.caption,video:v.data.signedUrl,cover:c.data.signedUrl}:null;}));if(active)setItems(rows.filter((r):r is PublicShort=>r!==null));}catch{if(active)setItems([]);}}void load();return()=>{active=false;};},[locale]);
 if(!items.length)return null;
 return <section className="ct-home-section bg-white"><div className="container-wide py-7 lg:py-8"><h2 className="font-headline text-2xl font-bold tracking-[-0.025em] text-black sm:text-3xl">Shorts</h2><div className="mt-5 flex gap-4 overflow-x-auto pb-3">{items.map(short=><article key={short.id} className="w-[170px] shrink-0 sm:w-[190px] lg:w-[210px]"><video aria-label={short.title} src={short.video} poster={short.cover} controls playsInline preload="none" className="aspect-[9/16] w-full rounded-md bg-black object-cover"/><h3 className="mt-2 font-headline text-sm font-bold">{short.title}</h3>{short.caption&&<p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{short.caption}</p>}</article>)}</div></div></section>;
}
