import jsPDF from "jspdf";

const TEAL = [0, 168, 142];
const DARK = [26, 32, 44];
const GRAY = [113, 128, 150];
const LIGHT = [237, 247, 245];
const money = (v) => `$${(Number(v) || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fmt = (iso) => {
  if (!iso) return "-";
  const d = new Date(String(iso).length <= 10 ? `${iso}T12:00:00` : iso);
  return d.toLocaleDateString("es-EC", { day: "2-digit", month: "short", year: "numeric" });
};

/**
 * Estado de cuenta de un proveedor en consignacion, en PDF (A4).
 * lines: lineas del proveedor dentro del periodo; payments: pagos del periodo.
 */
export const generateStatementPDF = ({ supplier, lines, payments, patientsBySale, from, to, pendingTotal, stockRows = [], movements = [], businessName, issuedBy }) => {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const W = 210, H = 297, M = 14;
  let y = 0;

  const header = () => {
    doc.setFillColor(...TEAL); doc.rect(0, 0, W, 30, "F");
    doc.setTextColor(255, 255, 255); doc.setFont("helvetica", "bold"); doc.setFontSize(18);
    doc.text("Estado de cuenta", M, 14);
    doc.setFont("helvetica", "normal"); doc.setFontSize(10);
    doc.text("Mercaderia en consignacion", M, 21);
    if (businessName) { doc.setFont("helvetica", "bold"); doc.setFontSize(12); doc.text(businessName, W - M, 14, { align: "right" }); }
    doc.setFont("helvetica", "normal"); doc.setFontSize(9);
    doc.text(`Emitido: ${new Date().toLocaleDateString("es-EC", { day: "2-digit", month: "long", year: "numeric" })}`, W - M, 21, { align: "right" });
    y = 40;
  };
  const footer = () => {
    const n = doc.getNumberOfPages();
    for (let i = 1; i <= n; i++) {
      doc.setPage(i);
      doc.setDrawColor(226, 232, 240); doc.line(M, H - 14, W - M, H - 14);
      doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(...GRAY);
      doc.text(`${supplier.name} - Estado de cuenta${issuedBy ? ` - Emitido por ${issuedBy}` : ""}`, M, H - 9);
      doc.text(`Pagina ${i} de ${n}`, W - M, H - 9, { align: "right" });
    }
  };
  const ensure = (need) => { if (y + need > H - 20) { doc.addPage(); y = 20; return true; } return false; };

  const table = (cols, rows, title) => {
    ensure(24);
    doc.setFont("helvetica", "bold"); doc.setFontSize(11); doc.setTextColor(...DARK);
    doc.text(title, M, y); y += 4;
    const drawHead = () => {
      doc.setFillColor(...TEAL); doc.rect(M, y, W - 2 * M, 7, "F");
      doc.setTextColor(255, 255, 255); doc.setFont("helvetica", "bold"); doc.setFontSize(8.5);
      let x = M;
      cols.forEach((c) => { doc.text(c.label, c.align === "right" ? x + c.w - 2 : x + 2, y + 4.8, { align: c.align === "right" ? "right" : "left" }); x += c.w; });
      y += 7;
    };
    drawHead();
    if (rows.length === 0) {
      doc.setFont("helvetica", "italic"); doc.setTextColor(...GRAY); doc.setFontSize(9);
      doc.text("Sin movimientos en este periodo.", M + 2, y + 5); y += 9;
      return;
    }
    rows.forEach((r, idx) => {
      if (ensure(8)) drawHead();
      if (idx % 2 === 0) { doc.setFillColor(...LIGHT); doc.rect(M, y, W - 2 * M, 7, "F"); }
      doc.setFont("helvetica", "normal"); doc.setFontSize(8.5);
      let x = M;
      cols.forEach((c, i) => {
        const raw = String(r[i] ?? "");
        const color = c.color ? c.color(r) : DARK;
        doc.setTextColor(...color);
        const txt = doc.splitTextToSize(raw, c.w - 4)[0] || "";
        doc.text(txt, c.align === "right" ? x + c.w - 2 : x + 2, y + 4.8, { align: c.align === "right" ? "right" : "left" });
        x += c.w;
      });
      y += 7;
    });
    y += 2;
  };

  header();

  // Datos del proveedor y periodo
  doc.setTextColor(...DARK); doc.setFont("helvetica", "bold"); doc.setFontSize(13);
  doc.text(supplier.name, M, y);
  doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(...GRAY);
  const contact = [supplier.contact, supplier.phone].filter(Boolean).join("  |  ");
  if (contact) { y += 5; doc.text(contact, M, y); }
  y += 5;
  doc.text(`Periodo: ${from ? fmt(from) : "Desde el inicio"}  -  ${to ? fmt(to) : "Hoy"}`, M, y);
  y += 8;

  const owed = lines.reduce((s, l) => s + Number(l.unit_cost), 0);
  const paid = payments.reduce((s, p) => s + Number(p.amount), 0);
  const boxW = (W - 2 * M - 8) / 3;
  [
    { l: "Vendido en el periodo", v: money(owed), c: DARK },
    { l: "Pagado en el periodo", v: money(paid), c: TEAL },
    { l: "Saldo por pagar (total)", v: money(pendingTotal), c: [221, 107, 32] },
  ].forEach((b, i) => {
    const x = M + i * (boxW + 4);
    doc.setDrawColor(226, 232, 240); doc.setFillColor(255, 255, 255); doc.roundedRect(x, y, boxW, 18, 3, 3, "FD");
    doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(...GRAY); doc.text(b.l, x + 4, y + 6);
    doc.setFont("helvetica", "bold"); doc.setFontSize(14); doc.setTextColor(...b.c); doc.text(b.v, x + 4, y + 14);
  });
  y += 26;

  // --- Inventario en consignacion (situacion a la fecha) ---
  const sum = (k) => stockRows.reduce((t, r) => t + r[k], 0);
  if (stockRows.length) {
    const bw = (W - 2 * M - 12) / 4;
    [
      { l: "Recibidos en total", v: sum("received"), c: DARK },
      { l: "Vendidos y retirados", v: sum("picked"), c: TEAL },
      { l: "Devueltos", v: sum("returned"), c: [128, 90, 213] },
      { l: "Quedan en tienda", v: sum("stock"), c: [49, 130, 206] },
    ].forEach((b, i) => {
      const x = M + i * (bw + 4);
      doc.setDrawColor(226, 232, 240); doc.setFillColor(255, 255, 255); doc.roundedRect(x, y, bw, 16, 3, 3, "FD");
      doc.setFont("helvetica", "normal"); doc.setFontSize(7.5); doc.setTextColor(...GRAY); doc.text(b.l, x + 3, y + 5.5);
      doc.setFont("helvetica", "bold"); doc.setFontSize(14); doc.setTextColor(...b.c); doc.text(String(b.v), x + 3, y + 13);
    });
    y += 22;
    table(
      [
        { label: "Armazon", w: 62 },
        { label: "Recibidos", w: 24, align: "right" },
        { label: "Retirados", w: 24, align: "right" },
        { label: "Sin retirar", w: 24, align: "right" },
        { label: "Devueltos", w: 24, align: "right" },
        { label: "En tienda", w: 24, align: "right" },
      ],
      stockRows.map((r) => [r.brand || "-", r.received, r.picked, r.reserved, r.returned, r.stock]),
      "Inventario en consignacion (a la fecha)"
    );
    doc.setFont("helvetica", "italic"); doc.setFontSize(7.5); doc.setTextColor(...GRAY);
    doc.text("Sin retirar: ya vendidos, el cliente aun no retira el lente. En tienda: stock fisico, incluye los vendidos que aun no se retiran.", M, y); y += 8;
  }

  table(
    [
      { label: "Fecha", w: 26 },
      { label: "Armazon", w: 52 },
      { label: "Codigo de venta", w: 48 },
      { label: "Estado", w: 24, color: (r) => (r[3] === "Pagado" ? TEAL : [221, 107, 32]) },
      { label: "Costo", w: 32, align: "right" },
    ],
    lines.map((l) => [fmt(l.picked_up_at), l.brand || "-", `Venta #${l.sale_id}`, l.status === "paid" ? "Pagado" : "Por pagar", money(l.unit_cost)]),
    "Armazones vendidos y retirados"
  );
  if (lines.length) {
    doc.setFont("helvetica", "bold"); doc.setFontSize(9); doc.setTextColor(...DARK);
    doc.text(`Total del periodo: ${money(owed)}  (${lines.length} armazon${lines.length === 1 ? "" : "es"})`, W - M, y + 2, { align: "right" });
    y += 10;
  }

  table(
    [
      { label: "Fecha", w: 26 },
      { label: "Metodo", w: 32 },
      { label: "Nota", w: 92 },
      { label: "Monto", w: 32, align: "right" },
    ],
    payments.map((p) => [fmt(p.paid_at), (p.method || "-").charAt(0).toUpperCase() + (p.method || "-").slice(1), p.note || "-", money(p.amount)]),
    "Pagos realizados"
  );
  if (payments.length) {
    doc.setFont("helvetica", "bold"); doc.setFontSize(9); doc.setTextColor(...TEAL);
    doc.text(`Total pagado: ${money(paid)}`, W - M, y + 2, { align: "right" });
    y += 10;
  }

  if (movements.length) {
    table(
      [
        { label: "Fecha", w: 26 },
        { label: "Movimiento", w: 32, color: (r) => (r[1] === "Devolucion" ? [128, 90, 213] : TEAL) },
        { label: "Armazon", w: 62 },
        { label: "Cant.", w: 16, align: "right" },
        { label: "Nota", w: 46 },
      ],
      movements.map((m) => [fmt(m.created_at), m.type === "recepcion" ? "Ingreso" : "Devolucion", m.brand || "-", m.quantity, m.note || "-"]),
      "Ingresos y devoluciones de mercaderia"
    );
  }

  // Saldo final destacado
  ensure(24);
  doc.setFillColor(...TEAL); doc.roundedRect(M, y, W - 2 * M, 16, 3, 3, "F");
  doc.setTextColor(255, 255, 255); doc.setFont("helvetica", "bold"); doc.setFontSize(11);
  doc.text("SALDO POR PAGAR AL PROVEEDOR", M + 5, y + 10);
  doc.setFontSize(15); doc.text(money(pendingTotal), W - M - 5, y + 10.5, { align: "right" });

  footer();
  const safe = (supplier.name || "proveedor").toLowerCase().replace(/[^a-z0-9]+/g, "-");
  doc.save(`estado-cuenta-${safe}-${new Date().toISOString().slice(0, 10)}.pdf`);
};
