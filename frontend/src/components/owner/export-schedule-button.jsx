"use client";

import { useState } from "react";
import { FiDownload } from "react-icons/fi";

import {
  BTN_OUTLINE,
  Spinner,
  WEEKDAYS,
  categoryLabel,
  describeError,
  formatMonth,
  formatTimeRange,
} from "./schedule-shared.jsx";
import notify from "../../lib/notify.js";

/* -------------------------------- Constants ------------------------------- */

/* Palet sama dengan export laporan harian: marun tua dan marun. */
const COLORS = {
  dark: "#7f1236",
  accent: "#b13c5b",
  onDark: "#F0DAE1",
  white: "#FFFFFF",
  black: "#000000",
  muted: "#666666",
  border: "#D9D9D9",
  sunday: "#B91C1C",
  sundayTint: "#FDECEC",
  rowTint: "#FAF1F4",
};

const MARGIN = 8; // mm
const NO_WIDTH = 7;
const NAME_WIDTH = 34;
const SUMMARY_WIDTH = 8;
const LOGO_BOX = 16; // mm, kotak logo di header (sama dengan invoice)
const LOGO_MAX_SIDE = 400; // px, ukuran maksimal logo sebelum dimasukkan ke PDF

const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];

/* -------------------------------- Helpers --------------------------------- */

const toColor = (hex, fallback) =>
  /^#[0-9A-Fa-f]{6}$/.test(hex ?? "") ? hex : fallback;

/* Campur warna dengan putih; amount 0..1 = porsi warna asli. */
function tintColor(hex, amount) {
  const channels = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return `#${channels
    .map((v) => Math.round(255 - (255 - v) * amount))
    .map((v) => v.toString(16).padStart(2, "0"))
    .join("")}`;
}

/* Teks hitam atau putih, tergantung terang gelapnya latar. */
function contrastColor(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return r * 0.299 + g * 0.587 + b * 0.114 > 160 ? "#000000" : "#FFFFFF";
}

const specialColor = (special) => toColor(special?.color, "#E53935");

function formatShortDate(value) {
  const [, month, day] = value.split("-").map(Number);
  return `${day} ${SHORT_MONTHS[month - 1]}`;
}

function timestamp() {
  return `${new Date().toLocaleString("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })} WIB`;
}

/* Memuat gambar (URL atau data URL) lalu mengubahnya ke PNG lewat canvas.
   Mengembalikan null kalau gagal, jadi PDF tetap jadi tanpa logo. */
async function loadPdfImage(src) {
  if (!src) return null;

  let objectUrl = null;

  try {
    let url = src;

    if (!src.startsWith("data:")) {
      const response = await fetch(src);
      if (!response.ok) return null;

      objectUrl = URL.createObjectURL(await response.blob());
      url = objectUrl;
    }

    const image = await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = url;
    });

    const ratio = Math.min(
      1,
      LOGO_MAX_SIDE / Math.max(image.naturalWidth, image.naturalHeight),
    );

    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
    canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);

    return { data: canvas.toDataURL("image/png"), format: "PNG" };
  } catch {
    return null;
  } finally {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}

const hasValue = (value) =>
  value !== null && value !== undefined && String(value).trim() !== "";

/* Gradient horizontal dari warna tua ke aksen, sama seperti di invoice. */
function gradientRect(doc, x, y, w, h) {
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const from = rgb(COLORS.dark);
  const to = rgb(COLORS.accent);
  const steps = Math.max(2, Math.ceil(w / 0.8));
  const stepW = w / steps;

  for (let i = 0; i < steps; i += 1) {
    const t = i / (steps - 1);
    doc.setFillColor(
      ...from.map((value, c) => Math.round(value + (to[c] - value) * t)),
    );
    doc.rect(x + i * stepW, y, stepW + 0.25, h, "F");
  }
}

