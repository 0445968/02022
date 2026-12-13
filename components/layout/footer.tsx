import {Masthead} from '@/components/layout/masthead';
import {BRAND_NAME} from '@/lib/brand';
import Link from 'next/link';
import { localizedPath } from '@/lib/i18n/config';
import type { Dictionary } from '@/lib/i18n/dictionaries';
import type { Locale } from '@/types';

interface FooterProps {
  dict: Dictionary;
  locale: Locale;
}

export function Footer({ dict, locale }: FooterProps) {
  const sections = [
    { label: dict.nav.sanAndres, href: localizedPath(locale, '/san-andres') },
    { label: dict.nav.oldProvidence, href: localizedPath(locale, '/old-providence') },
    { label: dict.nav.saintCatalina, href: localizedPath(locale, '/saint-catalina') },
    { label: dict.nav.raizal, href: localizedPath(locale, '/raizal') },
  ];

  const topics = [
    dict.nav.environment, dict.nav.politics, dict.nav.business, dict.nav.sports,
    dict.nav.health, dict.nav.culture, dict.nav.religion, dict.nav.music,
  ];

  const editorial = [
    dict.footer.masthead, dict.footer.ethics, dict.footer.newsletter, dict.footer.advertising,
  ];

  return (
    <footer className="mt-auto bg-black text-white">
      <div className="container-wide py-10">
        <div className="grid grid-cols-2 gap-x-8 gap-y-10 md:grid-cols-4 lg:grid-cols-[minmax(0,2.7fr)_repeat(4,minmax(0,1fr))] lg:gap-x-10 xl:gap-x-14">
          {/* Brand */}
          <div className="col-span-2 md:col-span-4 lg:col-span-1 lg:pr-16 xl:pr-32">
            <Masthead locale={locale} publicHeader dark/>
            <p className="mt-2 max-w-xs text-sm leading-relaxed text-white/65">
              {dict.footer.aboutDesc}
            </p>
            <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-[#7CB4FF]">
              {dict.footer.raizalVoice}
            </p>
          </div>

          {/* Sections */}
          <div>
            <h2 className="text-[0.6875rem] font-bold uppercase tracking-[0.14em] text-white">
              {dict.footer.sections}
            </h2>
            <ul className="mt-3 space-y-2">
              {sections.map((s) => (
                <li key={s.href}>
                  <Link
                    href={s.href}
                    className="text-sm text-white/85 transition-colors hover:text-[#7CB4FF] focus-visible:outline-none focus-visible:underline"
                  >
                    {s.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Topics */}
          <div>
            <h2 className="text-[0.6875rem] font-bold uppercase tracking-[0.14em] text-white">
              {dict.nav.news}
            </h2>
            <ul className="mt-3 space-y-2">
              {topics.map((t) => (
                <li key={t}>
                  <span className="text-sm text-white/65">{t}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Editorial */}
          <div>
            <h2 className="text-[0.6875rem] font-bold uppercase tracking-[0.14em] text-white">
              {dict.footer.editorial}
            </h2>
            <ul className="mt-3 space-y-2">
              {editorial.map((t) => (
                <li key={t}>
                  <span className="text-sm text-white/65">{t}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Contact / legal */}
          <div>
            <h2 className="text-[0.6875rem] font-bold uppercase tracking-[0.14em] text-white">
              {dict.footer.contact}
            </h2>
            <ul className="mt-3 space-y-2">
              <li><span className="text-sm text-white/65">{dict.footer.privacy}</span></li>
              <li><span className="text-sm text-white/65">{dict.footer.terms}</span></li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-3 border-t border-white/20 pt-6 sm:flex-row sm:items-center">
          <p className="text-xs text-white/65">
            © {new Date().getFullYear()} {BRAND_NAME}. {dict.footer.rights} · <a href="/credits/solar-icons.txt" className="hover:underline">{locale==='es'?'Iconos: 480 Design':'Icons: 480 Design'}</a>
          </p>
          <p className="text-xs text-white/65">
            San Andrés · Old Providence · Saint Catalina
          </p>
        </div>
      </div>
    </footer>
  );
}

// Shared compact footer for the public command panel. Social destinations and legal
// policies are not configured yet; do not invent external links or policy routes.
export function CommandFooter({dict,locale}:FooterProps){return <div className="py-3 text-xs text-muted-foreground"><div className="flex flex-wrap items-center justify-between gap-3"><div className="flex flex-wrap items-center gap-3"><span className="font-semibold">{locale==='es'?'Redes sociales':'Social media'}</span><span>Facebook</span><span>Instagram</span><span>YouTube</span><span>X</span></div><div className="flex flex-wrap gap-3"><span>{dict.footer.privacy}</span><span>{dict.footer.terms}</span><a href="/credits/solar-icons.txt" className="hover:underline">{locale==='es'?'Créditos':'Credits'}</a></div></div><p className="mt-2">© {new Date().getFullYear()} {BRAND_NAME}. {dict.footer.rights}</p></div>;}
