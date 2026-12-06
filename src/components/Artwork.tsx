import React, {useState} from 'react';
import {Disc3, Music2} from 'lucide-react';

interface ArtworkProps {
  src?: string;
  alt: string;
  sizeClass?: string;
  radiusClass?: string;
  iconSize?: number;
  isLocal?: boolean;
}

export const Artwork: React.FC<ArtworkProps> = ({
  src,
  alt,
  sizeClass = 'w-12 h-12',
  radiusClass = 'rounded-xl',
  iconSize = 20,
  isLocal = false,
}) => {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        aria-label={alt}
        className={`${sizeClass} ${radiusClass} shrink-0 flex items-center justify-center bg-gradient-to-br from-emerald-500/20 via-[#121915] to-[#0B0E0C] border border-emerald-500/20 text-emerald-400`}
      >
        {isLocal ? <Disc3 size={iconSize} /> : <Music2 size={iconSize} />}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${sizeClass} ${radiusClass} shrink-0 object-cover bg-[#161B18]`}
    />
  );
};