/* Potong teks dengan "..." supaya muat di lebar tertentu (font sudah diset). */
function fitText(doc, text, maxWidth) {
  let result = String(text);
  if (doc.getTextWidth(result) <= maxWidth) return result;

  while (result && doc.getTextWidth(`${result}...`) > maxWidth) {
    result = result.slice(0, -1);
  }
  return `${result.trimEnd()}...`;
}

/* Header band seperti invoice. Mengembalikan posisi y bagian bawahnya. */
function drawHeader(doc, { schedule, store, logo }) {
  const pageWidth = doc.internal.pageSize.getWidth();
  const right = pageWidth - MARGIN;
  const logoY = 9;
  const storeX = MARGIN + LOGO_BOX + 5;
  const storeWidth = 150;

  const write = (text, x, y, size, color, options, bold = false) => {
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(size);
    doc.setTextColor(color);
    doc.text(text, x, y, options);
  };
  const wrap = (text, size, bold) => {
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(size);
    return doc.splitTextToSize(String(text), storeWidth);
  };

  /* Sesuaikan nama field di sini kalau data toko kamu berbeda. */
  const storeName = store?.store_name || store?.name || "-";
  const address = store?.store_address || store?.address;
  const whatsapp = store?.whatsapp_store || store?.whatsapp;
  const instagram = store?.instagram_store || store?.instagram;

  const nameLines = wrap(storeName.toUpperCase(), 12, true);
  const addressLines = hasValue(address) ? wrap(address, 7, false) : [];
  const contacts = [
    hasValue(whatsapp) && `WA ${whatsapp}`,
    hasValue(instagram) && instagram,
  ].filter(Boolean);

  const nameY = 15;
  const addressY = nameY + (nameLines.length - 1) * 5 + 4.4;
  const contactY = addressLines.length
    ? addressY + (addressLines.length - 1) * 3.3 + 3.4
    : addressY;
  const bandH = Math.max(36, (contacts.length ? contactY : addressY) + 6);

  doc.setFillColor(COLORS.dark);
  doc.rect(0, 0, pageWidth, bandH, "F");
  gradientRect(doc, 0, bandH, pageWidth, 1.6);

  // Kotak logo putih, huruf depan toko kalau logo tidak ada
  doc.setFillColor(COLORS.white);
  doc.roundedRect(MARGIN, logoY, LOGO_BOX, LOGO_BOX, 2.5, 2.5, "F");

  if (logo) {
    const inner = LOGO_BOX - 3;
    const props = doc.getImageProperties(logo.data);
    const ratio = Math.min(inner / props.width, inner / props.height);
    const w = props.width * ratio;
    const h = props.height * ratio;

    doc.addImage(
      logo.data,
      logo.format,
      MARGIN + (LOGO_BOX - w) / 2,
      logoY + (LOGO_BOX - h) / 2,
      w,
      h,
    );
  } else {
    write(
      storeName.charAt(0).toUpperCase(),
      MARGIN + LOGO_BOX / 2,
      logoY + 11,
      16,
      COLORS.dark,
      { align: "center" },
      true,
    );
  }

  write(nameLines, storeX, nameY, 12, COLORS.white, {}, true);
  if (addressLines.length) {
    write(addressLines, storeX, addressY, 7, COLORS.onDark);
  }
  if (contacts.length) {
    write(contacts.join("   |   "), storeX, contactY, 7, COLORS.onDark);
  }

  // Kanan: judul besar, bulan, dan status
  const alignRight = { align: "right" };
  write("JADWAL", right, 19, 24, COLORS.white, alignRight, true);
  write(formatMonth(schedule.month), right, 25, 8, COLORS.onDark, alignRight);

  const status = schedule.status === "PUBLISHED" ? "DIPUBLIKASIKAN" : "DRAF";
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7);
  const pillWidth = doc.getTextWidth(status) + 8;

  doc.setFillColor(COLORS.white);
  doc.roundedRect(right - pillWidth, 28, pillWidth, 5.4, 2.7, 2.7, "F");
  write(
    status,
    right - pillWidth / 2,
    31.8,
    7,
    COLORS.dark,
    { align: "center" },
    true,
  );

  return bandH + 1.6;
}

