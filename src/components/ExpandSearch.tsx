import { Search } from 'lucide-react';

interface ExpandSearchProps {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
}

// A round search button that opens as you hover over or tap it, and stays open while it holds text.
export default function ExpandSearch({ value, onChange, placeholder }: ExpandSearchProps) {
  return (
    <label className="xsearch">
      <span className="xs-box">
        <span className="xs-icon"><Search size={18} /></span>
        <input
          type="text" value={value} onChange={e => onChange(e.target.value)}
          placeholder={placeholder} aria-label={placeholder} autoComplete="off"
        />
      </span>
    </label>
  );
}
