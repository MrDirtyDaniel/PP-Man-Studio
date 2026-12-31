import React, { useState } from "react";
import { CircleHelp } from "lucide-react";
export function SettingHelp({ text }: { text: string }) {
  const [show, toggle] = useState(false);
  if (!text) return null;
  return (
    <span className="st-help">
      <button
        type="button"
        aria-label="Explain this setting"
        aria-expanded={show}
        onClick={() => toggle(!show)}
        onBlur={() => toggle(false)}
        onKeyDown={(e) => {
          if (e.key === "Escape") toggle(false);
        }}
      >
        <CircleHelp size={14} />
      </button>
      {show && <span role="tooltip">{text}</span>}
    </span>
  );
}
