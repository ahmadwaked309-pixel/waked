import type { ProverbEmblemId } from '../types/show.ts';

interface ProverbEmblemProps {
  id: ProverbEmblemId;
  className?: string;
}

export function ProverbEmblem({ id, className = 'w-6 h-6' }: ProverbEmblemProps) {
  const common = {
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.5,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    className,
    'aria-hidden': true,
  };

  switch (id) {
    case 'tea':
      return (
        <svg {...common}>
          <path d="M5 10h10l-1.2 8.2a2 2 0 0 1-2 1.8H8.2a2 2 0 0 1-2-1.8L5 10Z" />
          <path d="M15 11.5h2a2.5 2.5 0 0 1 0 5h-2.5" />
          <path d="M8 6.5c0-1 .8-1.5.8-2.5" />
          <path d="M12 6.5c0-1 .8-1.5.8-2.5" />
          <path d="M4 21h12" />
        </svg>
      );
    case 'kohl':
      return (
        <svg {...common}>
          <path d="M2.5 12s3.5-5.5 9.5-5.5S21.5 12 21.5 12s-3.5 5.5-9.5 5.5S2.5 12 2.5 12Z" />
          <circle cx="12" cy="12" r="2.7" />
          <path d="m17 4-3 3" />
          <path d="M18.5 5.5 17 4" />
        </svg>
      );
    case 'bald_exam':
      return (
        <svg {...common}>
          <rect x="4" y="3.5" width="16" height="17" rx="2" />
          <path d="M8 8h8" />
          <path d="M8 12h6" />
          <path d="M8 16h3" />
          <path d="M15.5 14.5v2" />
          <circle cx="15.5" cy="18.2" r="0.5" fill="currentColor" />
        </svg>
      );
    case 'goat':
      return (
        <svg {...common}>
          <path d="M3.5 14.5c2.5-3.5 5.5-4.5 8.5-2.5 3-2 6-1 8.5 2.5" />
          <path d="M8 9.5c-.5-2.2.8-4 2.5-4.8" />
          <path d="M16 9.5c.5-2.2-.8-4-2.5-4.8" />
          <path d="M9.5 16.5 12 19l2.5-2.5" />
        </svg>
      );
    case 'maqluba':
      return (
        <svg {...common}>
          <path d="M5 17h14l-1.8-6.5a2 2 0 0 0-1.9-1.5H8.7a2 2 0 0 0-1.9 1.5L5 17Z" />
          <path d="M3.5 17h17" />
          <path d="M6 20h12" />
          <path d="M9.5 6c0-1 .7-1.4.7-2.2" />
          <path d="M14 6c0-1 .7-1.4.7-2.2" />
        </svg>
      );
    case 'drum':
      return (
        <svg {...common}>
          <ellipse cx="12" cy="7" rx="7" ry="2.8" />
          <path d="M5 7c0 4 2.2 6.5 3 10.5.3 1.4 1.8 2.5 4 2.5s3.7-1.1 4-2.5c.8-4 3-6.5 3-10.5" />
          <path d="m7 9.5 10 3.5" />
          <path d="m17 9.5-10 3.5" />
        </svg>
      );
    case 'water':
      return (
        <svg {...common}>
          <path d="M12 3.5s5.5 6.2 5.5 10.2a5.5 5.5 0 1 1-11 0C6.5 9.7 12 3.5 12 3.5Z" />
          <path d="M9.5 14.2a2.6 2.6 0 0 0 2.6 2.5" />
        </svg>
      );
    case 'mirror':
      return (
        <svg {...common}>
          <rect x="5" y="3" width="14" height="18" rx="7" />
          <path d="m10 8 4 4-2 2.5 2.5 2.5" />
        </svg>
      );
    case 'scandal':
      return (
        <svg {...common}>
          <ellipse cx="12" cy="14.5" rx="8" ry="4" />
          <path d="M6.5 13v-2a5.5 3 0 0 1 11 0v2" />
          <path d="M12 3.5v2" />
          <path d="m6.5 5.5 1.2 1.2" />
          <path d="m17.5 5.5-1.2 1.2" />
        </svg>
      );
    case 'trophy':
      return (
        <svg {...common}>
          <path d="M7 4h10v5a5 5 0 0 1-10 0V4Z" />
          <path d="M7 6H4.5a2 2 0 0 0 0 4H7" />
          <path d="M17 6h2.5a2 2 0 0 1 0 4H17" />
          <path d="M12 14v4" />
          <path d="M8.5 20h7" />
        </svg>
      );
  }
}
