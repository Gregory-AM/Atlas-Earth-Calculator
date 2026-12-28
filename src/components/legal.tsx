/** The Privacy Policy and Terms of Service pages: plain-language text about what this site actually does. */
import type { ReactNode } from "react";
import { AppShell, ProfileButton, ThemeButton } from "./app-shell";

const UPDATED = "December 21, 2026";
const CONTACT = "https://gregoryam.com";

function H({ children }: { children: ReactNode }) {
  return <h2 className="mt-10 text-[17px] font-semibold tracking-[-0.02em] text-fg">{children}</h2>;
}
function P({ children }: { children: ReactNode }) {
  return <p className="mt-3 text-[14px] leading-[1.75] text-muted">{children}</p>;
}
function L({ children }: { children: ReactNode }) {
  return <ul className="mt-3 list-disc space-y-2 pl-5 text-[14px] leading-[1.7] text-muted marker:text-subtle">{children}</ul>;
}
const A = ({ href, children }: { href: string; children: ReactNode }) => (
  <a href={href} className="text-fg underline underline-offset-4 transition-colors hover:text-accent" {...(href.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
    {children}
  </a>
);

function Privacy() {
  return (
    <>
      <h1 className="text-[32px] font-semibold tracking-[-0.03em] text-fg">Privacy Policy</h1>
      <p className="mt-2 font-mono text-[11px] uppercase tracking-[0.14em] text-subtle">Last updated {UPDATED}</p>
      <P>
        This policy covers the Atlas Earth Calculator website (the calculator, Atlas Bucks planner, rates &amp; tiers and the parcel map) at atlasearthcalc.gregoryam.com. It is
        run by GregoryAM, an independent developer. The short version: there are no accounts, no ads and no analytics, and the site does not sell or share your information.
      </P>

      <H>What the site stores on your device</H>
      <P>
        Your numbers and settings stay in your browser's own storage and are not sent to me. That includes the values you enter in the calculators, your light or dark theme,
        where you left the map, whether you dismissed the map notice, and the last Atlas Earth player you looked up. The site also keeps a copy of its own files so it can load
        quickly and work offline. You can remove all of it at any time by clearing this site's data in your browser settings.
      </P>

      <H>What I receive when you visit</H>
      <P>
        The site is hosted on Cloudflare. As with any website, Cloudflare handles your IP address and basic request details (such as the page or map tile you asked for, your
        browser type and the time) to deliver the site and protect it from abuse, and may keep standard server logs. I do not use that information to identify you, and I do
        not run my own tracking, advertising or analytics tools.
      </P>

      <H>The parcel map</H>
      <L>
        <li>
          The map shows parcel and owner information that Atlas Earth already makes public in its own map and player profiles: where parcels are, their rarity, and the owner's
          public name, picture and parcel totals. Where a player has no public name, none is shown.
        </li>
        <li>
          My servers read this public information from Atlas Earth and store a copy so the map loads quickly. Nothing about you, as a visitor, is sent to Atlas Earth when you use
          the map.
        </li>
        <li>
          If you are a player and want your public name or picture removed from the map, <A href={CONTACT}>contact me</A> and I will remove it.
        </li>
        <li>"Show my location" uses your browser's location permission only to centre the map on you. Your position is not sent to or stored by me.</li>
      </L>

      <H>Third parties your browser contacts</H>
      <P>Loading the site means your browser connects to these services, which see your IP address and receive their own request details:</P>
      <L>
        <li>
          <strong className="font-medium text-fg">Google Fonts</strong> supplies the site's typefaces.
        </li>
        <li>
          <strong className="font-medium text-fg">OpenStreetMap</strong> supplies the street map behind the parcels. The place search on the map sends what you type to the
          OpenStreetMap Nominatim service to find it.
        </li>
        <li>
          <strong className="font-medium text-fg">Atlas Earth's image servers</strong> supply player pictures shown on parcel details.
        </li>
        <li>
          <strong className="font-medium text-fg">Ko-fi</strong> is contacted only if you choose the support link.
        </li>
      </L>
      <P>Each of these has its own privacy policy, and I do not control what they do with that information.</P>

      <H>Cookies</H>
      <P>The site does not set advertising or tracking cookies. It uses browser storage only as described above.</P>

      <H>Children</H>
      <P>The site is not directed at children under 13, and I do not knowingly collect personal information from them.</P>

      <H>Your choices</H>
      <P>
        Because I hold no account or profile about you, there is little to access or delete. You can clear your browser data at any time, and you can ask me to remove a
        public player name or picture from the map. If you have a question about this policy, <A href={CONTACT}>contact me</A>.
      </P>

      <H>Changes</H>
      <P>If I change how the site handles information, I will update this page and its date.</P>
    </>
  );
}

function Terms() {
  return (
    <>
      <h1 className="text-[32px] font-semibold tracking-[-0.03em] text-fg">Terms of Service</h1>
      <p className="mt-2 font-mono text-[11px] uppercase tracking-[0.14em] text-subtle">Last updated {UPDATED}</p>
      <P>
        These terms apply to your use of the Atlas Earth Calculator website, including the calculator, Atlas Bucks planner, rates &amp; tiers and the parcel map. By using the site you
        agree to them. If you do not agree, please do not use the site.
      </P>

      <H>An independent fan tool</H>
      <P>
        This site is unofficial. It is not made, endorsed or sponsored by Atlas Reality, Inc. or Atlas Earth. "Atlas Earth", its game names and its artwork belong to their owners
        and are used here only to describe what the tools work with.
      </P>

      <H>Estimates and map data are not guarantees</H>
      <L>
        <li>The calculators give estimates from published rates and the numbers you enter. In-game amounts may differ.</li>
        <li>
          Map data is a copy of information Atlas Earth makes public, and it can be delayed (parcels by up to about an hour, owner totals by up to about a day), incomplete or wrong.
          A place that has never been viewed may take a moment to appear.
        </li>
        <li>Do not rely on the site for financial, purchasing or investment decisions. It is for information and enjoyment only.</li>
      </L>

      <H>Using the site</H>
      <P>You agree not to:</P>
      <L>
        <li>copy the map's data in bulk, scrape it, or send automated requests that load or slow the site;</li>
        <li>try to get around the site's limits, access private areas, or interfere with how it or its hosting works;</li>
        <li>use the site to harass anyone, or for anything unlawful; or</li>
        <li>present the site, or information from it, as official Atlas Earth material.</li>
      </L>
      <P>I may limit or block access to protect the site, with or without notice.</P>

      <H>Availability</H>
      <P>The site is provided free and as a hobby project. It may change, stop working or be taken down at any time.</P>

      <H>Ownership</H>
      <P>
        The site's design and code belong to its developer. You may use the site for your own personal use. Parcel and player information shown on the map comes from Atlas Earth and
        belongs to it and its players.
      </P>

      <H>Third-party services and links</H>
      <P>The site relies on and links to services run by others (such as OpenStreetMap, Google Fonts and Ko-fi). I am not responsible for them or for what they do.</P>

      <H>No warranty</H>
      <P>
        The site is provided "as is" and "as available", without warranties of any kind, whether express or implied, including accuracy, reliability, availability and fitness for a
        particular purpose.
      </P>

      <H>Limit of liability</H>
      <P>
        To the fullest extent the law allows, the developer is not liable for any indirect, incidental or consequential loss, or for any loss arising from your use of, or inability to
        use, the site or its data. Nothing in these terms limits liability that cannot be limited by law.
      </P>

      <H>Changes and contact</H>
      <P>
        I may update these terms, and the date above will change when I do. Continued use after a change means you accept it. For questions, <A href={CONTACT}>contact me</A>. See also
        my <A href="/privacy/">Privacy Policy</A>.
      </P>
    </>
  );
}

export function LegalPage({ kind, dark, onToggleTheme }: { kind: "privacy" | "terms"; dark: boolean; onToggleTheme: () => void }) {
  return (
    <AppShell page="legal" dark={dark} onToggleTheme={onToggleTheme}>
      <main className="hp-wrap max-w-[760px] pb-16 pt-6 sm:pt-14">
        <div className="mb-2 flex justify-end gap-2">
          <ProfileButton />
          <ThemeButton dark={dark} onToggleTheme={onToggleTheme} className="lg:hidden" />
        </div>
        {kind === "privacy" ? <Privacy /> : <Terms />}
      </main>
    </AppShell>
  );
}
