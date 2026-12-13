"use client";

export type HubTab = "trip" | "gift" | "split" | "fun";

const TABS: { id: HubTab; label: string; testId: string }[] = [
  { id: "trip", label: "旅程", testId: "tab-trip" },
  { id: "gift", label: "禮物", testId: "tab-gift" },
  { id: "split", label: "分帳", testId: "tab-split" },
  { id: "fun", label: "互動", testId: "tab-fun" },
];

export function TabBar({ value, onChange }: { value: HubTab; onChange: (tab: HubTab) => void }) {
  return (
    <nav className="tabbar" aria-label="主要功能">
      {TABS.map((tab) => {
        const selected = value === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            className={selected ? "is-on" : undefined}
            aria-current={selected ? "page" : undefined}
            data-testid={tab.testId}
            onClick={() => onChange(tab.id)}
          >
            <TabIcon id={tab.id} />
            <span>{tab.label}</span>
          </button>
        );
      })}
    </nav>
  );
}

function TabIcon({ id }: { id: HubTab }) {
  const common = { viewBox: "0 0 24 24", width: 22, height: 22, fill: "none", stroke: "currentColor", strokeWidth: 1.8, "aria-hidden": true as const };
  if (id === "trip") {
    return (
      <svg {...common}>
        <path d="M12 21s6-5.2 6-10a6 6 0 1 0-12 0c0 4.8 6 10 6 10Z" />
        <circle cx="12" cy="11" r="2" />
      </svg>
    );
  }
  if (id === "gift") {
    return (
      <svg {...common}>
        <rect x="4" y="10" width="16" height="9" rx="1.5" />
        <path d="M4 14h16M12 10v9M12 10c-1.6-2.4-4.2-2.6-4.2-.8S12 10 12 10Zm0 0c1.6-2.4 4.2-2.6 4.2-.8S12 10 12 10Z" />
      </svg>
    );
  }
  if (id === "split") {
    return (
      <svg {...common}>
        <rect x="5" y="3.5" width="14" height="17" rx="2" />
        <path d="M8 8h8M8 12h8M8 16h5" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <path d="M12 3.5 13.8 8l4.7.4-3.6 3.1 1.1 4.6L12 13.8 7.9 16.1 9 11.5 5.5 8.4 10.2 8 12 3.5Z" />
    </svg>
  );
}
