import {BRAND_NAME,BRAND_LOGO,BRAND_LOGO_WIDTH,BRAND_LOGO_HEIGHT} from '@/lib/brand';
import Image from 'next/image';
import Link from 'next/link';

import {
  localizedPath,
} from '@/lib/i18n/config';

import type {
  Locale,
} from '@/types';

interface MastheadProps {
  locale: Locale;
  compact?: boolean;
  publicHeader?: boolean;
  dark?: boolean;
}

export function Masthead({
  locale,
  compact = false,
  publicHeader = false,
  dark = false,
}: MastheadProps) {
  return (
    <Link
      href={localizedPath(
        locale,
        '/'
      )}
      className="
        inline-flex
        max-w-full
        items-center
        transition-opacity
        hover:opacity-80
        focus-visible:outline-none
        focus-visible:ring-2
        focus-visible:ring-ring
      "
      aria-label={publicHeader?'Clear Talks News':BRAND_NAME}
    >
      {publicHeader ? <>{dark&&<svg aria-hidden="true" width="0" height="0" className="absolute pointer-events-none"><defs><filter id="ct-footer-mark-white" colorInterpolationFilters="sRGB"><feColorMatrix type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 1 0" result="original"/><feColorMatrix in="original" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 -12 1 0" result="white"/><feComposite in="white" in2="original" operator="in" result="whiteOpaque"/><feMerge><feMergeNode in="original"/><feMergeNode in="whiteOpaque"/></feMerge><feComponentTransfer><feFuncR type="linear" slope="0.88" intercept="0.12"/><feFuncG type="linear" slope="0.88" intercept="0.12"/><feFuncB type="linear" slope="0.88" intercept="0.12"/></feComponentTransfer></filter></defs></svg>}<Image src="/images/CT-Masthead-Blue-Mark.png" style={dark?{filter:"url(#ct-footer-mark-white)"}:undefined} alt="" width={144} height={61} unoptimized priority className="h-3 w-auto shrink-0 object-contain sm:h-5 lg:h-6"/><span className={`whitespace-nowrap text-[12px] ml-1.5 font-bold uppercase leading-none tracking-[-0.025em] sm:ml-2 sm:text-[20px] lg:text-[25px] ${dark?'text-white':'text-black'}`} style={{fontFamily:"var(--font-masthead), sans-serif"}}>CLEAR TALKS NEWS</span></> : <Image
        src={BRAND_LOGO} unoptimized
        alt={BRAND_NAME}
        width={BRAND_LOGO_WIDTH} height={BRAND_LOGO_HEIGHT}
        priority
        className={
          compact
  ? 'h-auto max-h-6 w-auto max-w-full object-contain'
  : 'h-12 w-auto object-contain sm:h-14'
        }
      />}
    </Link>
  );
}