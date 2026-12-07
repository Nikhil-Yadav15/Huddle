export default function HuddleMark({ size = 28, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      <rect width="32" height="32" rx="8" fill="var(--color-accent)" />
      <path
        d="M16.5 5.5h7a3 3 0 0 1 3 3v4a3 3 0 0 1-3 3h-1v3l-3.5-3h-2.5a3 3 0 0 1-3-3v-4a3 3 0 0 1 3-3Z"
        fill="var(--color-accent-hover)"
      />
      <path
        d="M8.5 10h8a3.5 3.5 0 0 1 3.5 3.5v5a3.5 3.5 0 0 1-3.5 3.5H13l-4.5 4v-4H8.5A3.5 3.5 0 0 1 5 18.5v-5A3.5 3.5 0 0 1 8.5 10Z"
        fill="var(--color-on-accent)"
      />
      <circle cx="9.5" cy="16" r="1.25" fill="var(--color-accent-solid)" />
      <circle cx="13.5" cy="16" r="1.25" fill="var(--color-accent-solid)" />
      <circle cx="17.5" cy="16" r="1.25" fill="var(--color-accent-solid)" />
    </svg>
  );
}
