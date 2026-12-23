/**
 * HomeHeader — saluto in cima alla Home, con la scala UI del design v4.
 *
 * Il nome va a capo sulla seconda riga dentro lo stesso h1 (un solo titolo
 * per gli screen reader). Sotto non c'è più una riga di stato: il piano del
 * giorno sta nella card. z-index tiene il testo sopra la sfumatura della fascia.
 */
import { cn } from "@/lib/utils";
import { TextEffect } from "@/components/ui/text-effect";

export interface HomeHeaderProps {
  greeting?: string;
  userName?: string;
  /** Anima il saluto (parola per parola) al primo ingresso nell'app. */
  animateIntro?: boolean;
  /** Classi extra per il layout esterno. */
  className?: string;
}

export function HomeHeader({
  greeting,
  userName = "",
  animateIntro = false,
  className,
}: HomeHeaderProps) {
  return (
    <header className={cn("relative z-[1] flex items-start justify-between gap-3", className)}>
      <div className="min-w-0">
        <h1 className="text-balance font-display text-[2.25rem] font-medium leading-[1.15] tracking-[-0.01em] text-foreground sm:text-[2.75rem] lg:text-[3.25rem]">
          {animateIntro ? (
            <>
              {greeting ? (
                <>
                  <TextEffect as="span" per="word" preset="fade-in-blur" speedReveal={1.5} speedSegment={1.5} className="block">
                    {greeting}
                  </TextEffect>{" "}
                </>
              ) : null}
              <TextEffect as="span" per="word" preset="fade-in-blur" speedReveal={1.5} speedSegment={1.5} delay={greeting ? 0.2 : 0} className="block break-words">
                {userName}
              </TextEffect>
            </>
          ) : greeting ? (
            <>
              <span className="block">{greeting}</span>{" "}
              <span className="block break-words">{userName}</span>
            </>
          ) : (
            <span className="block break-words">{userName}</span>
          )}
        </h1>
      </div>
    </header>
  );
}
