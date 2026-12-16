import qrcode from "qrcode-generator";

/** Matriz do QR code, ou null quando o texto não cabe num QR. */
export function qrMatrix(text: string): boolean[][] | null {
  try {
    const qr = qrcode(0, "L");
    qr.addData(text, "Byte");
    qr.make();
    const n = qr.getModuleCount();
    return Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => qr.isDark(r, c)));
  } catch {
    return null; // "code length overflow"
  }
}

/** QR code em SVG (sem HTML injetado). */
export function QrCode({ matrix, label }: { matrix: boolean[][]; label: string }) {
  const n = matrix.length;
  const margin = 4;
  let d = "";
  matrix.forEach((row, r) => row.forEach((dark, c) => dark && (d += `M${c + margin} ${r + margin}h1v1h-1z`)));
  return (
    <svg viewBox={`0 0 ${n + margin * 2} ${n + margin * 2}`} role="img" aria-label={label} className="h-auto w-full max-w-72 bg-white" shapeRendering="crispEdges">
      <path d={d} fill="#000" />
    </svg>
  );
}
