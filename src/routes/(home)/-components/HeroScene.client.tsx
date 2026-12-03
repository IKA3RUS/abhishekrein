import {
  type RefObject,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  Circle,
  GradientTexture,
  GradientType,
  Plane,
  useFBO,
} from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { EffectComposer } from "@react-three/postprocessing";
import type { EffectComposer as Composer } from "postprocessing";
import * as THREE from "three";

import {
  Cloud,
  CloudBeams,
  Clouds,
  useCloudCut,
} from "@/components/effects/Clouds";
import { Dither } from "@/components/effects/Dither";

import { useBreakpointValue } from "@/hooks/useBreakpointValue";
import { useInView } from "@/hooks/useInView";
import { usePointer } from "@/hooks/usePointer";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { useViewportPosition } from "@/hooks/useViewportPosition";
import { useWorldBounds } from "@/hooks/useWorldBounds";
import { cn } from "@/lib/cn";

// Frame cap of the hero scene
const MAX_FPS = 60;

// Size in px of the blocks the Dither pass samples the scene in
const DITHER_BLOCK = 4;

// Raises the scene and fades it to white as the hero scrolls
function DiveRig({
  section,
  worldRef,
  whiteoutRef,
  coveredRef,
}: {
  section: RefObject<HTMLElement | null>;
  worldRef: RefObject<THREE.Group | null>;
  whiteoutRef: RefObject<HTMLDivElement | null>;
  // True while the whiteout covers the scene
  coveredRef: RefObject<boolean>;
}) {
  const reducedMotion = useReducedMotion();
  const progress = useRef(0);
  const sectionRect = useViewportPosition(section);

  useFrame((_, delta) => {
    const rect = sectionRect.current;
    if (!rect || !worldRef.current) return;

    const travel = Math.max(rect.height - window.innerHeight, 1);
    const target = THREE.MathUtils.clamp(-rect.top / travel, 0, 1);
    progress.current = THREE.MathUtils.damp(
      progress.current,
      target,
      // Follows the scroll closely
      16,
      Math.min(delta, 0.1),
    );

    const p = progress.current;
    const fall = reducedMotion ? 0 : THREE.MathUtils.smoothstep(p, 0, 1);
    worldRef.current.position.y = 2.5 * fall;

    const opacity = THREE.MathUtils.smoothstep(p, 0.55, 1);
    if (whiteoutRef.current)
      whiteoutRef.current.style.opacity = String(opacity);
    coveredRef.current = opacity > 0.999;
  }, -2);

  return null;
}

// Moves the camera with the pointer for parallax, keeping the z = 0 plane fixed
function CameraRig() {
  const reducedMotion = useReducedMotion();
  const pointer = usePointer();
  const eased = useRef(new THREE.Vector2());
  const velocity = useRef(new THREE.Vector2());
  const base = useRef<THREE.Vector3 | null>(null);

  // Runs before the clouds, which face this camera
  useFrame(({ camera }, delta) => {
    if (!(camera instanceof THREE.PerspectiveCamera)) return;
    base.current ??= camera.position.clone();

    // Critically damped spring. Lower stiffness feels heavier.
    // Pointer in -1 to 1 across the viewport, centred when it leaves
    const at = reducedMotion ? null : pointer.current;
    const goalX = at ? (at.x / window.innerWidth) * 2 - 1 : 0;
    const goalY = at ? 1 - (at.y / window.innerHeight) * 2 : 0;
    const step = Math.min(delta, 0.1);
    const p = eased.current;
    const v = velocity.current;
    v.x += ((goalX - p.x) * 2.2 ** 2 - 2 * 2.2 * v.x) * step;
    v.y += ((goalY - p.y) * 2.2 ** 2 - 2 * 2.2 * v.y) * step;
    p.addScaledVector(v, step);

    const x = p.x * 0.6;
    const y = p.y * 0.35;
    camera.position.set(base.current.x + x, base.current.y + y, base.current.z);
    camera.updateMatrixWorld();

    // Shears the frustum so the z = 0 plane stays put
    const distance = base.current.z;
    camera.updateProjectionMatrix();
    const m = camera.projectionMatrix.elements;
    m[8] = (-m[0] * x) / distance;
    m[9] = (-m[5] * y) / distance;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }, -1);

  return null;
}

