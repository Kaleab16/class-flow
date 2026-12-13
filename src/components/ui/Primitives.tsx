import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

// ============================================================================
// Toast Feedback System
// ============================================================================

interface ToastItem {
  id: string;
  tone: 'success' | 'error' | 'info';
  message: string;
}

interface ToastContextValue {
  notify: (message: string, tone?: ToastItem['tone']) => void;
}

const ToastContext = createContext<ToastContextValue>({ notify: () => {} });

export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const notify = useCallback((message: string, tone: ToastItem['tone'] = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, tone, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  return (
    <ToastContext.Provider value={{ notify }}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed bottom-20 right-4 left-4 z-50 flex flex-col items-end gap-2 md:bottom-6 md:left-auto md:max-w-sm"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className="pointer-events-auto flex w-full items-start gap-3 rounded-xl border border-[#E7E0D7] bg-white px-4 py-3 text-sm text-[#111111] shadow-sm"
          >
            {t.tone === 'success' && <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />}
            {t.tone === 'error' && <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />}
            {t.tone === 'info' && <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#EA580C]" />}
            <span className="flex-1 leading-snug">{t.message}</span>
            <button
              type="button"
              onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
              className="rounded p-1 text-[#66615B] hover:bg-[#F2EEE7] hover:text-[#111111]"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

// ============================================================================
// Buttons & Inputs
// ============================================================================

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'accent' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  fullWidth?: boolean;
}

export function Button({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  className = '',
  children,
  ...rest
}: ButtonProps) {
  const variantStyles: Record<NonNullable<ButtonProps['variant']>, string> = {
    primary: 'bg-[#111111] text-[#FAF7F2] hover:bg-[#272523] border border-[#111111]',
    accent: 'bg-[#EA580C] text-white hover:bg-[#D14C08] border border-[#EA580C]',
    secondary: 'bg-[#F2EEE7] text-[#111111] hover:bg-[#E7E0D7] border border-[#E7E0D7]',
    ghost: 'bg-transparent text-[#111111] hover:bg-[#F2EEE7] border border-transparent',
    danger: 'bg-red-700 text-white hover:bg-red-800 border border-red-700',
  };

  const sizeStyles: Record<NonNullable<ButtonProps['size']>, string> = {
    sm: 'min-h-[40px] md:min-h-[36px] px-3 py-1.5 text-xs',
    md: 'min-h-[44px] md:min-h-[40px] px-4 py-2 text-sm',
    lg: 'min-h-[48px] px-5 py-2.5 text-sm',
  };

  return (
    <button
      {...rest}
      className={`inline-flex items-center justify-center gap-2 rounded-xl font-medium whitespace-nowrap shrink-0 transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50 ${variantStyles[variant]} ${sizeStyles[size]} ${fullWidth ? 'w-full' : ''} ${className}`}
    >
      {children}
    </button>
  );
}

interface FieldProps {
  label: string;
  htmlFor: string;
  hint?: string;
  error?: string;
  children: React.ReactNode;
}

export function Field({ label, htmlFor, hint, error, children }: FieldProps) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="block text-xs font-semibold text-[#111111]">
        {label}
      </label>
      {children}
      {hint && !error && <p className="text-xs text-[#66615B]">{hint}</p>}
      {error && <p className="text-xs font-medium text-red-700">{error}</p>}
    </div>
  );
}

export function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={`min-h-[44px] md:min-h-[40px] w-full rounded-xl border border-[#E7E0D7] bg-white px-3.5 py-2 text-sm text-[#111111] placeholder:text-[#66615B]/70 focus:border-[#111111] focus:outline-none ${props.className ?? ''}`}
    />
  );
}

export function Select(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className={`min-h-[44px] md:min-h-[40px] w-full rounded-xl border border-[#E7E0D7] bg-white px-3.5 py-2 text-sm text-[#111111] focus:border-[#111111] focus:outline-none ${props.className ?? ''}`}
    />
  );
}

export function Textarea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...props}
      className={`w-full rounded-xl border border-[#E7E0D7] bg-white px-3.5 py-2.5 text-sm leading-relaxed text-[#111111] placeholder:text-[#66615B]/70 focus:border-[#111111] focus:outline-none ${props.className ?? ''}`}
    />
  );
}

// ============================================================================
// Surfaces, Metadata & Interactive Controls
// ============================================================================

