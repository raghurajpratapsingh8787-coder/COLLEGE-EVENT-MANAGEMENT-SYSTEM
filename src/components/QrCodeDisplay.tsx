import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { jsPDF } from 'jspdf';
import { Download, Copy, Check } from 'lucide-react';
import { formatEventDate } from '../utils/formatters';

interface QrTicketProps {
  ticketCode: string;
  signedToken: string;
  eventTitle: string;
  eventCode: string;
  venue: string;
  eventDate: string;
  startTime: string;
  studentName: string;
  studentId: string;
  status: string;
}

export function QrCodeDisplay(props: QrTicketProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(props.signedToken, {
      width: 240,
      margin: 2,
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [props.signedToken]);

  const handleCopyToken = async () => {
    try {
      await navigator.clipboard.writeText(props.signedToken);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleDownloadPdf = () => {
    const doc = new jsPDF({ unit: 'pt', format: 'a5' });
    doc.setFillColor(15, 23, 42);
    doc.rect(0, 0, 420, 95, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFontSize(18);
    doc.text('QUADRA DIGITAL PASS', 28, 42);
    doc.setFontSize(10);
    doc.setTextColor(148, 163, 184);
    doc.text(`${props.eventCode} · OFFICIAL CAMPUS ADMISSION`, 28, 64);

    doc.setTextColor(15, 23, 42);
    doc.setFontSize(15);
    doc.text(props.eventTitle.slice(0, 48), 28, 130);

    doc.setFontSize(10);
    doc.setTextColor(71, 85, 105);
    doc.text(`Date: ${formatEventDate(props.eventDate)} at ${props.startTime}`, 28, 154);
    doc.text(`Venue: ${props.venue}`, 28, 172);

    doc.setDrawColor(226, 232, 240);
    doc.line(28, 192, 392, 192);

    doc.setTextColor(15, 23, 42);
    doc.setFontSize(11);
    doc.text(`Attendee: ${props.studentName}`, 28, 218);
    doc.text(`Student ID: ${props.studentId}`, 28, 238);
    doc.text(`Ticket ID: ${props.ticketCode}`, 28, 258);
    doc.text(`Status: ${props.status.toUpperCase()}`, 28, 278);

    if (qrDataUrl) {
      doc.addImage(qrDataUrl, 'PNG', 135, 305, 150, 150);
    }

    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text('Verified cryptographically on check-in. Valid for single entry.', 28, 485);

    doc.save(`${props.ticketCode}-${props.eventCode}.pdf`);
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="p-4 bg-white rounded-xl border border-slate-200">
        {qrDataUrl ? (
          <img
            src={qrDataUrl}
            alt={`QR ticket for ${props.eventTitle}`}
            className="w-48 h-48 block"
          />
        ) : (
          <div className="w-48 h-48 bg-slate-100 animate-pulse rounded" />
        )}
      </div>

      <div className="text-center space-y-1">
        <p className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
          {props.ticketCode}
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {props.studentName} · {props.studentId}
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2 w-full">
        <button
          type="button"
          onClick={handleDownloadPdf}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium transition-colors whitespace-nowrap"
        >
          <Download className="h-3.5 w-3.5" />
          Download PDF Pass
        </button>
        <button
          type="button"
          onClick={handleCopyToken}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium transition-colors whitespace-nowrap"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? 'Token Copied' : 'Copy Signed Token'}
        </button>
      </div>
    </div>
  );
}
