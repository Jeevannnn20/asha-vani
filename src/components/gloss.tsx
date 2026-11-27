"use client";

/**
 * The interface is in Hindi. A small English gloss can be shown under each
 * label for supervisors, trainers and reviewers who do not read Devanagari.
 */
import { createContext, useContext, useEffect, useState } from "react";

const GlossContext = createContext<{ show: boolean; toggle: () => void }>({ show: true, toggle: () => {} });
const KEY = "asha-vani-english";

export function GlossProvider({ children }: { children: React.ReactNode }) {
  const [show, setShow] = useState(true);
  useEffect(() => {
    if (localStorage.getItem(KEY) === "off") setShow(false);
  }, []);
  const toggle = () =>
    setShow((current) => {
      localStorage.setItem(KEY, current ? "off" : "on");
      return !current;
    });
  return <GlossContext.Provider value={{ show, toggle }}>{children}</GlossContext.Provider>;
}

export const useGloss = () => useContext(GlossContext);

/** Hindi text with its optional English gloss. `inline` keeps both on one line. */
export function T({ hi, en, inline, className, glossClassName }: { hi: string; en: string; inline?: boolean; className?: string; glossClassName?: string }) {
  const { show } = useGloss();
  return (
    <span className={className}>
      {hi}
      {show && (
        <span lang="en" className={`${inline ? "ml-1.5 inline" : "block"} text-[0.68em] font-normal leading-snug opacity-70 ${glossClassName ?? ""}`}>
          {en}
        </span>
      )}
    </span>
  );
}

export function GlossToggle() {
  const { show, toggle } = useGloss();
  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={show}
      title="English help text"
      className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${show ? "border-leaf bg-leaf text-white" : "border-line bg-card text-muted"}`}
    >
      अ / A
    </button>
  );
}
