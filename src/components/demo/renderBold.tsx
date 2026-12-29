import type { ReactNode } from "react";

/**
 * Testo con **grassetto** reso come nodi React: niente stringhe HTML, niente
 * HTML iniettato. Il testo arriva dall'AI (risposta API) e React
 * ne fa l'escape. I `**` non chiusi restano testo.
 */
export function renderBold(text: unknown, strongClassName = "text-foreground font-semibold"): ReactNode[] {
  if (typeof text !== "string") return [];
  const parts: ReactNode[] = [];
  const re = /\*\*(.+?)\*\*/g;
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    if (match.index > last) parts.push(text.slice(last, match.index));
    parts.push(<strong key={`b${match.index}`} className={strongClassName}>{match[1]}</strong>);
    last = match.index + match[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}
