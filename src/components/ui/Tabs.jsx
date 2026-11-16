/**
 * Tab buttons. tabs = [{ id, label }]. The caller renders the matching panel.
 * variant: "pill" (filters on public pages) | "line" (admin sections)
 */
export default function Tabs({ tabs, active, onChange, label, variant = 'pill' }) {
  return (
    <div className={`tabs tabs--${variant}`} role="tablist" aria-label={label}>
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={active === tab.id}
          className={`tabs__tab ${active === tab.id ? 'is-active' : ''}`}
          onClick={() => onChange(tab.id)}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}
