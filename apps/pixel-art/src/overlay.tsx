import { useEffect, useState, type ReactNode } from 'react';

// a panel that rises in, and stays mounted long enough to leave the same way
export function Overlay({ open, className = 'z-10', children }: { open: boolean; className?: string; children: () => ReactNode }) {
  const [kept, setKept] = useState(open);
  useEffect(() => {
    if (open) return void setKept(true);
    const t = setTimeout(() => setKept(false), 180);
    return () => clearTimeout(t);
  }, [open]);
  if (!open && !kept) return null;
  return (
    <div className={`overlay absolute inset-0 ${className}`} data-leaving={open ? undefined : ''}>
      {children()}
    </div>
  );
}
