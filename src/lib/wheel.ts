export type WheelSlice = {
  kind: "circle" | "arc";
  fill: string;
  ink: string;
  d: string;
  tx: number;
  ty: number;
};

const TONES = [
  { fill: "#9a3412", ink: "#fffaf0" },
  { fill: "#1e3a5f", ink: "#fffaf0" },
  { fill: "#e7c87e", ink: "#13221c" },
  { fill: "#14532d", ink: "#f7f3e8" },
  { fill: "#831843", ink: "#fffaf0" },
  { fill: "#0f766e", ink: "#f7f3e8" },
  { fill: "#7c2d12", ink: "#fffaf0" },
  { fill: "#3f6212", ink: "#f7f3e8" },
];

/** One person is a full disc. A 0°–360° arc collapses to nothing, so it is never used. */
export function wheelSlices(count: number): WheelSlice[] {
  if (count <= 1) {
    const tone = TONES[0];
    return [{ kind: "circle", fill: tone.fill, ink: tone.ink, d: "", tx: 100, ty: 78 }];
  }
  const sweep = 360 / count;
  return Array.from({ length: count }, (_, index) => {
    const tone = TONES[index % TONES.length];
    const start = ((index * sweep - 90) * Math.PI) / 180;
    const end = (((index + 1) * sweep - 90) * Math.PI) / 180;
    const x1 = 100 + 90 * Math.cos(start);
    const y1 = 100 + 90 * Math.sin(start);
    const x2 = 100 + 90 * Math.cos(end);
    const y2 = 100 + 90 * Math.sin(end);
    const mid = (((index + 0.5) * sweep - 90) * Math.PI) / 180;
    const large = sweep > 180 ? 1 : 0;
    return {
      kind: "arc" as const,
      fill: tone.fill,
      ink: tone.ink,
      d: `M100 100 L ${x1.toFixed(2)} ${y1.toFixed(2)} A 90 90 0 ${large} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z`,
      tx: 100 + 56 * Math.cos(mid),
      ty: 100 + 56 * Math.sin(mid),
    };
  });
}
