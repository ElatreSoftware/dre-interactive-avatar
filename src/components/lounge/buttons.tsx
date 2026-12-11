import clsx from "clsx";
import type { ButtonHTMLAttributes, ReactNode, Ref } from "react";
import styles from "./LoungeCall.module.css";

/**
 * The lounge's buttons, in the web app's call styling (its ui/Button and
 * ui/IconButton). This repo's own `components/ui` buttons are the bubble
 * embed's Tailwind look, so the lounge keeps a pair of its own.
 */

type Variant = "primary" | "danger" | "ghostOnDark";

export interface LoungeButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: "md" | "lg";
  children: ReactNode;
  /** React 19 passes refs straight through props; no forwardRef needed. */
  ref?: Ref<HTMLButtonElement>;
}

const VARIANTS: Record<Variant, string | undefined> = {
  primary: styles.buttonPrimary,
  danger: styles.buttonDanger,
  ghostOnDark: styles.buttonGhostOnDark,
};

export function LoungeButton({ variant = "primary", size = "md", className, children, ...rest }: LoungeButtonProps) {
  return (
    <button
      type="button"
      className={clsx(styles.button, VARIANTS[variant], size === "lg" ? styles.buttonLg : styles.buttonMd, className)}
      {...rest}
    >
      {children}
    </button>
  );
}

export interface LoungeIconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Required: the button shows an icon, so it needs an accessible name. */
  label: string;
  /** For toggles: drawn filled when on, and announced as pressed. */
  active?: boolean;
  tone?: "neutral" | "onDark" | "danger";
  children: ReactNode;
}

export function LoungeIconButton({
  label,
  active,
  tone = "neutral",
  className,
  children,
  ...rest
}: LoungeIconButtonProps) {
  const toneClass =
    tone === "danger"
      ? styles.iconDanger
      : tone === "onDark"
        ? active
          ? styles.iconOnDarkActive
          : styles.iconOnDark
        : styles.iconNeutral;
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active}
      className={clsx(styles.iconButton, toneClass, className)}
      {...rest}
    >
      {children}
    </button>
  );
}
