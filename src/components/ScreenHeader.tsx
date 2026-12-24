import type { LucideIcon } from 'lucide-react';

interface ScreenHeaderProps {
  title: string;
  /** Buttons shown on the right of the title. */
  actions?: React.ReactNode;
  /** Pages still pass these; the title row no longer shows them. */
  icon?: LucideIcon;
  iconColor?: string;
  description?: string;
}

export default function ScreenHeader({ title, actions }: ScreenHeaderProps) {
  return (
    <div className="page-head">
      <h1 className="page-title title-in">{title}</h1>
      {actions && <div className="page-actions">{actions}</div>}
    </div>
  );
}
