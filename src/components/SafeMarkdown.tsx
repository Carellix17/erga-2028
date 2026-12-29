import ReactMarkdown, { type Components, type Options } from "react-markdown";
import { markdownUrlTransform, safeImageSrc, safeLinkHref } from "@/lib/safeUrl";

/**
 * Markdown per testo NON fidato (risposte AI nate da PDF/foto dell'utente,
 * messaggi di chat salvati). Regole fisse, non aggirabili dai `components`
 * passati dal chiamante:
 * - HTML grezzo scartato (`skipHtml`), mai interpretato;
 * - link solo http(s)/mailto, sempre `noopener noreferrer` e in nuova scheda;
 * - immagini solo da sorgenti ammesse (vedi `safeImageSrc`), altrimenti
 *   resta il testo alternativo.
 */
const safeComponents: Components = {
  a: ({ href, children }) => {
    const safe = safeLinkHref(href);
    if (!safe) return <span>{children}</span>;
    return (
      <a href={safe} target="_blank" rel="noopener noreferrer nofollow ugc" className="underline underline-offset-2">
        {children}
      </a>
    );
  },
  img: ({ src, alt }) => {
    const safe = safeImageSrc(src);
    if (!safe) return <span>{alt ?? ""}</span>;
    return <img src={safe} alt={alt ?? ""} loading="lazy" referrerPolicy="no-referrer" className="max-w-full h-auto" />;
  },
};

export type SafeMarkdownProps = Omit<Options, "skipHtml" | "urlTransform" | "allowDangerousHtml">;

export function SafeMarkdown({ components, ...rest }: SafeMarkdownProps) {
  return (
    <ReactMarkdown
      {...rest}
      skipHtml
      urlTransform={markdownUrlTransform}
      components={{ ...components, ...safeComponents }}
    />
  );
}
