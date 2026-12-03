import { Suspense, lazy, useCallback, useRef, useState } from "react";

import { ClientOnly } from "@tanstack/react-router";

import {
  easeInOut,
  motion,
  useMotionTemplate,
  useMotionValueEvent,
  useScroll,
  useTransform,
} from "motion/react";

import { EmailButton } from "@/components/composites/EmailButton";

import { AnimatedTypographyBeams } from "@/components/effects/AnimatedTypographyBeams";
import { CloudWash } from "@/components/effects/CloudWash";

import { useReducedMotion } from "@/hooks/useReducedMotion";

import AscentFallIka3rusMicrographic from "@/assets/home/ascent-fall-ika3rus.svg?react";

const HeroScene = lazy(() => import("./HeroScene.client"));
const HeroFront = lazy(() =>
  import("./HeroScene.client").then((module) => ({
    default: module.HeroFront,
  })),
);

function Hero() {
  const [sceneShown, setSceneShown] = useState(false);
  const onSceneShown = useCallback(() => setSceneShown(true), []);
  const sectionRef = useRef<HTMLElement>(null);

  const reducedMotion = useReducedMotion();

  // Progress through the scroll for which the scene is pinned
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start start", "end end"],
  });
  // The clouds do the covering, and white closes over them and the background
  // together. Reduced motion has no rising clouds so it fades from the start.
  const whiteness = useTransform(
    scrollYProgress,
    reducedMotion ? [0, 0.625] : [0.38, 0.75],
    [0, 100],
    { ease: easeInOut },
  );
  const backgroundColor = useMotionTemplate`color-mix(in oklab, var(--color-violet-7), var(--color-white) ${whiteness}%)`;
  const veil = useTransform(
    scrollYProgress,
    reducedMotion ? [0.55, 1] : [0.38, 0.75],
    [0, 1],
    { ease: easeInOut },
  );

  // Switches the header to its light logo once the sky behind it is mostly
  // white, from the cloud fill or the reduced motion fade
  const [light, setLight] = useState(false);
  useMotionValueEvent(scrollYProgress, "change", (value) =>
    setLight(value > 0.37),
  );

  // Takes the content out of reach once white has closed over it
  const contentVisibility = useTransform(veil, (value) =>
    reducedMotion || value < 0.95 ? "visible" : "hidden",
  );
  const whiteVeil = (
    <motion.div
      aria-hidden
      style={{ opacity: veil }}
      className="pointer-events-none absolute inset-0 bg-white"
    />
  );

  return (
    <motion.section
      ref={sectionRef}
      style={{ backgroundColor }}
      data-section-luminosity={light ? "light" : "dark"}
      // Holds the preloader until the clouds have faded in
      data-preloader-hold={sceneShown ? undefined : ""}
      // Scrolls for an extra --hero-scroll with the scene pinned
      className="relative h-[calc(100dvh+var(--hero-scroll))] w-full bg-violet-7"
    >
      <div className="sticky top-0 h-dvh w-full overflow-hidden">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[24%] bg-linear-to-b from-white/0 via-white via-30% to-white"
        />
        <ClientOnly fallback={null}>
          <Suspense fallback={null}>
            <HeroScene progress={scrollYProgress} onShown={onSceneShown} />
          </Suspense>
        </ClientOnly>
        {/* Reduced motion has no clouds in front, so the content stays clear */}
        {reducedMotion && whiteVeil}
      </div>
      {/* Scrolls with the page, between the two cloud layers */}
      <motion.div
        style={{ visibility: contentVisibility }}
        className="absolute inset-x-0 top-0 isolate flex h-dvh flex-col items-center justify-center"
      >
        <CloudWash className="w-full">
          <AnimatedTypographyBeams className="relative flex w-full flex-col items-center justify-center overflow-x-clip md:flex-row">
            <span className="z-1 translate-y-1/3 typography-display-4 text-neutral-11 transition-[font-size] md:-translate-y-1/2 xl:typography-display-3">
              abhishek
            </span>
            <span className="z-1 bg-violet-3/0 typography-display-4 text-neutral-11 xl:typography-display-3">
              rein
            </span>
          </AnimatedTypographyBeams>
        </CloudWash>
        <div className="z-1 flex flex-col gap-0 typography-text-2 text-neutral-11 transition-[margin-left,gap] md:-ml-34 md:gap-4 md:typography-text-1">
          <div className="relative z-1 w-full">
            <p>creates human-centered eye candy</p>
            <p className="flex">
              <span className="inline-flex grow">with</span>
              <span>structured thinking</span>
            </p>
            <p className="flex">
              <span className="inline-flex grow">for multi-dimensional</span>
              <span>problems.</span>
            </p>
          </div>
          <span className="">アビシェク レイン</span>
          <EmailButton className="mt-8 md:mt-2" />
        </div>
      </motion.div>
      {!reducedMotion && (
        <div className="pointer-events-none absolute inset-0">
          <div className="sticky top-0 h-dvh w-full overflow-hidden">
            <ClientOnly fallback={null}>
              <Suspense fallback={null}>
                <HeroFront progress={scrollYProgress} />
              </Suspense>
            </ClientOnly>
            {whiteVeil}
          </div>
        </div>
      )}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-dvh">
        <AscentFallIka3rusMicrographic className="absolute right-4 bottom-4 z-1" />
      </div>
    </motion.section>
  );
}

export { Hero };
