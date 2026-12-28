// What the text is, where the links go, and which Bible site they open.
import { AboutProgress } from '../progress/pieces.tsx';
import type { BibleSite } from './bible.ts';

export function About({ site, onSite }: { site: BibleSite; onSite: (site: BibleSite) => void }) {
  return (
    <div className="ir-about">
      <section>
        <h2>About this text</h2>
        <p>
          Irenaeus of Lyons wrote <cite>Against Heresies</cite> about 180, in the late 2nd century.
          It is an early Christian writing, not Scripture.
        </p>
        <p>
          English by Alexander Roberts and William Rambaut, <cite>Ante-Nicene Fathers</cite>, volume
          1 (1885), public domain. The <strong>bold</strong> is ours. Numbered notes and Bible
          references (✝) are the edition’s. The short chapter subtitles are ours; the edition’s own
          heading stands above each chapter.
        </p>
      </section>
      <section>
        <h2>About the links</h2>
        <p>
          Bible links open the King James Version on another site. Books outside it open where the
          Bible site can find them.
        </p>
        <p>“From class study” quotes HS-SSOM student study notes.</p>
        <label className="ir-bible-site">
          Open Bible links in{' '}
          <select value={site} onChange={(event) => onSite(event.target.value as BibleSite)}>
            <option value="gateway">Bible Gateway</option>
            <option value="youversion">YouVersion</option>
          </select>
        </label>
      </section>
      <AboutProgress />
    </div>
  );
}