/* --------------------------------- Export --------------------------------- */

async function exportSchedulePdf(schedule, cells, logoUrl = "", store = null) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);

  const dates = schedule.dates ?? [];
  const rows = schedule.rows ?? [];
  const items = schedule.items ?? [];
  const specialDates = schedule.special_dates ?? [];
  const summaryColumns = schedule.summary_columns ?? [];
  const itemById = Object.fromEntries(items.map((item) => [item.id, item]));

  if (rows.length === 0) {
    throw new Error("Belum ada karyawan di jadwal ini.");
  }

  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const width = pageWidth - MARGIN * 2;

  /* ------------------------------ Header --------------------------------- */

  const logo = await loadPdfImage(logoUrl);
  const headerBottom = drawHeader(doc, { schedule, store, logo });

  // Judul jadwal dan waktu ekspor di bawah band
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(COLORS.dark);
  doc.text(
    fitText(doc, String(schedule.title ?? "Jadwal"), width - 80),
    MARGIN,
    headerBottom + 7,
  );

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7);
  doc.setTextColor(COLORS.muted);
  doc.text(`Diekspor ${timestamp()}`, pageWidth - MARGIN, headerBottom + 7, {
    align: "right",
  });

  let top = headerBottom + 10;

  if (schedule.notes) {
    doc.setFont("helvetica", "italic");
    doc.setFontSize(8);
    doc.setTextColor(COLORS.muted);
    const lines = doc.splitTextToSize(`Catatan: ${schedule.notes}`, width);
    doc.text(lines, MARGIN, top + 2);
    top += lines.length * 3.5 + 2;
  }

  /* ------------------------------ Tabel ---------------------------------- */

  const dayWidth =
    (width - NO_WIDTH - NAME_WIDTH - summaryColumns.length * SUMMARY_WIDTH) /
    Math.max(dates.length, 1);

  // Hari spesial mengalahkan warna Minggu di header
  const headStyle = (day) => {
    const special = day.special_dates?.[0];
    if (!special) {
      return { fillColor: day.is_sunday ? COLORS.sunday : COLORS.dark };
    }
    const color = specialColor(special);
    return { fillColor: color, textColor: contrastColor(color) };
  };

  const head = [
    [
      { content: "No", rowSpan: 2 },
      { content: "Nama", rowSpan: 2, styles: { halign: "left" } },
      ...dates.map((day) => ({
        content: WEEKDAYS[day.weekday],
        styles: { ...headStyle(day), fontStyle: "normal", fontSize: 5 },
      })),
      ...summaryColumns.map((code) => ({ content: code, rowSpan: 2 })),
    ],
    dates.map((day) => ({
      content: String(day.day),
      styles: { ...headStyle(day), valign: "top", minCellHeight: 6 },
      specialDates: day.special_dates ?? [],
    })),
  ];

  const body = rows.map((row, index) => {
    const counts = Object.fromEntries(summaryColumns.map((code) => [code, 0]));

    const dayCells = dates.map((day) => {
      const item = itemById[cells[`${row.employee.id}|${day.date}`]];

      if (!item) {
        const special = day.special_dates?.[0];
        let styles = day.is_sunday ? { fillColor: COLORS.sundayTint } : {};
        if (special) {
          styles = { fillColor: tintColor(specialColor(special), 0.18) };
        }
        return { content: "", styles };
      }

      if (item.code in counts) counts[item.code] += 1;

      return {
        content: item.code,
        styles: {
          fillColor: toColor(item.color, COLORS.white),
          textColor: toColor(item.text_color, COLORS.black),
          fontStyle: "bold",
        },
      };
    });

    return [
      index + 1,
      // Digambar manual di didDrawCell supaya ID bisa lebih tipis dari nama
      {
        content: "",
        employee: row.employee,
        styles: { minCellHeight: 7.5 },
      },
      ...dayCells,
      ...summaryColumns.map((code) => ({
        content: String(counts[code]),
        styles: { fillColor: COLORS.rowTint, fontStyle: "bold" },
      })),
    ];
  });

  const columnStyles = {
    0: { cellWidth: NO_WIDTH },
    1: { cellWidth: NAME_WIDTH },
  };
  dates.forEach((_, index) => {
    columnStyles[2 + index] = { cellWidth: dayWidth };
  });
  summaryColumns.forEach((_, index) => {
    columnStyles[2 + dates.length + index] = { cellWidth: SUMMARY_WIDTH };
  });

  // Posisi kolom hari spesial di halaman yang sedang digambar
  const frames = new Map();

  autoTable(doc, {
    startY: top,
    head,
    body,
    theme: "grid",
    margin: { left: MARGIN, right: MARGIN, top: MARGIN, bottom: 12 },
    rowPageBreak: "avoid",
    styles: {
      fontSize: 6,
      cellPadding: 0.4,
      halign: "center",
      valign: "middle",
      textColor: COLORS.dark,
      lineColor: COLORS.border,
      lineWidth: 0.15,
      minCellHeight: 6,
      overflow: "hidden",
    },
    headStyles: {
      fillColor: COLORS.dark,
      textColor: COLORS.white,
      minCellHeight: 4,
    },
    columnStyles,
    // Nama + ID karyawan, dan penanda hari spesial.
    didDrawCell: ({ section, column, cell }) => {
      const special = dates[column.index - 2]?.special_dates?.[0];

      if (special) {
        const frame = frames.get(column.index) ?? {
          x: cell.x,
          w: cell.width,
          top: cell.y,
          bottom: cell.y,
          color: specialColor(special),
        };
        frame.top = Math.min(frame.top, cell.y);
        frame.bottom = Math.max(frame.bottom, cell.y + cell.height);
        frames.set(column.index, frame);
      }

      const employee = cell.raw?.employee;

      if (section === "body" && employee) {
        const x = cell.x + 1.2;
        const maxWidth = cell.width - 2.4;
        const middle = cell.y + cell.height / 2;
        const code = employee.display_id;

        doc.setFont("helvetica", "bold");
        doc.setFontSize(6.5);
        doc.setTextColor(COLORS.black);
        doc.text(
          fitText(doc, employee.name ?? "-", maxWidth),
          x,
          code ? middle - 0.5 : middle + 0.8,
        );

        // Tipis dan abu-abu, seperti SKU di invoice
        if (code) {
          doc.setFont("helvetica", "normal");
          doc.setFontSize(5.5);
          doc.setTextColor(COLORS.muted);
          doc.text(fitText(doc, code, maxWidth), x, middle + 2.2);
        }
        return;
      }

      // Lebih dari satu hari spesial di tanggal yang sama: garis warna tambahan
      const marks = cell.raw?.specialDates;
      if (section !== "head" || !marks || marks.length < 2) return;

      const stripe = cell.width / marks.length;
      marks.forEach((mark, index) => {
        doc.setFillColor(specialColor(mark));
        doc.rect(
          cell.x + index * stripe,
          cell.y + cell.height - 1.4,
          stripe,
          1.4,
          "F",
        );
      });
    },
    // Bingkai digambar setelah semua sel, supaya tidak tertimpa sel sebelahnya
    didDrawPage: () => {
      frames.forEach(({ x, w, top: y1, bottom, color }) => {
        doc.setDrawColor(color);
        doc.setLineWidth(0.7);
        doc.rect(x, y1, w, bottom - y1, "S");
      });
      frames.clear();
    },
  });

  /* ------------------------------ Legenda -------------------------------- */

  const legendOptions = {
    theme: "plain",
    rowPageBreak: "avoid",
    margin: { left: MARGIN, right: MARGIN, bottom: 12 },
    styles: { fontSize: 7, cellPadding: 1, textColor: COLORS.dark },
    headStyles: { fontStyle: "bold", fontSize: 8 },
  };

  let legendY = doc.lastAutoTable.finalY + 4;

  // Label tanggal berwarna sama dengan kolomnya di tabel
  if (specialDates.length > 0) {
    const columns = 4;
    const columnWidth = width / columns;

    // Judul tidak ditinggal sendirian di bawah halaman
    if (legendY + 13 > pageHeight - 12) {
      doc.addPage();
      legendY = MARGIN;
    }

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(COLORS.dark);
    doc.text("Hari spesial", MARGIN + 1, legendY + 3);
    legendY += 5;

    specialDates.forEach((special, index) => {
      const column = index % columns;
      if (column === 0 && index > 0) legendY += 6;
      if (column === 0 && legendY + 5 > pageHeight - 12) {
        doc.addPage();
        legendY = MARGIN;
      }

      const x = MARGIN + column * columnWidth;
      const color = specialColor(special);

      doc.setFillColor(color);
      doc.roundedRect(x, legendY, 14, 4.6, 1, 1, "F");

      doc.setFont("helvetica", "bold");
      doc.setFontSize(6.5);
      doc.setTextColor(contrastColor(color));
      doc.text(formatShortDate(special.date), x + 7, legendY + 3.2, {
        align: "center",
      });

      doc.setFontSize(7);
      doc.setTextColor(COLORS.black);
      doc.text(
        fitText(doc, special.name, columnWidth - 18),
        x + 16,
        legendY + 3.2,
      );
    });

    legendY += 9;
  }

  if (items.length > 0) {
    autoTable(doc, {
      ...legendOptions,
      startY: legendY,
      head: [[{ content: "Keterangan", colSpan: 2 }]],
      body: items.map((item) => [
        {
          content: item.code,
          styles: {
            fillColor: toColor(item.color, COLORS.white),
            textColor: toColor(item.text_color, COLORS.black),
            fontStyle: "bold",
            halign: "center",
            lineColor: COLORS.border,
            lineWidth: 0.15,
          },
        },
        [
          item.name,
          formatTimeRange(item) !== "—" ? formatTimeRange(item) : null,
          categoryLabel(item.category),
          item.is_active ? null : "nonaktif",
        ]
          .filter(Boolean)
          .join(" · ")
          .replace(/[–—]/g, "-"), // font bawaan PDF
      ]),
      columnStyles: { 0: { cellWidth: 14 } },
    });
  }

  /* ------------------------------ Footer --------------------------------- */

  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(COLORS.muted);
    doc.text(
      `Halaman ${page} dari ${pages}`,
      pageWidth - MARGIN,
      pageHeight - 5,
      {
        align: "right",
      },
    );
  }

  doc.save(`jadwal_${schedule.month}.pdf`);
}

