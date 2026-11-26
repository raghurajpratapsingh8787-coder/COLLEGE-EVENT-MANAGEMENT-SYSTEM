import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import jsQR from 'jsqr';
import { Camera, CameraOff, Upload, CheckCircle2, AlertTriangle, QrCode } from 'lucide-react';
import { apiFetch, ApiError } from '../services/api';
import { useToast } from '../context/ToastContext';
import { PageTransition } from '../animations/motion';
import { formatDateTime } from '../utils/formatters';
import type { AttendanceRecord, CampusEvent } from '../types';

export function QrCheckInPage() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [selectedEventId, setSelectedEventId] = useState('');
  const [tokenInput, setTokenInput] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [lastResult, setLastResult] = useState<{
    ok: boolean;
    message: string;
    studentName?: string;
    ticketCode?: string;
  } | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const { data: eventsData } = useQuery({
    queryKey: ['events', 'checkin-select'],
    queryFn: () => apiFetch<{ events: CampusEvent[] }>('/api/events?scope=manage&limit=100'),
  });

  const events = eventsData?.events || [];

  useEffect(() => {
    if (!selectedEventId && events.length > 0) {
      const active = events.find((e) => e.status === 'registration_open') || events[0];
      setSelectedEventId(active._id);
    }
  }, [events, selectedEventId]);

  const selectedEvent = events.find((e) => e._id === selectedEventId) || null;

  const { data: attendanceData } = useQuery({
    queryKey: ['attendance', selectedEventId],
    queryFn: () =>
      apiFetch<{ attendance: AttendanceRecord[] }>(
        `/api/attendance?eventId=${encodeURIComponent(selectedEventId)}`
      ),
    enabled: Boolean(selectedEventId),
  });

  const checkInMutation = useMutation({
    mutationFn: (payload: { eventId: string; tokenOrCode: string; method: 'qr_scan' | 'manual_token' }) =>
      apiFetch<{
        ticket: { ticketCode: string };
        registration: { studentName: string; studentId: string };
      }>('/api/attendance/check-in', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: (res) => {
      setTokenInput('');
      setLastResult({
        ok: true,
        message: `Checked in ${res.registration.studentName} (${res.registration.studentId})`,
        studentName: res.registration.studentName,
        ticketCode: res.ticket.ticketCode,
      });
      showToast('Ticket verified & attendance marked', 'success');
      queryClient.invalidateQueries({ queryKey: ['attendance'] });
      queryClient.invalidateQueries({ queryKey: ['events'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
    },
    onError: (err) => {
      const msg = err instanceof ApiError ? err.message : 'Check-in rejected';
      setLastResult({ ok: false, message: msg });
      showToast(msg, 'error');
    },
  });

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCameraActive(false);
  };

  useEffect(() => {
    if (!cameraActive || !selectedEventId) return;
    let cancelled = false;
    let rafId = 0;

    async function startStream() {
      try {
        setCameraError('');
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }

        const scanFrame = () => {
          if (cancelled || !videoRef.current || !canvasRef.current) return;
          const video = videoRef.current;
          const canvas = canvasRef.current;
          if (video.readyState === video.HAVE_ENOUGH_DATA) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
              const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
              const decoded = jsQR(imgData.data, imgData.width, imgData.height);
              if (decoded?.data && !checkInMutation.isPending) {
                stopCamera();
                checkInMutation.mutate({
                  eventId: selectedEventId,
                  tokenOrCode: decoded.data,
                  method: 'qr_scan',
                });
                return;
              }
            }
          }
          rafId = requestAnimationFrame(scanFrame);
        };

        rafId = requestAnimationFrame(scanFrame);
      } catch {
        setCameraError('Camera access unavailable. Use QR image upload or manual ticket verification.');
        setCameraActive(false);
      }
    }

    startStream();
    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      stopCamera();
    };
  }, [cameraActive, selectedEventId]);

  const handleImageScan = (file: File) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0);
        const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(data.data, data.width, data.height);
        URL.revokeObjectURL(url);
        if (decoded?.data && selectedEventId) {
          checkInMutation.mutate({
            eventId: selectedEventId,
            tokenOrCode: decoded.data,
            method: 'qr_scan',
          });
        } else {
          showToast('No QR code detected in the selected image', 'error');
        }
      }
    };
    img.src = url;
  };

  return (
    <PageTransition>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              QR Ticket Check-In Station
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Cryptographically verify student QR passes and prevent duplicate or forged check-ins.
            </p>
          </div>
          <select
            aria-label="Select event for check-in"
            value={selectedEventId}
            onChange={(e) => setSelectedEventId(e.target.value)}
            className="px-3.5 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
          >
            {events.map((ev) => (
              <option key={ev._id} value={ev._id}>
                {ev.eventCode} — {ev.title}
              </option>
            ))}
          </select>
        </div>

        {/* Live Event Attendance Metrics */}
        {selectedEvent && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <p className="text-xs text-slate-500">Checked-In Attendees</p>
              <p className="font-display text-2xl font-bold font-mono tabular-nums mt-1">
                {selectedEvent.attendedCount}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <p className="text-xs text-slate-500">Confirmed Registrations</p>
              <p className="font-display text-2xl font-bold font-mono tabular-nums mt-1">
                {selectedEvent.registeredCount}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <p className="text-xs text-slate-500">Turnout Rate</p>
              <p className="font-display text-2xl font-bold font-mono tabular-nums mt-1">
                {selectedEvent.registeredCount > 0
                  ? Math.round((selectedEvent.attendedCount / selectedEvent.registeredCount) * 100)
                  : 0}
                %
              </p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Scanner & Verification Panel */}
          <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold flex items-center gap-2">
                <QrCode className="h-4 w-4 text-indigo-500" />
                Scan or Verify Ticket
              </h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => (cameraActive ? stopCamera() : setCameraActive(true))}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  {cameraActive ? <CameraOff className="h-3.5 w-3.5" /> : <Camera className="h-3.5 w-3.5" />}
                  {cameraActive ? 'Stop Camera' : 'Start Camera'}
                </button>
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
                  <Upload className="h-3.5 w-3.5" />
                  Scan Image
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleImageScan(f);
                    }}
                  />
                </label>
              </div>
            </div>

            {cameraActive && (
              <div className="rounded-lg overflow-hidden bg-slate-950 border border-slate-800 aspect-video relative">
                <video ref={videoRef} className="w-full h-full object-cover" muted playsInline />
                <canvas ref={canvasRef} className="hidden" />
              </div>
            )}

            {cameraError && (
              <p className="text-xs text-amber-600 dark:text-amber-400">{cameraError}</p>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!selectedEventId || !tokenInput.trim()) return;
                checkInMutation.mutate({
                  eventId: selectedEventId,
                  tokenOrCode: tokenInput.trim(),
                  method: 'manual_token',
                });
              }}
              className="space-y-3"
            >
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Ticket Code or Signed QR Token
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                  placeholder="QDR-XXXXXX or paste signed QR token"
                  className="flex-1 px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
                <button
                  type="submit"
                  disabled={checkInMutation.isPending || !selectedEventId}
                  className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium whitespace-nowrap"
                >
                  Verify & Check In
                </button>
              </div>
            </form>

            {lastResult && (
              <div
                className={`p-4 rounded-lg border flex items-start gap-3 ${
                  lastResult.ok
                    ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200'
                    : 'border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 text-rose-800 dark:text-rose-200'
                }`}
              >
                {lastResult.ok ? (
                  <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" />
                )}
                <div className="text-sm">
                  <p className="font-semibold">{lastResult.ok ? 'Admission Verified' : 'Check-In Blocked'}</p>
                  <p className="text-xs mt-0.5">{lastResult.message}</p>
                </div>
              </div>
            )}
          </div>

          {/* Live Check-In Log */}
          <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <h2 className="font-display text-base font-semibold">Recent Verified Check-Ins</h2>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-80 overflow-y-auto">
              {(attendanceData?.attendance || []).map((rec) => (
                <div key={rec._id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{rec.registrationId?.studentName}</p>
                    <p className="text-xs font-mono text-slate-500">
                      {rec.ticketId?.ticketCode} · {rec.registrationId?.studentId}
                    </p>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-slate-400 shrink-0">
                    {formatDateTime(rec.checkedInAt)}
                  </span>
                </div>
              ))}
              {(attendanceData?.attendance?.length || 0) === 0 && (
                <p className="py-8 text-center text-xs text-slate-500">
                  No check-ins recorded for this event yet.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </PageTransition>
  );
}
