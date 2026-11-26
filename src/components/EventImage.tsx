import { useState } from 'react';
import { Calendar } from 'lucide-react';
import { isSafeImageUrl } from '../utils/formatters';

export function EventImage({
  src,
  alt,
  className = '',
}: {
  src?: string;
  alt: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const valid = isSafeImageUrl(src) && !failed;

  if (!valid) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-slate-200 via-slate-100 to-indigo-100 dark:from-slate-800 dark:via-slate-900 dark:to-indigo-950 text-slate-500 dark:text-slate-400 p-4 ${className}`}
      >
        <Calendar className="h-8 w-8 mb-2 opacity-60" />
        <span className="text-xs font-medium text-center line-clamp-2 max-w-[180px]">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-cover ${className}`}
    />
  );
}
