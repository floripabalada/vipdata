import * as React from "react";
import { format, parse, isValid } from "date-fns";
import { ptBR } from "date-fns/locale";
import { CalendarIcon } from "lucide-react";
import { DateRange } from "react-day-picker";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

interface DateRangePickerProps {
  /** Data de início no formato "yyyy-MM-dd" */
  startDate: string;
  /** Data de fim no formato "yyyy-MM-dd" */
  endDate: string;
  /** Callback chamado quando o intervalo muda */
  onChange: (start: string, end: string) => void;
  /** Classe CSS adicional para o botão trigger */
  className?: string;
  /** Tamanho compacto para cabeçalhos */
  compact?: boolean;
}

export function DateRangePicker({
  startDate,
  endDate,
  onChange,
  className,
  compact = true,
}: DateRangePickerProps) {
  const [open, setOpen] = React.useState(false);

  // Converter strings "yyyy-MM-dd" para Date
  const parseDate = (str: string): Date | undefined => {
    if (!str) return undefined;
    const d = parse(str, "yyyy-MM-dd", new Date());
    return isValid(d) ? d : undefined;
  };

  const from = parseDate(startDate);
  const to = parseDate(endDate);

  const range: DateRange | undefined = from ? { from, to } : undefined;

  const handleSelect = (selected: DateRange | undefined) => {
    if (!selected) return;
    const newStart = selected.from ? format(selected.from, "yyyy-MM-dd") : startDate;
    const newEnd = selected.to ? format(selected.to, "yyyy-MM-dd") : newStart;
    onChange(newStart, newEnd);
    // Fechar automaticamente quando ambas as datas estão seleccionadas
    if (selected.from && selected.to) {
      setOpen(false);
    }
  };

  // Formatar o label do botão
  const formatLabel = () => {
    if (!from) return "Seleccionar período";
    if (!to || format(from, "yyyy-MM-dd") === format(to, "yyyy-MM-dd")) {
      return format(from, "dd/MM/yyyy", { locale: ptBR });
    }
    return `${format(from, "dd/MM/yy", { locale: ptBR })} – ${format(to, "dd/MM/yy", { locale: ptBR })}`;
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          className={cn(
            "justify-start text-left font-normal bg-background",
            compact ? "h-8 text-xs px-2.5 gap-1.5" : "h-9 text-sm px-3 gap-2",
            !from && "text-muted-foreground",
            className
          )}
        >
          <CalendarIcon className={cn("shrink-0 text-muted-foreground", compact ? "h-3.5 w-3.5" : "h-4 w-4")} />
          <span>{formatLabel()}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className="w-auto p-0"
        align="start"
        sideOffset={4}
      >
        <div className="p-3 border-b border-border">
          <p className="text-xs font-medium text-muted-foreground">
            Seleccione o período
          </p>
          <p className="text-[11px] text-muted-foreground/70 mt-0.5">
            Clique na data de início e depois na data de fim
          </p>
        </div>
        <Calendar
          mode="range"
          selected={range}
          onSelect={handleSelect}
          numberOfMonths={2}
          locale={ptBR}
          defaultMonth={from ?? new Date()}
          className="p-3"
        />
        {/* Atalhos rápidos */}
        <div className="flex flex-wrap gap-1.5 p-3 pt-0 border-t border-border">
          {[
            { label: "Hoje", fn: () => { const d = format(new Date(), "yyyy-MM-dd"); onChange(d, d); setOpen(false); } },
            { label: "Esta semana", fn: () => {
              const now = new Date();
              const day = now.getDay();
              const mon = new Date(now); mon.setDate(now.getDate() - (day === 0 ? 6 : day - 1));
              const sun = new Date(mon); sun.setDate(mon.getDate() + 6);
              onChange(format(mon, "yyyy-MM-dd"), format(sun, "yyyy-MM-dd")); setOpen(false);
            }},
            { label: "Este mês", fn: () => {
              const now = new Date();
              const start = new Date(now.getFullYear(), now.getMonth(), 1);
              const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
              onChange(format(start, "yyyy-MM-dd"), format(end, "yyyy-MM-dd")); setOpen(false);
            }},
            { label: "Mês passado", fn: () => {
              const now = new Date();
              const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
              const end = new Date(now.getFullYear(), now.getMonth(), 0);
              onChange(format(start, "yyyy-MM-dd"), format(end, "yyyy-MM-dd")); setOpen(false);
            }},
            { label: "Últimos 7 dias", fn: () => {
              const end = new Date();
              const start = new Date(); start.setDate(end.getDate() - 6);
              onChange(format(start, "yyyy-MM-dd"), format(end, "yyyy-MM-dd")); setOpen(false);
            }},
            { label: "Últimos 30 dias", fn: () => {
              const end = new Date();
              const start = new Date(); start.setDate(end.getDate() - 29);
              onChange(format(start, "yyyy-MM-dd"), format(end, "yyyy-MM-dd")); setOpen(false);
            }},
            { label: "Este ano", fn: () => {
              const now = new Date();
              const start = new Date(now.getFullYear(), 0, 1);
              const end = new Date(now.getFullYear(), 11, 31);
              onChange(format(start, "yyyy-MM-dd"), format(end, "yyyy-MM-dd")); setOpen(false);
            }},
          ].map(({ label, fn }) => (
            <button
              key={label}
              onClick={fn}
              className="text-[11px] px-2 py-0.5 rounded-md bg-muted hover:bg-primary/10 hover:text-primary text-muted-foreground transition-colors"
            >
              {label}
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
