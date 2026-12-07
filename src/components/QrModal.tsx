import { useEffect, useMemo } from "react";
import qrcode from "qrcode-generator";
import { X } from "lucide-react";
import { formatCode } from "../lib/format";

/** Öğrencinin okuttuğunda doğrudan derse katıldığı adres. Kod sadece # sonrasında durur, sunucuya gitmez. */
export function joinUrl(code: string) {
  return `${location.origin}${location.pathname}#/k/${code}`;
}

/** Projeksiyonda gösterilecek tam ekran QR. Arka sıradan okunacak büyüklükte, kod altında yazılı. */
export function QrModal({ courseName, code, onClose }: { courseName: string; code: string; onClose: () => void }) {
  const svg = useMemo(() => {
    const qr = qrcode(0, "M");
    qr.addData(joinUrl(code));
    qr.make();
    return qr.createSvgTag({ cellSize: 8, margin: 2, scalable: true });
  }, [code]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    document.documentElement.requestFullscreen?.().catch(() => {});
    return () => {
      window.removeEventListener("keydown", onKey);
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    };
  }, [onClose]);

  const host = location.host;

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-[3vh] bg-white p-6 text-center" role="dialog" aria-modal="true" aria-label="Ders kodu QR">
      <button className="btn-icon absolute right-4 top-4" onClick={onClose} aria-label="Kapat" title="Kapat (Esc)">
        <X className="h-5 w-5" />
      </button>
      <p className="max-w-[90vw] truncate text-[clamp(1.25rem,3.5vh,2.5rem)] font-semibold tracking-tight">{courseName}</p>
      <div className="aspect-square w-[min(62vh,80vw)] [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} />
      <p className="font-mono text-[clamp(2rem,8vh,5.5rem)] leading-none tracking-[0.2em] tabular-nums">{formatCode(code)}</p>
      <p className="text-[clamp(0.875rem,2vh,1.25rem)] text-zinc-500">Telefon kameranızla okutun · ya da {host} adresine girip kodu yazın</p>
    </div>
  );
}
