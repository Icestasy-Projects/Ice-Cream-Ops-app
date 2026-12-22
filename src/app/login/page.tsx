'use client';
import { useState, useEffect } from 'react';
import { createClient } from '@/lib/supabase';
import { useRouter } from 'next/navigation';
import { IceCream } from 'lucide-react';

export default function LoginPage() {
  const supabase = createClient();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_IN') router.push('/dashboard');
    });
    return () => subscription.unsubscribe();
  }, [supabase, router]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) {
      setError(error.message);
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-canvas p-4">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <span className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-brand-600 flex items-center justify-center text-white shadow-[0_10px_24px_-10px_rgb(var(--plum-600)/.8)]"><IceCream size={30} strokeWidth={1.8} /></span>
          <h1 className="page-title">Icestasy Ops</h1>
          <p className="text-gray-500 mt-2">Sign in to manage kitchen &amp; factory operations</p>
        </div>
        <div className="card !p-6 space-y-4 shadow-[0_18px_40px_-20px_rgba(33,23,31,.25)]">
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="label-text block mb-1.5">Email address</label>
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="you@icestasy.com"
                className="input-field"
                required
                autoComplete="email"
                autoFocus
              />
            </div>
            <div>
              <label className="label-text block mb-1.5">Password</label>
              <input
                type="password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="••••••••"
                className="input-field"
                required
                autoComplete="current-password"
              />
            </div>
            {error && (
              <p className="text-sm font-bold text-red-700 bg-red-100 rounded-xl px-4 py-2.5">{error}</p>
            )}
            <button
              type="submit"
              disabled={loading}
              className="btn-primary w-full"
            >
              {loading ? 'Signing in…' : 'Sign in'}
            </button>
          </form>
          <p className="text-center text-xs text-gray-400">
            Contact your administrator if you need access.
          </p>
        </div>
      </div>
    </div>
  );
}
