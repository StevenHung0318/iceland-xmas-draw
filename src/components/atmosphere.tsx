const FLAKES = [
  { left: "6%", delay: "0s", duration: "13s", size: 5, opacity: 0.75 },
  { left: "14%", delay: "2s", duration: "16s", size: 3, opacity: 0.5 },
  { left: "24%", delay: "1s", duration: "12s", size: 6, opacity: 0.8 },
  { left: "33%", delay: "4s", duration: "18s", size: 4, opacity: 0.55 },
  { left: "42%", delay: "0.5s", duration: "15s", size: 3, opacity: 0.45 },
  { left: "51%", delay: "3s", duration: "14s", size: 5, opacity: 0.7 },
  { left: "60%", delay: "1.5s", duration: "17s", size: 4, opacity: 0.5 },
  { left: "69%", delay: "5s", duration: "13s", size: 6, opacity: 0.65 },
  { left: "78%", delay: "2.4s", duration: "16s", size: 3, opacity: 0.5 },
  { left: "87%", delay: "0.8s", duration: "12s", size: 5, opacity: 0.75 },
  { left: "94%", delay: "3.6s", duration: "15s", size: 4, opacity: 0.4 },
];

const BULBS = ["#c93333", "#e7c87e", "#fdf8f0", "#3fa36a", "#c93333", "#e7c87e", "#fff", "#d4a853", "#c93333", "#e7c87e"];

export function Lights() {
  return (
    <div className="lights" aria-hidden="true">
      <svg className="lights-wire" viewBox="0 0 390 20" preserveAspectRatio="none">
        <path d="M0 4 Q 24 16 48 4 T 96 4 T 144 4 T 192 4 T 240 4 T 288 4 T 336 4 T 390 4" fill="none" stroke="#1d4a3a" strokeWidth="2" />
      </svg>
      <div className="bulbs">
        {BULBS.map((color, index) => (
          <span key={`${color}-${index}`} style={{ background: color, color, animationDelay: `${index * 0.17}s` }} />
        ))}
      </div>
    </div>
  );
}

export function Snow() {
  return (
    <div className="snow" aria-hidden="true">
      {FLAKES.map((flake) => (
        <i
          key={flake.left}
          style={{
            left: flake.left,
            width: flake.size,
            height: flake.size,
            opacity: flake.opacity,
            animationDelay: flake.delay,
            animationDuration: flake.duration,
          }}
        />
      ))}
    </div>
  );
}
