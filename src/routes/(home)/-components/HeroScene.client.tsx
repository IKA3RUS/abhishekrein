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
import type { MotionValue } from "motion/react";
import type { EffectComposer as Composer } from "postprocessing";
import * as THREE from "three";

import {
  Cloud,
  CloudBeams,
  Clouds,
  useCloudCut,
} from "@/components/effects/Clouds";
import { DitherEffect } from "@/components/effects/Dither";

import { useBreakpointValue } from "@/hooks/useBreakpointValue";
import { useInView } from "@/hooks/useInView";
import { usePointer } from "@/hooks/usePointer";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { useWorldBounds } from "@/hooks/useWorldBounds";
import { cn } from "@/lib/cn";

// Frame cap of the hero scene
const MAX_FPS = 60;

// Size in px of the blocks the Dither pass samples the scene in
const DITHER_BLOCK = 4;

type ScrollProps = {
  // Progress through the pinned scroll of the hero
  progress: MotionValue<number>;
};

// Raises its children as the hero scrolls
function Climb({
  progress,
  from,
  to,
  z = 0,
  children,
}: ScrollProps & {
  from: number;
  to: number;
  z?: number;
  children: React.ReactNode;
}) {
  const ref = useRef<THREE.Group>(null);
  const reducedMotion = useReducedMotion();

  useFrame(() => {
    if (!ref.current) return;
    const p = reducedMotion ? 0 : progress.get();
    // Done by 0.75, and starts quickly to stay ahead of the Work section
    const climbed = 1 - Math.pow(1 - Math.min(p / 0.75, 1), 1.3);
    ref.current.position.y = THREE.MathUtils.lerp(from, to, climbed);
  });

  return (
    <group ref={ref} position={[0, from, z]}>
      {children}
    </group>
  );
}

// Follows the pointer, shared so the cameras of both layers move together
const pan = new THREE.Vector2();

// Springs `pan` towards the pointer
function PanSpring() {
  const reducedMotion = useReducedMotion();
  const pointer = usePointer();
  const velocity = useRef(new THREE.Vector2());

  useFrame((_, delta) => {
    // Critically damped spring. Lower stiffness feels heavier.
    // Pointer in -1 to 1 across the viewport, centred when it leaves
    const at = reducedMotion ? null : pointer.current;
    const goalX = at ? (at.x / window.innerWidth) * 2 - 1 : 0;
    const goalY = at ? 1 - (at.y / window.innerHeight) * 2 : 0;
    const step = Math.min(delta, 0.1);
    const v = velocity.current;
    v.x += ((goalX - pan.x) * 2.2 ** 2 - 2 * 2.2 * v.x) * step;
    v.y += ((goalY - pan.y) * 2.2 ** 2 - 2 * 2.2 * v.y) * step;
    pan.addScaledVector(v, step);
  }, -2);

  return null;
}

