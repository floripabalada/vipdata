import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap text-sm font-bold transition-all duration-300 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 shrink-0 [&_svg]:shrink-0 outline-none focus-visible:ring-2 focus-visible:ring-[#70dc8f]/50 aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive",
  {
    variants: {
      variant: {
        // Botão primário: gradiente verde VIP
        default:
          "bg-gradient-to-br from-[#70dc8f] to-[#008744] text-[#00210c] uppercase tracking-[0.05em] hover:shadow-[0_0_28px_rgba(112,220,143,0.35)] hover:-translate-y-px",
        destructive:
          "bg-destructive text-white hover:bg-destructive/90 focus-visible:ring-destructive/20 dark:focus-visible:ring-destructive/40 dark:bg-destructive/60",
        // Botão outline: borda dourada VIP
        outline:
          "bg-transparent text-[#e9c349] shadow-[inset_0_0_0_1.5px_rgba(233,195,73,0.45)] uppercase tracking-[0.05em] hover:shadow-[inset_0_0_0_1.5px_rgba(233,195,73,0.9),0_0_20px_rgba(233,195,73,0.15)] dark:bg-transparent",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-secondary/80",
        ghost:
          "hover:bg-primary/10 hover:text-primary dark:hover:bg-primary/10",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-9 px-4 py-2 has-[>svg]:px-3",
        sm: "h-8 gap-1.5 px-3 has-[>svg]:px-2.5",
        lg: "h-10 px-6 has-[>svg]:px-4",
        icon: "size-9",
        "icon-sm": "size-8",
        "icon-lg": "size-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

// Barbearia VIP: border-radius quase nulo (0.125rem) via CSS inline
// O rounded-md do cva é sobreposto pelo estilo inline para manter consistência
function Button({
  className,
  variant,
  size,
  asChild = false,
  style,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
  }) {
  const Comp = asChild ? Slot : "button";

  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      style={{
        borderRadius: "0.125rem",
        fontFamily: "'Plus Jakarta Sans', sans-serif",
        ...style,
      }}
      {...props}
    />
  );
}

export { Button, buttonVariants };
