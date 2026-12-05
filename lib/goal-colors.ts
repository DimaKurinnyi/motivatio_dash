import type { CSSProperties } from "react";

/**
 * Each goal keeps one identity color everywhere (cards, bars, checkboxes, charts): slots 1–3 of the
 * validated categorical palette, picked by the goal's order. Set this style on a container and use
 * `var(--goal)` inside; text stays in text colors, only marks take the goal color.
 */
export function goalColorStyle(order: number): CSSProperties {
  return { "--goal": `var(--goal-${(order % 3) + 1})` } as CSSProperties;
}
