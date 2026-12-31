const PATHS = {
  dashboard: "M4 4h7v9H4zM13 4h7v5h-7zM13 11h7v9h-7zM4 15h7v5H4z",
  changes: "M6 4v16M6 14h7a5 5 0 0 0 5-5V4M15 7l3-3 3 3",
  artifacts: "M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6",
  decisions: "M12 4v16M5 7h14M5 7l-3 7h6zM19 7l-3 7h6zM8 20h8",
  validation: "M12 3l8 3v6c0 5-3.500 7.500-8 9-4.500-1.500-8-4-8-9V6zM8.500 12l2.500 2.500 4.500-5",
  configuration: "M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4",
  sidebar: "M4 5h16v14H4zM10 5v14",
  menu: "M4 7h16M4 12h16M4 17h16"
};
export type IconName = keyof typeof PATHS;

export function Icon({ name }: { name: IconName }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.700" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
