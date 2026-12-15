// The sales landing page (/lp/). Sections follow docs/04-landing-page.md; copy lives in
// content/landing.json.
import { Corner, JourneyBar, MobileBuyBar } from './chrome/Chrome'
import { PageDivider } from './chrome/PageDivider'
import { CommercialPrivacy } from './CommercialPrivacy'
import { useOffer } from './oferta'
import { Roadmap } from './sections/AtlasAndRoadmap'
import { ExitIntent, Faq, Finale, Footer } from './sections/Closing'
import { Game } from './sections/Game'
import { Hero } from './sections/Hero'
import { Mechanism } from './sections/Mechanism'
import { Vsl } from './sections/Vsl'
import { AtlasMuseum, ConnectedProduct, EmotionalBridge, FounderInterlude, GuidedJourneys, ImpactMetrics, PersonalStudy, TempleExperience } from './sections/PremiumExperience'
import { PremiumOffer } from './sections/PremiumOffer'

export function Landing() {
  // Re-render on the audience choice: links to the app carry it, and the pain section is rebuilt.
  // Re-render when the Founder count changes: prices, links and the offer follow it.
  useOffer()
  return (
    <>
      <JourneyBar />
      <Corner />
      <main>
        <Hero />
        <ImpactMetrics />
        <PageDivider color="#eee0cf" />
        <Vsl />
        <PageDivider color="#222231" />
        <EmotionalBridge />
        <Mechanism />
        <Game />
        <ConnectedProduct />
        <PageDivider color="#171823" />
        <AtlasMuseum />
        <TempleExperience />
        <GuidedJourneys />
        <PageDivider color="#e9d9c7" />
        <PersonalStudy />
        <PageDivider color="#222231" />
        <FounderInterlude />
        <PremiumOffer />
        <Roadmap />
        <Faq />
        <PageDivider color="#f6eee6" />
        <Finale />
      </main>
      <Footer privacy={<CommercialPrivacy />} />
      <MobileBuyBar />
      <ExitIntent />
    </>
  )
}
