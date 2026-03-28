import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

// ─── Exportação Excel ──────────────────────────────────────────────────────
export function exportToExcel(
  data: Record<string, unknown>[],
  filename: string,
  sheetName = "Dados"
) {
  const ws = XLSX.utils.json_to_sheet(data);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
  XLSX.writeFile(wb, `${filename}.xlsx`);
}

// ─── Exportação PDF ────────────────────────────────────────────────────────
export interface PdfColumn {
  header: string;
  dataKey: string;
}

export function exportToPdf(
  title: string,
  subtitle: string,
  columns: PdfColumn[],
  rows: Record<string, unknown>[],
  filename: string
) {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });

  // Cabeçalho
  doc.setFontSize(16);
  doc.setTextColor(40, 40, 40);
  doc.text(title, 14, 16);
  doc.setFontSize(10);
  doc.setTextColor(100, 100, 100);
  doc.text(subtitle, 14, 23);
  doc.setFontSize(8);
  doc.text(`Gerado em: ${new Date().toLocaleString("pt-BR")}`, 14, 29);

  autoTable(doc, {
    startY: 34,
    head: [columns.map(c => c.header)],
    body: rows.map(row => columns.map(c => String(row[c.dataKey] ?? "—"))),
    styles: {
      fontSize: 8,
      cellPadding: 2,
    },
    headStyles: {
      fillColor: [30, 30, 30],
      textColor: [255, 255, 255],
      fontStyle: "bold",
    },
    alternateRowStyles: {
      fillColor: [245, 245, 245],
    },
    margin: { left: 14, right: 14 },
  });

  doc.save(`${filename}.pdf`);
}
