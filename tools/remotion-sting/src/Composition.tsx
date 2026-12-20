import { loadFont } from "@remotion/fonts";
import {
  AbsoluteFill,
  Composition,
  Easing,
  interpolate,
  random,
  staticFile,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";

// Bundled locally: the render browser has no route to Google Fonts.
const fontFamily = "LewBaloo";
loadFont({ family: fontFamily, url: staticFile("baloo2-latin.woff2"), weight: "400 800" });

/** The eight world colours, in map order. */
const WORLD_COLOURS = ["#FF5D73", "#9B5DE5", "#FF9F1C", "#3A86FF", "#06B6D4", "#2EC27E", "#FF6FB5", "#FFC233"];
const RAINBOW = ["#FF4D5E", "#FF8A2A", "#FFD23F", "#5ED36A", "#3A86FF", "#7B5CFF"];

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

export const Sting = () => (
  <Composition id="Sting" component={StingScene} durationInFrames={120} fps={30} width={1280} height={720} />
);

const StingScene: React.FC = () => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  return (
    <AbsoluteFill
      style={{
        background: "linear-gradient(180deg, #7FD3FF 0%, #BDEBFF 55%, #FFF4D6 100%)",
        overflow: "hidden",
        opacity: interpolate(frame, [durationInFrames - 10, durationInFrames], [1, 0], clamp),
      }}
    >
      <Rainbow />
      <Bubbles />
      <OrbRing />
      <Title />
      <Sparkles />
    </AbsoluteFill>
  );
};

/** Rainbow arc that draws itself from left to right. */
const Rainbow: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <svg width={1280} height={720} style={{ position: "absolute" }}>
      {RAINBOW.map((c, i) => {
        const r = 520 - i * 34;
        const len = Math.PI * r;
        const drawn = interpolate(frame, [i * 2, i * 2 + 0.9 * fps], [len, 0], {
          ...clamp,
          easing: Easing.bezier(0.16, 1, 0.3, 1),
        });
        return (
          <path
            key={c}
            d={`M ${640 - r} 640 A ${r} ${r} 0 0 1 ${640 + r} 640`}
            fill="none"
            stroke={c}
            strokeWidth={36}
            strokeLinecap="round"
            strokeDasharray={len}
            strokeDashoffset={drawn}
            opacity={0.9}
          />
        );
      })}
    </svg>
  );
};

/** Soft bubbles drifting up the whole time. */
const Bubbles: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <>
      {new Array(22).fill(0).map((_, i) => {
        const x = random(`bx${i}`) * 1280;
        const size = 18 + random(`bs${i}`) * 46;
        const speed = 2.2 + random(`bv${i}`) * 3;
        const y = 760 - ((frame * speed + random(`by${i}`) * 900) % 900);
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              left: x + Math.sin(frame / 12 + i) * 14,
              top: y,
              width: size,
              height: size,
              borderRadius: "50%",
              border: "3px solid rgba(255,255,255,0.85)",
              background: "radial-gradient(circle at 32% 30%, rgba(255,255,255,0.9), rgba(255,255,255,0.15) 45%, rgba(127,211,255,0.12))",
            }}
          />
        );
      })}
    </>
  );
};

/** Eight world-coloured orbs fly in from the edges and settle into a turning ring. */
const OrbRing: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <>
      {WORLD_COLOURS.map((c, i) => {
        const arrive = spring({ frame: frame - 8 - i * 3, fps, config: { damping: 11, stiffness: 90 } });
        const a = (i / WORLD_COLOURS.length) * Math.PI * 2 + frame / 45;
        const ringX = 640 + Math.cos(a) * 430;
        const ringY = 330 + Math.sin(a) * 190;
        const fromA = (i / WORLD_COLOURS.length) * Math.PI * 2;
        const startX = 640 + Math.cos(fromA) * 1100;
        const startY = 330 + Math.sin(fromA) * 700;
        const x = startX + (ringX - startX) * arrive;
        const y = startY + (ringY - startY) * arrive;
        const s = 70 + Math.sin(frame / 6 + i) * 4;
        return (
          <div
            key={c}
            style={{
              position: "absolute",
              left: x - s / 2,
              top: y - s / 2,
              width: s,
              height: s,
              borderRadius: "50%",
              border: "6px solid #fff",
              background: `radial-gradient(circle at 35% 30%, #fff 0%, ${c} 38%, ${c} 100%)`,
              boxShadow: `0 8px 0 rgba(42,30,59,0.18), 0 0 30px ${c}`,
            }}
          />
        );
      })}
    </>
  );
};

/** Title letters drop in one by one with a squashy bounce. */
const Title: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const lines = ["Little Explorers", "World"];
  let n = 0;
  return (
    <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", flexDirection: "column", gap: 0 }}>
      {lines.map((line, li) => (
        <div key={line} style={{ display: "flex", gap: 2 }}>
          {[...line].map((ch, ci) => {
            const k = n++;
            const p = spring({ frame: frame - 26 - k * 2, fps, config: { damping: 8, stiffness: 140 } });
            const squash = 1 + (1 - p) * 0.25;
            const shown = frame >= 26 + k * 2;
            return (
              <span
                key={ci}
                style={{
                  fontFamily,
                  fontWeight: 800,
                  fontSize: li === 0 ? 112 : 150,
                  lineHeight: 1,
                  color: li === 0 ? "#fff" : "#FFD23F",
                  WebkitTextStroke: "10px #2A1E3B",
                  paintOrder: "stroke fill",
                  textShadow: "0 10px 0 rgba(42,30,59,0.35)",
                  display: "inline-block",
                  opacity: shown ? 1 : 0,
                  minWidth: ch === " " ? 34 : undefined,
                  translate: `0px ${(1 - p) * -420}px`,
                  scale: `${1 / squash} ${squash}`,
                  rotate: `${Math.sin(frame / 9 + k) * 3}deg`,
                }}
              >
                {ch === " " ? "\u00a0" : ch}
              </span>
            );
          })}
        </div>
      ))}
    </AbsoluteFill>
  );
};

/** Four-point sparkles that twinkle once the title lands. */
const Sparkles: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <>
      {new Array(16).fill(0).map((_, i) => {
        const start = 50 + Math.floor(random(`st${i}`) * 50);
        const life = interpolate(frame, [start, start + 8, start + 20], [0, 1, 0], clamp);
        const size = 26 + random(`ss${i}`) * 30;
        return (
          <svg
            key={i}
            width={size}
            height={size}
            viewBox="-10 -10 20 20"
            style={{
              position: "absolute",
              left: 180 + random(`sx${i}`) * 920,
              top: 120 + random(`sy${i}`) * 440,
              scale: `${life}`,
              rotate: `${life * 90}deg`,
              opacity: life,
            }}
          >
            <path d="M0 -10 Q1.6 -1.6 10 0 Q1.6 1.6 0 10 Q-1.6 1.6 -10 0 Q-1.6 -1.6 0 -10Z" fill={i % 2 ? "#FFF6B0" : "#fff"} />
          </svg>
        );
      })}
    </>
  );
};