// Moves the camera by `pan` for parallax, keeping the z = 0 plane fixed
function CameraRig() {
  const base = useRef<THREE.Vector3 | null>(null);

  // Runs before the clouds, which face this camera
  useFrame(({ camera }) => {
    if (!(camera instanceof THREE.PerspectiveCamera)) return;
    base.current ??= camera.position.clone();

    const x = pan.x * 0.6;
    const y = pan.y * 0.35;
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

// The cloud bank: thin haze around three runs of cumulus
function CloudBank({
  cutRef,
  openings,
  seed = 0,
  order,
}: {
  cutRef: ReturnType<typeof useCloudCut>;
  openings?: THREE.WebGLRenderTarget;
  // Offsets the layout, so copies don't repeat each other
  seed?: number;
  order?: number;
}) {
  const { unclampedWidth, height } = useWorldBounds();
  const reducedMotion = useReducedMotion();

  // Half-width of the cloud bank past the edges of the view
  const bankWidth = Math.max(11, unclampedWidth / 2 + 4);

  return (
    <>
      {/* Thin haze around the bank */}
      <Clouds
        cutRef={cutRef}
        turbulence={reducedMotion ? 0 : 0.5}
        order={order}
      >
        <group position-y={height * 0.1}>
          <Cloud
            seed={seed + 15}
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
        order={order}
        cumulus
      >
        <group position-y={height * 0.1}>
          {/* Distant heads rising behind the bank */}
          <Cloud
            seed={seed + 21}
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
            seed={seed + 600}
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
            seed={seed + 1000}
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
    </>
  );
}

// A copy of the bank that climbs from below the view
function RisingBank({
  seed,
  cutRef,
  ...climb
}: Omit<React.ComponentProps<typeof Climb>, "children"> & {
  seed: number;
  cutRef: ReturnType<typeof useCloudCut>;
}) {
  return (
    <Climb {...climb}>
      <Horizon order={1} />
      <CloudBank cutRef={cutRef} seed={seed} order={2} />
      {/* Washes the bank out to white from just under its ridge, as the Dither
      pass only fades the foot of the view, which the bank climbs away from */}
      <Horizon order={3} top={0.43} fade={0.35} stop={0.4} color="#b3b3b3" />
    </Climb>
  );
}

function FloatingClouds({
  sunPosition,
  progress,
}: ScrollProps & { sunPosition: THREE.Vector2 }) {
  const reducedMotion = useReducedMotion();
  const cutRef = useCloudCut({ radius: 0.016 });

  // Quarter-size buffer of the cut-away cloud, for the beams
  const size = useThree((state) => state.size);
  const openings = useFBO(
    Math.max(1, Math.round(size.width / 4)),
    Math.max(1, Math.round(size.height / 4)),
    { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter },
  );

  const riseRef = useRef<THREE.Group>(null);
  const riseStart = useRef<number | null>(null);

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
      <Climb progress={progress} from={0} to={6.5}>
        <Horizon />
        <group ref={riseRef}>
          <CloudBank cutRef={cutRef} openings={openings} />
        </group>
      </Climb>
      <CloudBeams
        openings={openings.texture}
        cutRef={cutRef}
        sunPosition={sunPosition}
        // Faint, long shafts
        length={0.7}
        strength={3}
      />
      {!reducedMotion && (
        <RisingBank
          progress={progress}
          from={-6.3}
          to={7.7}
          seed={100}
          cutRef={cutRef}
        />
      )}
    </>
  );
}

// Fades the bottom of the hero to solid white under the clouds, dithered by the same pass.
// Lights are drawn blue so the Dither pass doesn't shade them like cloud.
// Continues below the frame.
function Horizon({
  order = -1,
  top = 0.4,
  fade = 0.4,
  stop = 0.55,
  color = "gray",
}: {
  order?: number;
  // Height of the top edge above the foot of the view, and of the gradient
  // below it, as fractions of the view height
  top?: number;
  fade?: number;
  // Middle stop of the gradient
  stop?: number;
  color?: string;
}) {
  const { unclampedWidth, bottom, height } = useWorldBounds();
  const fadeHeight = height * fade;
  const fadeBottom = bottom + height * top - fadeHeight;
  const groundDepth = height * 3;

  return (
    <>
      <Plane
        args={[unclampedWidth, groundDepth]}
        position={[0, fadeBottom - groundDepth / 2, 0]}
        renderOrder={order}
      >
        <meshBasicMaterial color="blue" transparent depthWrite={false} />
      </Plane>
      <Plane
        args={[unclampedWidth, fadeHeight]}
        position={[0, fadeBottom + fadeHeight / 2, 0]}
        renderOrder={order}
      >
        <meshBasicMaterial color="blue" transparent depthWrite={false}>
          <GradientTexture
            attach="alphaMap"
            stops={[0, stop, 1]}
            colors={["black", color, "white"]}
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
      // Stays behind the resting bank as it climbs past
      renderOrder={-1}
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

// The Dither pass over the clouds. Their shading lightens and softens as they
// climb, so the puffs melt together.
function CloudDither({
  progress,
  overlay,
}: ScrollProps & { overlay: boolean }) {
  const reducedMotion = useReducedMotion();
  // Built here, as the wrapped <Dither> can't hand out the effect
  const [effect] = useState(
    () =>
      new DitherEffect({
        gridSize: 1,
        pixelSizeRatio: DITHER_BLOCK,
        grayscaleOnly: true,
        shade: 1,
        shadeColor: "#8f96e8",
        shadeFloor: 0,
        shadeContrast: 0,
        // The overlay's dots would darken the content under them
        shadow: overlay ? 0 : 1,
      }),
  );
  useEffect(() => () => effect.dispose(), [effect]);

  useFrame(() => {
    const t = reducedMotion
      ? 0
      : THREE.MathUtils.smoothstep(progress.get(), 0, 0.2);
    effect.setModelling(1 - 0.5 * t, 28 * t);
  });

  return <primitive object={effect} />;
}

// A canvas of cloud, drawn through the Dither pass and capped at MAX_FPS
function DitheredCanvas({
  progress,
  paused,
  onReady,
  overlay = false,
  children,
}: ScrollProps & {
  // Checked before each frame while the canvas is in view
  paused: () => boolean;
  onReady?: () => void;
  // Drawn over the hero content, which it lets clicks through to
  overlay?: boolean;
  children: React.ReactNode;
}) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<Composer>(null);
  const inView = useInView(wrapperRef);
  const [ready, setReady] = useState(false);
  const handleReady = useCallback(() => setReady(true), []);

  // Report once the fade-in has finished. If the scene was ready before its
  // first paint there's no transition to wait for.
  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    const frame = requestAnimationFrame(() => {
      const fades = wrapperRef.current?.getAnimations() ?? [];
      Promise.all(fades.map((fade) => fade.finished))
        .then(() => !cancelled && onReady?.())
        .catch(() => {});
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
    };
  }, [ready, onReady]);

  return (
    <div
      ref={wrapperRef}
      className={cn(
        "absolute inset-0 opacity-0 transition-opacity duration-1600 ease-out",
        ready && "opacity-100",
        overlay && "pointer-events-none",
      )}
    >
      <Canvas
        frameloop="never"
        dpr={1}
        gl={{ powerPreference: "high-performance", antialias: false }}
        // Takes the wrapper's pointer events, so an overlay can pass them on
        style={{ pointerEvents: "inherit" }}
      >
        <FrameDriver running={inView} paused={paused} />
        <Suspense fallback={null}>
          {children}
          <OnReady onReady={handleReady} />
        </Suspense>
        <EffectComposer ref={composerRef} multisampling={0}>
          <CloudDither progress={progress} overlay={overlay} />
        </EffectComposer>
        <BlockResolution composerRef={composerRef} />
      </Canvas>
    </div>
  );
}

/** The sky behind the hero content */
function HeroScene({
  progress,
  onShown,
}: ScrollProps & { onShown?: () => void }) {
  const sunPosition = useMemo(() => new THREE.Vector2(0.5, 1), []);
  // The hero is white by the end of the pinned scroll
  const paused = useCallback(() => progress.get() === 1, [progress]);

  return (
    <DitheredCanvas progress={progress} paused={paused} onReady={onShown}>
      <PanSpring />
      <CameraRig />
      <FloatingClouds sunPosition={sunPosition} progress={progress} />
      <Sun sunPosition={sunPosition} />
    </DitheredCanvas>
  );
}

function FrontBank({ progress }: ScrollProps) {
  const cutRef = useCloudCut({ radius: 0.016 });
  // Nearer than the other banks, so it's drawn over the content
  return (
    <RisingBank
      progress={progress}
      from={-6}
      to={6.2}
      z={1.2}
      seed={200}
      cutRef={cutRef}
    />
  );
}

/** The rising bank in front of the hero content */
function HeroFront({ progress }: ScrollProps) {
  const drawn = useRef(0);
  // Idles at either end of the scroll, once a frame has been drawn there
  const paused = useCallback(() => {
    const p = progress.get();
    if ((p === 0 || p === 1) && p === drawn.current) return true;
    drawn.current = p;
    return false;
  }, [progress]);

  return (
    <DitheredCanvas progress={progress} paused={paused} overlay>
      <CameraRig />
      <FrontBank progress={progress} />
    </DitheredCanvas>
  );
}

export { HeroFront };
export default HeroScene;
