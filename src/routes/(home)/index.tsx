import { createFileRoute } from "@tanstack/react-router";

import { EmailButton } from "@/components/composites/EmailButton";

import { Footer } from "@/components/layout/Footer";
import { Header, HeaderAction, HeaderLogo } from "@/components/layout/Header";

// Not the Clouds index, which pulls in three
import { CLOUD_URL, CUMULUS_URL } from "@/components/effects/Clouds/utils";

import { useOverscrollColor } from "@/hooks/useOverscrollColor";

import { Hero } from "./-components/Hero";
import { Work } from "./-components/Work";

export const Route = createFileRoute("/(home)/")({
  // Clouds' textures, fetched with the page rather than after hydration; the
  // preloader holds until the clouds show. crossOrigin matches three's loader.
  head: () => ({
    links: [CUMULUS_URL, CLOUD_URL].map((href) => ({
      rel: "preload",
      as: "image",
      href,
      crossOrigin: "anonymous",
    })),
  }),
  component: App,
});

function App() {
  useOverscrollColor({
    top: "var(--color-violet-7)",
    bottom: "var(--color-black)",
  });

  return (
    <>
      <Header initial="collapsed">
        <HeaderLogo />
        <HeaderAction>
          <EmailButton />
        </HeaderAction>
      </Header>
      {/* --hero-scroll sets the extra scroll length of the hero */}
      <div className="pb-28 [--hero-scroll:80dvh]">
        <Hero />
        <Work />
      </div>
      <Footer />
    </>
  );
}
