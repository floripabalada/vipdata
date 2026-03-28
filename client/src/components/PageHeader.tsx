import { ReactNode } from "react";

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  icon?: ReactNode;
}

export function PageHeader({ title, subtitle, actions, icon }: PageHeaderProps) {
  return (
    <div className="flex flex-col gap-3 mb-6">
      {/* Linha 1: ícone + título */}
      <div className="flex items-center gap-3 min-w-0">
        {icon && (
          <div className="p-2 rounded-lg bg-primary/15 text-primary shrink-0">
            {icon}
          </div>
        )}
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-foreground section-header-line break-words">{title}</h1>
          {subtitle && (
            <p className="text-sm text-muted-foreground mt-0.5 break-words">{subtitle}</p>
          )}
        </div>
      </div>
      {/* Linha 2: actions — sempre em linha separada, wrap automático */}
      {actions && (
        <div className="flex flex-wrap items-center gap-2 w-full">{actions}</div>
      )}
    </div>
  );
}
