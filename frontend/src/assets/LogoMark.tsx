interface LogoMarkProps {
  className?: string;
}

/**
 * Geometric vector brand mark representing stacked inventory shelves.
 */
export function LogoMark({ className = 'h-7 w-7' }: LogoMarkProps) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="32" height="32" rx="7" fill="#334155" />
      <path
        d="M8 11.5L16 7.5L24 11.5L16 15.5L8 11.5Z"
        stroke="#FFFFFF"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      <path
        d="M8 16.5L16 20.5L24 16.5"
        stroke="#34D399"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M8 21L16 25L24 21"
        stroke="#CBD5E1"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
