import type { ReactNode, SVGProps } from 'react';

export interface IconProps {
  size?: number;
  className?: string;
}

function Svg({ size = 20, className, children, ...rest }: IconProps & { children: ReactNode } & SVGProps<SVGSVGElement>) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.1}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={className}
      {...rest}
    >
      {children}
    </svg>
  );
}

export function IconBubble(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M4.2 4.5h15.6a1.7 1.7 0 0 1 1.7 1.7v8.6a1.7 1.7 0 0 1-1.7 1.7h-7.4l-4.9 3.7v-3.7H4.2a1.7 1.7 0 0 1-1.7-1.7V6.2a1.7 1.7 0 0 1 1.7-1.7z" />
      <path d="M8 9.6v.2" />
      <path d="M12 9.6v.2" />
      <path d="M16 9.6v.2" />
    </Svg>
  );
}

export function IconStar(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M12 2.8l2.3 6.3 6.4 1.2-4.8 4.5 1.3 6.4L12 17.8l-5.2 3.4 1.3-6.4-4.8-4.5 6.4-1.2z" />
    </Svg>
  );
}

export function IconBookmark(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M6.5 3.5h11a1 1 0 0 1 1 1V21l-6.5-4.3L5.5 21V4.5a1 1 0 0 1 1-1z" />
    </Svg>
  );
}

export function IconLayers(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M12 3l9 5-9 5-9-5 9-5z" />
      <path d="M3 12.5l9 5 9-5" />
      <path d="M3 16.5l9 5 9-5" />
    </Svg>
  );
}

export function IconChart(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M4 20h16" />
      <path d="M6.5 20v-6" />
      <path d="M12 20V5" />
      <path d="M17.5 20V10" />
    </Svg>
  );
}

export function IconSliders(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M4 7h16" />
      <path d="M4 12h16" />
      <path d="M4 17h16" />
      <circle cx="9" cy="7" r="2.4" fill="var(--paper, #F5EDE0)" />
      <circle cx="15.5" cy="12" r="2.4" fill="var(--paper, #F5EDE0)" />
      <circle cx="8" cy="17" r="2.4" fill="var(--paper, #F5EDE0)" />
    </Svg>
  );
}

export function IconShuffle(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M3.5 7h3.2c2 0 3.3 1 4.4 2.7l2.8 4.6c1.1 1.7 2.4 2.7 4.4 2.7h2.2" />
      <path d="M18 4.5L21 7l-3 2.5" />
      <path d="M3.5 17h3.2c1.2 0 2.1-.4 2.8-1.1" />
      <path d="M13.9 9.1c.7-.7 1.6-1.1 2.8-1.1h2.2" />
      <path d="M18 14.5L21 17l-3 2.5" />
    </Svg>
  );
}

export function IconCheck(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M4.5 12.5l5 5L19.5 6.8" />
    </Svg>
  );
}

export function IconX(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M6 6l12 12" />
      <path d="M18 6L6 18" />
    </Svg>
  );
}

export function IconCopy(p: IconProps) {
  return (
    <Svg {...p}>
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5 15V6a2 2 0 0 1 2-2h9" />
    </Svg>
  );
}

export function IconTrash(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M4 7h16" />
      <path d="M9.5 7V4h5v3" />
      <path d="M6.5 7l1 13h9l1-13" />
      <path d="M10.2 11v5.5" />
      <path d="M13.8 11v5.5" />
    </Svg>
  );
}

export function IconArrowRight(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M4.5 12h14.5" />
      <path d="M13 6l6 6-6 6" />
    </Svg>
  );
}

export function IconBulb(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M9.2 18h5.6" />
      <path d="M10.2 21h3.6" />
      <path d="M12 3a6.2 6.2 0 0 0-4.1 10.8c.7.6 1.1 1.4 1.1 2.4h6c0-1 .4-1.8 1.1-2.4A6.2 6.2 0 0 0 12 3z" />
    </Svg>
  );
}

export function IconRefresh(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M20 11.5A8 8 0 0 0 5.2 8" />
      <path d="M4.5 4v4.5H9" />
      <path d="M4 12.5A8 8 0 0 0 18.8 16" />
      <path d="M19.5 20v-4.5H15" />
    </Svg>
  );
}

