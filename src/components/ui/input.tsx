import * as React from "react";
import { cn } from "@/lib/utils";
import { CARETABLE_TYPES, SmoothCaret } from "@/components/ui/smooth-caret";

const inputClassName =
  "flex h-11 w-full rounded-control border border-foreground/40 bg-sheet px-4 py-2.5 text-base text-foreground transition-[background-color,border-color,color] duration-200 ease-in-out file:border-0 file:bg-transparent file:text-sm file:font-normal file:text-foreground placeholder:text-steel focus-visible:border-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50";

const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(
  ({ className, type, ...props }, forwardedRef) => {
    const innerRef = React.useRef<HTMLInputElement>(null);
    React.useImperativeHandle(forwardedRef, () => innerRef.current as HTMLInputElement);
    const isCaretable = CARETABLE_TYPES.has(type);

    const inputEl = (
      <input
        {...props}
        type={type}
        ref={innerRef}
        className={cn(inputClassName, className)}
        style={isCaretable ? { ...props.style, caretColor: "transparent" } : props.style}
      />
    );

    if (!isCaretable) return inputEl;

    return (
      <div className="relative">
        {inputEl}
        <SmoothCaret inputRef={innerRef} value={String(props.value ?? "")} />
      </div>
    );
  },
);
Input.displayName = "Input";

export { Input };

