"use client";

import { useState, type InputHTMLAttributes } from "react";
import { Icon } from "./icon";
import { useT } from "./lang-provider";

/**
 * A password field with an eye beside it: one tap shows what was typed, to
 * check it before sending, another hides it again.
 */
export function PasswordInput({
  className = "field",
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  const [visible, setVisible] = useState(false);
  const t = useT();
  return (
    <span className="relative block">
      <input
        {...props}
        type={visible ? "text" : "password"}
        className={`${className} pr-12`}
      />
      <button
        type="button"
        onClick={() => setVisible((shown) => !shown)}
        aria-label={
          visible
            ? t("Masquer le mot de passe", "Hide the password")
            : t("Afficher le mot de passe", "Show the password")
        }
        className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-xl text-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
      >
        <Icon name={visible ? "eye-off" : "eye"} size={20} />
      </button>
    </span>
  );
}
