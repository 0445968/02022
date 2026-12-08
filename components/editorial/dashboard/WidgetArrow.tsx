import Link from 'next/link';
import {ChevronRight} from '@/components/icons/solar-icons';
export function WidgetArrow({href,label}:{href:string;label:string}){
 return <Link href={href} title={label} aria-label={label} className="ct-widget-heading inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[9px] hover:bg-surface-muted focus-visible:ring-2 focus-visible:ring-ring"><ChevronRight size={19} strokeWidth={2} aria-hidden/></Link>;
}
