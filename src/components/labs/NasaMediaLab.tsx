import React, { useEffect, useState } from 'react';
import { fetchNasaImage, NasaMediaItem } from '../../services/nasaMedia';

interface NasaMediaLabProps {
  query: string;
  caption: string;
}

export const NasaMediaLab: React.FC<NasaMediaLabProps> = ({ query, caption }) => {
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [media, setMedia] = useState<NasaMediaItem | null>(null);

  const [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    setStatus('loading');
    fetchNasaImage(query).then((res) => {
      if (!active) return;
      if (res) {
        setMedia(res);
        setStatus('ready');
      } else {
        setStatus('failed');
      }
    });
    return () => {
      active = false;
    };
  }, [query, attempt]);

  if (status === 'failed') {
    return <div className="my-3 text-sm">NASA image unavailable · <button className="underline cursor-pointer" onClick={() => retry(n => n + 1)}>Retry image</button></div>;
  }

  return (
    <figure
      data-testid="lab-media"
      className="my-5 rounded-3xl bg-[var(--m3e-sys-color-surface-container)] text-[var(--m3e-sys-color-on-surface)] overflow-hidden"
    >
      <div className="relative h-[clamp(180px,32vh,350px)] w-full bg-[var(--m3e-sys-color-surface-container-low)] overflow-hidden">
        {status === 'loading' && (
          <div className="w-full h-full flex flex-col items-center justify-center gap-3 text-xs font-mono text-[var(--m3e-sys-color-on-surface-variant)]">
            <span>Fetching NASA archival plate: {query}…</span>
          </div>
        )}
        {status === 'ready' && media && (
          <img
            src={media.imageUrl}
            alt={caption || media.title}
            referrerPolicy="no-referrer"
            onError={() => setStatus('failed')}
            className="w-full h-full object-contain"
          />
        )}
      </div>
      <figcaption className="px-5 py-3 bg-[var(--m3e-sys-color-surface-container-high)]/55 flex flex-wrap items-baseline justify-between gap-2 text-xs">
        <span className="text-[var(--m3e-sys-color-on-surface)] font-medium">
           {media && <a href={'https://images.nasa.gov/details/' + encodeURIComponent(media.nasaId)} target="_blank" rel="noreferrer" className="underline">{media.title}</a>}
        </span>
        {media && (
          <span className="font-mono text-[11px] text-[var(--m3e-sys-color-on-surface-variant)]">
            {media.center}
            {media.dateCreated ? ` · ${media.dateCreated}` : ''}
          </span>
        )}
      </figcaption>
    </figure>
  );
};