function FloatingClouds({ sunPosition }: { sunPosition: THREE.Vector2 }) {
  const { unclampedWidth, height } = useWorldBounds();
  const cutRef = useCloudCut({ radius: 0.016 });
  const reducedMotion = useReducedMotion();

  // Quarter-size buffer of the cut-away cloud, for the beams
  const size = useThree((state) => state.size);
  const openings = useFBO(
    Math.max(1, Math.round(size.width / 4)),
    Math.max(1, Math.round(size.height / 4)),
    { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter },
  );

  const riseRef = useRef<THREE.Group>(null);
  const riseStart = useRef<number | null>(null);

  // Half-width of the cloud bank past the edges of the view
  const bankWidth = Math.max(11, unclampedWidth / 2 + 4);

  useFrame(({ clock }) => {
    if (!riseRef.current) return;
    const t = clock.elapsedTime;

    riseStart.current ??= t;
    // Intro rise
    const rise = Math.min((t - riseStart.current) / 2.4, 1);
    riseRef.current.position.y = -1.5 * Math.pow(1 - rise, 3);
  });

  return (
    <>
      <group ref={riseRef}>
        {/* Thin haze around the bank */}
        <Clouds cutRef={cutRef} turbulence={reducedMotion ? 0 : 0.5}>
          <group position-y={height * 0.1}>
            <Cloud
              seed={15}
              segments={24}
              // Deep on z for parallax
              bounds={[bankWidth, 0.8, 2.5]}
              volume={5}
              speed={0.1}
              opacity={0.3}
              fade={10}
              position={[0, -2.6, -1]}
              wind={reducedMotion ? 0 : 0.06}
            />
          </group>
        </Clouds>
        <Clouds
          cutRef={cutRef}
          gust={reducedMotion ? 0 : 0.6}
          turbulence={reducedMotion ? 0 : 0.5}
          openings={openings}
          cumulus
        >
          <group position-y={height * 0.1}>
            {/* Distant heads rising behind the bank */}
            <Cloud
              seed={21}
              segments={9}
              bounds={[12, 0.7, 1.5]}
              volume={2.6}
              speed={0.1}
              opacity={0.6}
              fade={3}
              position={[0, -2.3, -1]}
              wind={reducedMotion ? 0 : 0.06}
              even
            />
            <Cloud
              seed={47}
              segments={26}
              bounds={[bankWidth, 0.45, 1]}
              volume={3.6}
              speed={0.01}
              fade={3}
              position={[0, -3.5, -0.5]}
              wind={reducedMotion ? 0 : 0.04}
              even
            />
            {/* Fills the foot of the bank */}
            <Cloud
              seed={1}
              segments={22}
              bounds={[bankWidth, 0.35, 0.8]}
              volume={4.2}
              speed={0.01}
              opacity={0.95}
              fade={3}
              position={[0, -4.9, 0]}
              // Slower near the ground
              wind={reducedMotion ? 0 : 0.025}
              even
            />
          </group>
        </Clouds>
      </group>
      <CloudBeams
        openings={openings.texture}
        cutRef={cutRef}
        sunPosition={sunPosition}
        // Faint, long shafts
        length={0.7}
        strength={3}
      />
    </>
  );
}

// Fades the bottom of the hero to solid white under the clouds, dithered by the same pass.
// Lights are drawn blue so the Dither pass doesn't shade them like cloud.
// Continues below the frame.
function Horizon() {
  const { unclampedWidth, bottom, height } = useWorldBounds();
  const horizonHeight = height * 0.4;
  const groundDepth = height * 3;

  return (
    <>
      <Plane
        args={[unclampedWidth, groundDepth]}
        position={[0, bottom - groundDepth / 2, 0]}
        renderOrder={-1}
      >
        <meshBasicMaterial color="blue" transparent depthWrite={false} />
      </Plane>
      <Plane
        args={[unclampedWidth, horizonHeight]}
        position={[0, bottom + horizonHeight / 2, 0]}
        renderOrder={-1}
      >
        <meshBasicMaterial color="blue" transparent depthWrite={false}>
          <GradientTexture
            attach="alphaMap"
            stops={[0, 0.55, 1]}
            colors={["black", "gray", "white"]}
            size={256}
          />
        </meshBasicMaterial>
      </Plane>
    </>
  );
}

// Writes its screen position into sunPosition each frame
function Sun({ sunPosition }: { sunPosition: THREE.Vector2 }) {
  const { right, top } = useWorldBounds("7xl");
  const paddingX = useBreakpointValue({ base: 1, md: 1, xl: 1.5 });
  const paddingY = useBreakpointValue({ base: 2, md: 1.5, xl: 1.5 });

  const ref = useRef<THREE.Mesh>(null);
  const projected = useMemo(() => new THREE.Vector3(), []);

  useFrame(({ camera }) => {
    if (!ref.current) return;
    ref.current.getWorldPosition(projected).project(camera);
    sunPosition.set(projected.x * 0.5 + 0.5, projected.y * 0.5 + 0.5);
  });

  return (
    <Circle
      ref={ref}
      args={[0.5, 16]}
      position={[right - paddingX, top - paddingY, 0]}
    >
      <meshBasicMaterial color="blue" transparent depthWrite={false}>
        <GradientTexture
          attach="alphaMap"
          type={GradientType.Radial}
          stops={[0, 0.25, 1]}
          colors={["white", "gray", "black"]}
          size={100}
          width={100}
        />
      </meshBasicMaterial>
    </Circle>
  );
}

