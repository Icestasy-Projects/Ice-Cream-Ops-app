import type { LucideIcon } from 'lucide-react';

interface ScreenHeaderProps {
  icon: LucideIcon;
  iconColor?: string;
  title: string;
  description: string;
}

export default function ScreenHeader({ icon: Icon, iconColor = 'text-brand-600', title, description }: ScreenHeaderProps) {
  return (
    <div className="mb-6">
      <div className="flex items-center gap-3.5 mb-2">
        <span className="shrink-0 w-12 h-12 rounded-2xl bg-brand-100 flex items-center justify-center">
          <Icon size={24} className={iconColor} strokeWidth={1.8} />
        </span>
        <h1 className="page-title title-in">{title}</h1>
      </div>
      <p className="text-gray-500 text-[15px] leading-relaxed max-w-2xl title-in title-in-late">{description}</p>
    </div>
  );
}
