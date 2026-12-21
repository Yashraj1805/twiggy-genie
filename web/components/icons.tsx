export function GenieMark({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path
        d="M12 3.5c-.4 2.3-2.6 3.4-2.6 6a2.6 2.6 0 0 0 5.2 0c0-1.1-.5-1.9-.9-2.6.4 1.5-.4 2.3-.8 2.3-.5 0-.7-.5-.4-1.1.8-1.3 0-3-.5-4.6Z"
        fill="currentColor"
      />
      <path
        d="M7 15.2c1.4 1 3 1.5 5 1.5s3.6-.5 5-1.5"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        opacity="0.9"
      />
    </svg>
  );
}

export function BagIcon({ className }: { className?: string }) {
  return (
    <svg className={className} width="22" height="22" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path
        d="M7 8V6.5a5 5 0 0 1 10 0V8"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <path
        d="M5.5 8h13l.9 11.2a2 2 0 0 1-2 2.3H6.6a2 2 0 0 1-2-2.3L5.5 8Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function BoltIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M13 3 5 13.5h5.5L10 21l8-11h-5.5L13 3Z" fill="currentColor" />
    </svg>
  );
}

export function ShieldIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path
        d="M12 3 5 5.5v5.3c0 4.6 3 7.9 7 9.2 4-1.3 7-4.6 7-9.2V5.5L12 3Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path d="m9.2 12.1 2 2 3.6-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function PulseIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path
        d="M3 12h3.5l1.8-5 3 10 2.2-7.5L15 12h6"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