/* -------------------------------- Component ------------------------------- */

/**
 * schedule: detail jadwal dari GET /owner/schedules/:id
 * getCells: () => peta { "employeeId|YYYY-MM-DD": itemId } sesuai isi layar
 * beforeExport: dipanggil dulu, misalnya untuk mengirim perubahan yang tertunda
 * logoUrl: URL atau data URL logo toko (sama dengan yang dipakai invoice)
 * store: data toko untuk header (nama, alamat, WhatsApp, Instagram)
 */
export default function ExportScheduleButton({
  schedule,
  getCells,
  beforeExport,
  logoUrl = "",
  store = null,
  disabled = false,
}) {
  const [exporting, setExporting] = useState(false);

  async function handleExport() {
    if (exporting) return;
    setExporting(true);

    try {
      await beforeExport?.();
      await exportSchedulePdf(schedule, getCells(), logoUrl, store);
      notify.success("File jadwal berhasil diunduh.");
    } catch (error) {
      notify.error(describeError(error) || "Gagal membuat file PDF.");
    } finally {
      setExporting(false);
    }
  }

  return (
    <button
      type="button"
      onClick={handleExport}
      disabled={exporting || disabled}
      aria-busy={exporting}
      className={BTN_OUTLINE}
    >
      {exporting ? (
        <>
          <Spinner />
          Menyiapkan…
        </>
      ) : (
        <>
          <FiDownload size={16} aria-hidden="true" />
          Export PDF
        </>
      )}
    </button>
  );
}