// Renders at up to MAX_FPS and pauses while hidden
function FrameDriver({
  running,
  paused,
}: {
  running: boolean;
  paused: () => boolean;
}) {
  const get = useThree((state) => state.get);

  // Time only advances on rendered frames
  useEffect(() => {
    const { clock } = get();
    clock.stop();
    clock.autoStart = false;
  }, [get]);

  useEffect(() => {
    if (!running) return;
    let frame = 0;
    let slot = -Infinity;
    let previous: number | null = null;

    const tick = (time: number) => {
      frame = requestAnimationFrame(tick);
      // Allows 1ms of rAF jitter
      if (time - slot < 1000 / MAX_FPS - 1) return;
      // Avoids drifting after a slow frame
      slot = Math.max(slot + 1000 / MAX_FPS, time - 1000 / MAX_FPS);

      const step = previous === null ? 0 : (time - previous) / 1000;
      previous = time;
      if (paused()) return;
      const { advance, clock } = get();
      // Caps the step after a stall
      advance(clock.elapsedTime + Math.min(step, 0.1));
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [running, paused, get]);

  return null;
}

// Renders the scene at one texel per DITHER_BLOCK. The Dither pass samples
// one texel per block, so the full-size output looks the same.
function BlockResolution({
  composerRef,
}: {
  composerRef: RefObject<Composer | null>;
}) {
  const size = useThree((state) => state.size);

  // Runs after the composer sizes its buffers to the canvas
  useEffect(() => {
    const composer = composerRef.current;
    if (!composer) return;
    const width = Math.max(1, Math.round(size.width / DITHER_BLOCK));
    const height = Math.max(1, Math.round(size.height / DITHER_BLOCK));
    composer.inputBuffer.setSize(width, height);
    composer.outputBuffer.setSize(width, height);
  }, [composerRef, size]);

  return null;
}

function OnReady({ onReady }: { onReady: () => void }) {
  useEffect(() => onReady(), [onReady]);
  return null;
}

function HeroScene({
  section,
  onShown,
}: {
  // Section whose scroll drives the descent
  section: RefObject<HTMLElement | null>;
  onShown?: () => void;
}) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const whiteoutRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<THREE.Group>(null);
  const coveredRef = useRef(false);
  const composerRef = useRef<Composer>(null);
  const sunPosition = useMemo(() => new THREE.Vector2(0.5, 1), []);
  const inView = useInView(wrapperRef);
  const [ready, setReady] = useState(false);
  const onReady = useCallback(() => setReady(true), []);

  // Pauses under the whiteout until the page scrolls back up
  const paused = useCallback(() => {
    if (!coveredRef.current) return false;
    const el = section.current;
    if (!el) return false;
    const rect = el.getBoundingClientRect();
    if (rect.height - window.innerHeight + rect.top > 0) {
      coveredRef.current = false;
      return false;
    }
    return true;
  }, [section]);

  // Report once the fade-in has finished. If the scene was ready before its
  // first paint there's no transition to wait for.
  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    const frame = requestAnimationFrame(() => {
      const fades = wrapperRef.current?.getAnimations() ?? [];
      Promise.all(fades.map((fade) => fade.finished))
        .then(() => !cancelled && onShown?.())
        .catch(() => {});
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
    };
  }, [ready, onShown]);

  return (
    <div
      ref={wrapperRef}
      className={cn(
        "absolute inset-0 opacity-0 transition-opacity duration-1600 ease-out",
        ready && "opacity-100",
      )}
    >
      <Canvas
        frameloop="never"
        dpr={1}
        gl={{ powerPreference: "high-performance", antialias: false }}
      >
        <FrameDriver running={inView} paused={paused} />
        <Suspense fallback={null}>
          <DiveRig
            section={section}
            worldRef={worldRef}
            whiteoutRef={whiteoutRef}
            coveredRef={coveredRef}
          />
          <CameraRig />
          <group ref={worldRef}>
            <Horizon />
            <FloatingClouds sunPosition={sunPosition} />
            <Sun sunPosition={sunPosition} />
          </group>
          <OnReady onReady={onReady} />
        </Suspense>
        <EffectComposer ref={composerRef} multisampling={0}>
          <Dither
            gridSize={1}
            pixelSizeRatio={DITHER_BLOCK}
            grayscaleOnly
            shade={1}
            shadeColor="#8f96e8"
            shadeFloor={0}
            shadeContrast={0}
          />
        </EffectComposer>
        <BlockResolution composerRef={composerRef} />
      </Canvas>
      <div
        ref={whiteoutRef}
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-white opacity-0"
      />
    </div>
  );
}

export default HeroScene;
