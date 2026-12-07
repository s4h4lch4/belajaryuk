import React from 'react';

export function SvgFrame({
  svg,
  imageUrl,
  alt = 'Ilustrasi soal figural',
  compact = false,
}: {
  svg?: string | null;
  imageUrl?: string | null;
  alt?: string;
  compact?: boolean;
}) {
  if (!svg && !imageUrl) return null;

  const isWide = Boolean(svg && /viewBox=['"]0 0 320 80['"]/.test(svg));
  const isSquareOption = !isWide && (compact || Boolean(svg && /viewBox=['"]0 0 80 80['"]/.test(svg)));

  return (
    <div
      className={`svg-figural-box bg-white border border-[#e4e4e4] rounded-[10px] max-w-full ${
        isSquareOption ? 'w-[100px] p-2' : 'w-full max-w-[480px] p-3'
      }`}
    >
      {svg ? (
        <div
          className="w-full"
          role="img"
          aria-label={alt}
          dangerouslySetInnerHTML={{ __html: svg }}
        />
      ) : imageUrl ? (
        <img
          src={imageUrl}
          alt={alt}
          width={isSquareOption ? 80 : 320}
          height={80}
          className="w-full h-auto rounded"
        />
      ) : null}
    </div>
  );
}