export function IconThumbUp(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M7.5 11.2v8.8H4.6a1 1 0 0 1-1-1v-6.8a1 1 0 0 1 1-1h2.9z" />
      <path d="M7.5 11.2l3.7-6.8c1.3 0 2.2.9 2.2 2.2v3.7h4.9a2 2 0 0 1 2 2.4l-1.2 5.8a2 2 0 0 1-2 1.5H7.5" />
    </Svg>
  );
}

export function IconThumbDown(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M16.5 12.8V4h2.9a1 1 0 0 1 1 1v6.8a1 1 0 0 1-1 1h-2.9z" />
      <path d="M16.5 12.8l-3.7 6.8c-1.3 0-2.2-.9-2.2-2.2v-3.7H5.7a2 2 0 0 1-2-2.4l1.2-5.8a2 2 0 0 1 2-1.5h9.6" />
    </Svg>
  );
}

export function IconDownload(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M12 4v11" />
      <path d="M7 11l5 5 5-5" />
      <path d="M5 20h14" />
    </Svg>
  );
}

export function IconUpload(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M12 16V5" />
      <path d="M7 9l5-5 5 5" />
      <path d="M5 20h14" />
    </Svg>
  );
}

export function IconEye(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
      <circle cx="12" cy="12" r="3" />
    </Svg>
  );
}

export function IconEyeOff(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M4 4l16 16" />
      <path d="M9.9 6.1A9.6 9.6 0 0 1 12 5.8c6 0 9.5 6.2 9.5 6.2a17 17 0 0 1-3.2 3.9" />
      <path d="M6.4 7.5A16.4 16.4 0 0 0 2.5 12s3.5 6.2 9.5 6.2c1.5 0 2.9-.3 4.1-.9" />
      <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
    </Svg>
  );
}

export function IconFlame(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M12 3c1 3 5 4.5 5 9a5 5 0 0 1-10 0c0-1.6.6-2.8 1.5-3.9.2 1.4 1 2.2 1.9 2.7C10 8.6 10.5 5.5 12 3z" />
    </Svg>
  );
}

export function IconLock(p: IconProps) {
  return (
    <Svg {...p}>
      <rect x="5" y="10.5" width="14" height="10" rx="2" />
      <path d="M8.2 10.5V7.8a3.8 3.8 0 0 1 7.6 0v2.7" />
    </Svg>
  );
}

export function IconChevron(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M6 9l6 6 6-6" />
    </Svg>
  );
}

export function IconInfo(p: IconProps) {
  return (
    <Svg {...p}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5.5" />
      <path d="M12 7.6v.2" />
    </Svg>
  );
}

export function IconMoon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M20.2 14.3A8.4 8.4 0 0 1 9.7 3.8a8.5 8.5 0 1 0 10.5 10.5z" />
    </Svg>
  );
}

export function IconSun(p: IconProps) {
  return (
    <Svg {...p}>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2.3" />
      <path d="M12 19.2v2.3" />
      <path d="M2.5 12h2.3" />
      <path d="M19.2 12h2.3" />
      <path d="M5.2 5.2l1.6 1.6" />
      <path d="M17.2 17.2l1.6 1.6" />
      <path d="M5.2 18.8l1.6-1.6" />
      <path d="M17.2 6.8l1.6-1.6" />
    </Svg>
  );
}

/** Фирменный знак: «взрыв» с восклицательным знаком. */
export function BrandMark({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" aria-hidden="true" focusable="false">
      <g transform="translate(256 262) rotate(-9)">
        <polygon
          points="14,16 124,29 203,-28 211,94 329,151 229,211 271,326 150,276 69,368 45,244 -78,190 36,123 5,3"
          fill="var(--brand-shadow, #1E223D)"
        />
        <polygon
          points="0,0 110,13 189,-44 197,78 315,135 215,195 257,310 136,260 55,352 31,228 -92,174 22,107 -9,-13"
          fill="var(--brand-main, #F54F1B)"
          stroke="var(--brand-stroke, #1E223D)"
          strokeWidth="16"
          strokeLinejoin="round"
        />
        <circle cx="0" cy="0" r="84" fill="var(--brand-spark, #E6D5B7)" stroke="var(--brand-stroke, #1E223D)" strokeWidth="14" />
        <line x1="0" y1="-44" x2="0" y2="-2" stroke="var(--brand-mark, #1E223D)" strokeWidth="36" strokeLinecap="round" />
        <circle cx="0" cy="46" r="20" fill="var(--brand-mark, #1E223D)" />
      </g>
    </svg>
  );
}
