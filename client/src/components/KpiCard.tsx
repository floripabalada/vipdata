import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { TrendingDown, TrendingUp } from "lucide-react";
import { ReactNode } from "react";

interface KpiCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon?: ReactNode;
  trend?: number;
  trendLabel?: string;
  loading?: boolean;
  variant?: "default" | "gold" | "success" | "danger" | "info";
}

const variantStyles: Record<string, string> = {
  default: "border-border",
  gold: "border-primary/30 shadow-gold",
  success: "border-[oklch(0.6_0.18_160/0.3)]",
  danger: "border-[oklch(0.55_0.22_25/0.3)]",
  info: "border-[oklch(0.6_0.18_220/0.3)]",
};

const iconBg: Record<string, string> = {
  default: "bg-muted text-muted-foreground",
  gold: "bg-primary/15 text-primary",
  success: "bg-[oklch(0.6_0.18_160/0.15)] text-[oklch(0.6_0.18_160)]",
  danger: "bg-[oklch(0.55_0.22_25/0.15)] text-[oklch(0.55_0.22_25)]",
  info: "bg-[oklch(0.6_0.18_220/0.15)] text-[oklch(0.6_0.18_220)]",
};

export function KpiCard({
  title,
  value,
  subtitle,
  icon,
  trend,
  trendLabel,
  loading = false,
  variant = "default",
}: KpiCardProps) {
  if (loading) {
    return (
      <Card className="border-border">
        <CardContent className="p-4 space-y-3">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-8 w-32" />
          <Skeleton className="h-3 w-20" />
        </CardContent>
      </Card>
    );
  }

  const trendPositive = trend !== undefined && trend >= 0;

  return (
    <Card className={`border ${variantStyles[variant]} shadow-vip transition-all hover:shadow-gold`}>
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex-1 min-w-0">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider truncate">
              {title}
            </p>
            <p className="kpi-value font-bold text-foreground mt-1 break-words">
              {value}
            </p>
            {subtitle && (
              <p className="text-xs text-muted-foreground mt-0.5 truncate">{subtitle}</p>
            )}
            {trend !== undefined && (
              <div className={`flex items-center gap-1 mt-1 text-xs font-medium ${trendPositive ? "text-[oklch(0.6_0.18_160)]" : "text-[oklch(0.55_0.22_25)]"}`}>
                {trendPositive ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
                <span>{trendPositive ? "+" : ""}{trend.toFixed(1)}%</span>
                {trendLabel && <span className="text-muted-foreground font-normal">{trendLabel}</span>}
              </div>
            )}
          </div>
          {icon && (
            <div className={`p-2 rounded-lg shrink-0 ${iconBg[variant]}`}>
              {icon}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