export function Card({
  children,
  className = '',
  padding = 'p-5',
}: {
  children: React.ReactNode;
  className?: string;
  padding?: string;
}) {
  return (
    <div className={`rounded-2xl border border-[#E7E0D7] bg-white ${padding} ${className}`}>
      {children}
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-3 border-b border-[#E7E0D7] pb-5 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0">
        <h1 className="font-display text-2xl font-bold tracking-tight text-[#111111] md:text-[26px]">
          {title}
        </h1>
        {subtitle && (
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[#66615B]">{subtitle}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
}

export function SegmentedTabs<T extends string>({
  items,
  value,
  onChange,
}: {
  items: Array<{ value: T; label: string; count?: number }>;
  value: T;
  onChange: (val: T) => void;
}) {
  return (
    <div
      role="tablist"
      className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-xl border border-[#E7E0D7] bg-[#F2EEE7] p-1"
    >
      {items.map((item) => {
        const active = item.value === value;
        return (
          <button
            key={item.value}
            role="tab"
            aria-selected={active}
            type="button"
            onClick={() => onChange(item.value)}
            className={`min-h-[38px] md:min-h-[34px] rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              active
                ? 'bg-white text-[#111111] shadow-xs'
                : 'text-[#66615B] hover:text-[#111111]'
            }`}
          >
            {item.label}
            {item.count !== undefined && (
              <span className="ml-1.5 font-mono text-[11px] tabular-nums text-[#66615B]">
                {item.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function StatusLabel({
  tone = 'neutral',
  label,
}: {
  tone?: 'neutral' | 'accent' | 'success' | 'warning' | 'danger';
  label: string;
}) {
  const styles: Record<string, string> = {
    neutral: 'text-[#66615B]',
    accent: 'text-[#EA580C]',
    success: 'text-emerald-800',
    warning: 'text-amber-800',
    danger: 'text-red-800',
  };
  return (
    <span className={`inline-flex items-center gap-1.5 font-mono text-xs font-medium ${styles[tone]}`}>
      {label}
    </span>
  );
}

export function Avatar({ name, size = 'md' }: { name: string; size?: 'sm' | 'md' | 'lg' }) {
  const initials = name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

  const sizeCls =
    size === 'sm'
      ? 'h-8 w-8 text-xs'
      : size === 'lg'
        ? 'h-12 w-12 text-base'
        : 'h-9 w-9 text-xs';

  return (
    <div
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-full border border-[#E7E0D7] bg-[#F2EEE7] font-display font-semibold text-[#111111] ${sizeCls}`}
    >
      {initials || 'CF'}
    </div>
  );
}

export function ProgressBar({ value, max = 100, label }: { value: number; max?: number; label?: string }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div className="space-y-1.5">
      {label && (
        <div className="flex items-center justify-between text-xs text-[#66615B]">
          <span>{label}</span>
          <span className="font-mono tabular-nums text-[#111111]">{pct}%</span>
        </div>
      )}
      <div className="h-2 w-full overflow-hidden rounded-full bg-[#F2EEE7]">
        <div
          className="h-full rounded-full bg-[#EA580C] transition-[width] duration-200"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

// ============================================================================
// Dialogs & States
// ============================================================================

export function Dialog({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#111111]/40 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dialog-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full flex-col rounded-t-2xl border border-[#E7E0D7] bg-white sm:max-w-lg sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#E7E0D7] px-5 py-4">
          <div className="min-w-0">
            <h2 id="dialog-title" className="font-display text-lg font-semibold text-[#111111]">
              {title}
            </h2>
            {subtitle && <p className="mt-0.5 text-xs text-[#66615B]">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#66615B] hover:bg-[#F2EEE7] hover:text-[#111111]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#E7E0D7] px-5 py-3.5 pb-safe">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Confirm',
  tone = 'primary',
  busy = false,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmLabel?: string;
  tone?: 'primary' | 'danger' | 'accent';
  busy?: boolean;
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant={tone} onClick={onConfirm} disabled={busy}>
            {busy ? 'Working...' : confirmLabel}
          </Button>
        </>
      }
    >
      <p className="text-sm leading-relaxed text-[#66615B]">{description}</p>
    </Dialog>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-[#E7E0D7] bg-[#FAF7F2]/60 px-6 py-10 text-center">
      <p className="font-display text-base font-semibold text-[#111111]">{title}</p>
      <p className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed text-[#66615B]">{description}</p>
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="rounded-2xl border border-red-200 bg-red-50/60 px-5 py-5">
      <div className="flex items-start gap-3">
        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-700" />
        <div className="flex-1">
          <p className="text-sm font-semibold text-red-900">Unable to load data</p>
          <p className="mt-1 text-sm text-red-800">{message}</p>
          {onRetry && (
            <div className="mt-3">
              <Button size="sm" variant="secondary" onClick={onRetry}>
                Retry
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function LoadingSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading content">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="h-24 rounded-2xl border border-[#E7E0D7] bg-[#F2EEE7]/60 p-5"
        >
          <div className="h-4 w-1/3 rounded bg-[#E7E0D7]" />
          <div className="mt-3 h-3 w-3/4 rounded bg-[#E7E0D7]/70" />
        </div>
      ))}
    </div>
  );
}
