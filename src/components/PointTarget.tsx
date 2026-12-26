import { useEffect, useRef, type ReactNode } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight } from 'lucide-react';

interface PointTargetProps {
  active: boolean;
  direction?: 'left' | 'right' | 'down';
  label?: string;
  hideArrows?: boolean;
  children: ReactNode;
  className?: string;
}

export function PointTarget({
  active,
  direction = 'down',
  label,
  hideArrows = false,
  children,
  className = '',
}: PointTargetProps) {
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (active && ref.current) {
      ref.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [active]);

  return (
    <div
      ref={ref}
      data-active-field={active ? 'true' : undefined}
      className={`rounded-[6px] transition-colors ${
        active ? 'field-guided-highlight p-3 -m-1 border border-[var(--kb-accent)]' : ''
      } ${className}`}
    >
      {active && (
        <div className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-[var(--kb-text)]">
          {!hideArrows && direction === 'left' && <ArrowLeft className="w-4 h-4 text-[var(--kb-accent)]" />}
          {!hideArrows && direction === 'right' && <ArrowRight className="w-4 h-4 text-[var(--kb-accent)]" />}
          {!hideArrows && direction === 'down' && <ArrowDown className="w-4 h-4 text-[var(--kb-accent)]" />}
          <span>{label || 'Active field'}</span>
        </div>
      )}
      {children}
    </div>
  );
}
