'use client';
import { useEffect, useRef } from 'react';
import { decodeText, rollNumber } from '@/lib/motion';

// Text that scrambles into place once when it appears.
export function Decode({ text, className, as: Tag = 'span' }: { text: string; className?: string; as?: 'span' | 'h1' | 'h2' }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    return decodeText(ref.current, text);
  }, [text]);
  // Server and first paint show the final text, so nothing flashes or shifts.
  return <Tag ref={ref as never} className={className}>{text}</Tag>;
}

// A number whose digits roll up to their value.
export function Odometer({ text, className }: { text: string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const prev = useRef('');
  useEffect(() => {
    if (!ref.current) return;
    rollNumber(ref.current, text, prev.current);
    prev.current = text;
  }, [text]);
  return <span ref={ref} className={className}>{text}</span>;
}
