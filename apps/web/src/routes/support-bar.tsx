// The bar of the support section, with the pages that the caller may use. It only chooses what
// to show: the API decides access.
import type { Ability } from '@hs-ssom/shared';
import { SectionBar, type SectionPage } from '../ui/section-bar.tsx';

export function SupportBar({ abilities }: { abilities: readonly Ability[] }) {
  const pages: SectionPage[] = [];
  if (abilities.includes('support.impersonate')) {
    pages.push({
      to: '/support',
      title: 'View as someone',
      line: 'See the site as a role or a person',
      exact: true,
    });
  }
  if (abilities.includes('architecture.view')) {
    pages.push({
      to: '/support/architecture',
      title: 'Architecture',
      line: 'How this site is built',
    });
  }
  return <SectionBar name="Support pages" pages={pages} />;
}
