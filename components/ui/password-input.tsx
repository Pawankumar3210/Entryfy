"use client";
import * as React from "react";
import { Eye, EyeOff } from "lucide-react";
import { Input } from "@/components/ui";
import { cn } from "@/lib/utils/format";

/** Password field with an accessible show/hide control that never submits the form. */
export const PasswordInput = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  function PasswordInput({ className, ...props }, ref) {
    const [visible, setVisible] = React.useState(false);
    return (
      <div className="relative">
        <Input {...props} ref={ref} type={visible ? "text" : "password"} className={cn("pr-12", className)} />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? "Hide characters" : "Show characters"}
          aria-pressed={visible}
          title={visible ? "Hide characters" : "Show characters"}
          className="absolute inset-y-1 right-1 grid w-9 place-items-center rounded-lg text-muted transition-all duration-300 hover:bg-soft/70 hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30 active:scale-90"
        >
          {visible ? <EyeOff size={16} /> : <Eye size={16} />}
        </button>
      </div>
    );
  },
);
