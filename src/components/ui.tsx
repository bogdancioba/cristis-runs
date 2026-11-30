import { ChevronLeft, X } from 'lucide-react';
import { useEffect, useId, useRef, type ButtonHTMLAttributes, type ReactNode, type RefObject } from 'react';
import { goBack } from '../router';
import { useApp } from '../store';

export function cx(...c: (string | false | null | undefined)[]): string {
  return c.filter(Boolean).join(' ');
}

/* ---------------- Page chrome ---------------- */

export function Page({
  title,
  back,
  actions,
  children,
  subtitle,
  wide = false,
}: {
  title: ReactNode;
  back?: string | boolean;
  actions?: ReactNode;
  children: ReactNode;
  subtitle?: ReactNode;
  wide?: boolean;
}) {
  return (
    <div className={cx('mx-auto w-full px-5 pb-32 safe-top', wide ? 'max-w-3xl' : 'max-w-xl')}>
      <header className="flex min-h-16 items-center gap-2 pt-3 pb-2">
        {back ? (
          <button
            type="button"
            onClick={() => goBack(typeof back === 'string' ? back : '/')}
            className="-ml-2 grid h-12 w-12 shrink-0 place-items-center rounded-full text-ink hover:bg-raised"
            aria-label="Înapoi"
          >
            <ChevronLeft size={28} />
          </button>
        ) : null}
        <div className="min-w-0 flex-1">
          <h1 className={cx('num line-clamp-2 leading-tight font-semibold break-words', typeof title === 'string' && title.length > 22 ? 'text-[1.7rem]' : 'text-[2rem]')}>{title}</h1>
          {subtitle ? <p className="text-[0.95rem] text-ink-2">{subtitle}</p> : null}
        </div>
        {actions ? <div className="flex shrink-0 items-center gap-1">{actions}</div> : null}
      </header>
      {children}
    </div>
  );
}

export function SectionTitle({ children, aside, id }: { children: ReactNode; aside?: ReactNode; id?: string }) {
  return (
    <div className="mt-9 mb-3 flex items-baseline justify-between gap-3">
      <h2 id={id} className="num text-[1.45rem] leading-tight font-semibold">
        {children}
      </h2>
      {aside}
    </div>
  );
}

/* ---------------- Buttons ---------------- */

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

export function Button({
  variant = 'secondary',
  size = 'md',
  className,
  children,
  icon,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'md' | 'lg' | 'sm'; icon?: ReactNode }) {
  return (
    <button
      type="button"
      {...rest}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-2xl font-semibold transition-colors disabled:opacity-45',
        size === 'lg' && 'min-h-15 px-6 text-[1.15rem]',
        size === 'md' && 'min-h-12 px-5 text-[1rem]',
        size === 'sm' && 'min-h-10 px-3.5 text-[0.95rem] rounded-xl',
        variant === 'primary' && 'bg-amber text-amber-ink active:brightness-95',
        variant === 'secondary' && 'bg-raised text-ink active:bg-line',
        variant === 'ghost' && 'text-ink hover:bg-raised',
        variant === 'danger' && 'bg-bad/15 text-bad active:bg-bad/25',
        className,
      )}
    >
      {icon}
      {children}
    </button>
  );
}

export function IconButton({ label, children, className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...rest}
      className={cx('grid h-12 w-12 place-items-center rounded-full text-ink-2 hover:bg-raised hover:text-ink disabled:opacity-35', className)}
    >
      {children}
    </button>
  );
}

/* ---------------- Form fields ---------------- */

export function Field({
  label,
  hint,
  error,
  children,
  htmlFor,
  optional,
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: string;
  children: ReactNode;
  htmlFor?: string;
  optional?: boolean;
}) {
  return (
    <div className="mb-5">
      <label htmlFor={htmlFor} className="mb-1.5 flex items-baseline gap-2 text-[0.98rem] font-semibold text-ink">
        {label}
        {optional ? <span className="text-[0.85rem] font-normal text-ink-3">opțional</span> : null}
      </label>
      {children}
      {error ? (
        <p role="alert" className="mt-1.5 text-[0.92rem] font-medium text-bad">
          {error}
        </p>
      ) : hint ? (
        <p className="mt-1.5 text-[0.9rem] text-ink-3">{hint}</p>
      ) : null}
    </div>
  );
}

const inputBase =
  'w-full rounded-2xl border bg-surface px-4 text-[1.1rem] text-ink placeholder:text-ink-3 outline-none transition-colors focus:border-amber';

export function TextInput({
  id,
  value,
  onChange,
  placeholder,
  invalid,
  list,
  autoFocus,
  className,
  inputMode,
  maxLength,
}: {
  id?: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  invalid?: boolean;
  list?: string;
  autoFocus?: boolean;
  className?: string;
  inputMode?: 'text' | 'decimal' | 'numeric' | 'search';
  maxLength?: number;
}) {
  return (
    <input
      id={id}
      value={value}
      list={list}
      autoFocus={autoFocus}
      inputMode={inputMode}
      maxLength={maxLength}
      autoComplete="off"
      enterKeyHint="next"
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      aria-invalid={invalid || undefined}
      className={cx(inputBase, 'h-14', invalid ? 'border-bad' : 'border-line', className)}
    />
  );
}

/** Numeric input that keeps the value as a string (accepts "8,5"). */
export function NumberField({
  id,
  value,
  onChange,
  placeholder,
  invalid,
  decimal = false,
  suffix,
  big = false,
}: {
  id?: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  invalid?: boolean;
  decimal?: boolean;
  suffix?: string;
  big?: boolean;
}) {
  return (
    <div className="relative">
      <input
        id={id}
        value={value}
        inputMode={decimal ? 'decimal' : 'numeric'}
        autoComplete="off"
        enterKeyHint="next"
        onFocus={(e) => e.target.select()}
        onChange={(e) => onChange(decimal ? e.target.value.replace(/[^\d.,]/g, '') : e.target.value.replace(/\D/g, ''))}
        placeholder={placeholder}
        aria-invalid={invalid || undefined}
        className={cx(
          inputBase,
          big ? 'num h-16 text-[2rem] font-semibold' : 'h-14',
          suffix && 'pr-16',
          invalid ? 'border-bad' : 'border-line',
        )}
      />
      {suffix ? (
        <span className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-[1rem] text-ink-3">{suffix}</span>
      ) : null}
    </div>
  );
}

/** h : mm : ss as three numeric boxes. */
export function DurationField({
  id,
  value,
  onChange,
  invalid,
  showHours = true,
}: {
  id?: string;
  value: { h: string; m: string; s: string };
  onChange: (v: { h: string; m: string; s: string }) => void;
  invalid?: boolean;
  showHours?: boolean;
}) {
  const mRef = useRef<HTMLInputElement>(null);
  const sRef = useRef<HTMLInputElement>(null);
  const box = (
    key: 'h' | 'm' | 's',
    label: string,
    ref: RefObject<HTMLInputElement | null> | null,
    next: RefObject<HTMLInputElement | null> | null,
    inputId?: string,
  ) => (
    <label className="flex flex-1 flex-col items-center">
      <input
        id={inputId}
        ref={ref ?? undefined}
        value={value[key]}
        inputMode="numeric"
        autoComplete="off"
        maxLength={key === 'm' && !showHours ? 3 : 2}
        placeholder={key === 'h' ? '0' : '00'}
        aria-label={label}
        aria-invalid={invalid || undefined}
        onFocus={(e) => e.target.select()}
        onChange={(e) => {
          const v = e.target.value.replace(/\D/g, '');
          onChange({ ...value, [key]: v });
          if (next && v.length === 2 && key !== 'h') next.current?.focus();
        }}
        className={cx(
          inputBase,
          'num h-16 w-full text-center text-[2rem] font-semibold',
          invalid ? 'border-bad' : 'border-line',
        )}
      />
      <span className="mt-1 text-[0.85rem] text-ink-3">{label}</span>
    </label>
  );
  return (
    <div className="flex items-start gap-2">
      {showHours ? (
        <>
          {box('h', 'ore', null, mRef, id)}
          <span className="num pt-3 text-[2rem] text-ink-3">:</span>
        </>
      ) : null}
      {box('m', 'min', mRef, sRef, showHours ? undefined : id)}
      <span className="num pt-3 text-[2rem] text-ink-3">:</span>
      {box('s', 'sec', sRef, null)}
    </div>
  );
}

/* ---------------- Choice chips ---------------- */

export function Chips<T extends string>({
  options,
  value,
  onChange,
  label,
  size = 'md',
  scroll = false,
}: {
  options: { value: T; label: ReactNode }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  size?: 'md' | 'sm';
  scroll?: boolean;
}) {
  return (
    <div role="radiogroup" aria-label={label} className={cx('flex gap-2', scroll ? 'no-scrollbar -mx-5 overflow-x-auto px-5' : 'flex-wrap')}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.value)}
            className={cx(
              'shrink-0 rounded-full border font-semibold transition-colors',
              size === 'md' ? 'min-h-11 px-4 text-[1rem]' : 'min-h-10 px-3.5 text-[0.93rem]',
              active ? 'border-amber bg-amber text-amber-ink' : 'border-line bg-surface text-ink-2 hover:text-ink',
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** Equal-width segmented control (one row, never wraps). */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: { value: T; label: ReactNode }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="grid gap-1 rounded-2xl bg-surface p-1" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.value)}
            className={cx(
              'flex min-h-12 items-center justify-center gap-1.5 rounded-xl px-2 text-[0.98rem] font-semibold transition-colors',
              active ? 'bg-amber text-amber-ink' : 'text-ink-2 hover:text-ink',
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/* ---------------- Sheet / dialog ---------------- */

export function Sheet({
  open,
  onClose,
  title,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      prev?.focus?.();
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center" role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <div className="fade-in absolute inset-0 bg-black/55" onClick={onClose} />
      <div
        ref={panel}
        tabIndex={-1}
        className="sheet-up safe-bottom relative flex max-h-[90dvh] w-full max-w-xl flex-col rounded-t-[28px] bg-surface shadow-[var(--shadow)] outline-none"
      >
        <div className="flex items-center gap-2 px-5 pt-4 pb-2">
          <h2 id={titleId} className="num flex-1 text-[1.5rem] font-semibold">
            {title}
          </h2>
          <IconButton label="Închide" onClick={onClose}>
            <X size={24} />
          </IconButton>
        </div>
        <div className="overflow-y-auto px-5 pb-4">{children}</div>
        {footer ? <div className="border-t border-line px-5 py-3">{footer}</div> : null}
      </div>
    </div>
  );
}

export function ConfirmSheet({
  open,
  title,
  body,
  confirmLabel,
  cancelLabel = 'Renunță',
  danger,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  body: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <div className="flex gap-3">
          <Button className="flex-1" onClick={onClose}>
            {cancelLabel}
          </Button>
          <Button
            className="flex-1"
            variant={danger ? 'danger' : 'primary'}
            onClick={() => {
              onConfirm();
              onClose();
            }}
          >
            {confirmLabel}
          </Button>
        </div>
      }
    >
      <div className="pb-2 text-[1.02rem] leading-relaxed text-ink-2">{body}</div>
    </Sheet>
  );
}

/* ---------------- Stats ---------------- */

export function Stat({
  label,
  value,
  unit,
  note,
  big = false,
  accent,
}: {
  label: ReactNode;
  value: ReactNode;
  unit?: ReactNode;
  note?: ReactNode;
  big?: boolean;
  accent?: 'pace' | 'hr';
}) {
  return (
    <div className="min-w-0">
      <div className="flex items-center gap-1.5 text-[0.9rem] text-ink-2">
        {accent ? <span className={cx('h-2 w-2 rounded-full', accent === 'pace' ? 'bg-pace' : 'bg-hr')} aria-hidden /> : null}
        {label}
      </div>
      <div className="flex items-baseline gap-1">
        <span className={cx('num font-semibold text-ink', big ? 'text-[2.6rem] leading-none' : 'text-[1.75rem] leading-tight')}>{value}</span>
        {unit ? <span className="text-[0.95rem] text-ink-3">{unit}</span> : null}
      </div>
      {note ? <div className="mt-0.5 truncate text-[0.86rem] text-ink-3">{note}</div> : null}
    </div>
  );
}

/** A grid of stats divided by hairlines — reads like a race results board rather than a pile of cards. */
export function StatBoard({ children, cols = 2 }: { children: ReactNode; cols?: 2 | 3 }) {
  return (
    <div
      className={cx(
        'grid gap-px overflow-hidden rounded-3xl border border-line bg-line',
        cols === 2 ? 'grid-cols-2' : 'grid-cols-3',
      )}
    >
      {children}
    </div>
  );
}

export function BoardCell({ children, span = 1 }: { children: ReactNode; span?: 1 | 2 | 3 }) {
  return (
    <div className={cx('bg-surface px-4 py-3.5', span === 2 && 'col-span-2', span === 3 && 'col-span-3')}>{children}</div>
  );
}

export function Empty({ icon, title, body, action }: { icon?: ReactNode; title: string; body?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      {icon ? <div className="mb-4 text-ink-3">{icon}</div> : null}
      <p className="num text-[1.5rem] font-semibold">{title}</p>
      {body ? <p className="mt-2 max-w-sm text-[1rem] leading-relaxed text-ink-2">{body}</p> : null}
      {action ? <div className="mt-6">{action}</div> : null}
    </div>
  );
}

export function Toasts() {
  const { toasts, dismissToast } = useApp();
  if (toasts.length === 0) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+88px)] z-[45] flex flex-col items-center gap-2 px-4">
      {toasts.map((t) => (
        <div
          key={t.id}
          role="status"
          className={cx(
            'fade-in pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-2xl px-4 py-3 shadow-[var(--shadow)]',
            t.tone === 'error' ? 'bg-bad text-white' : 'bg-ink text-bg',
          )}
        >
          <span className="flex-1 text-[1rem] font-medium">{t.text}</span>
          {t.onAction ? (
            <button
              type="button"
              className="min-h-10 rounded-xl px-3 font-semibold text-amber"
              onClick={() => {
                t.onAction?.();
                dismissToast(t.id);
              }}
            >
              {t.actionLabel}
            </button>
          ) : null}
        </div>
      ))}
    </div>
  );
}

export function Toggle({ checked, onChange, label, description }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; description?: ReactNode }) {
  const id = useId();
  return (
    <label htmlFor={id} className="flex min-h-14 cursor-pointer items-center gap-4 py-2">
      <span className="flex-1">
        <span className="block text-[1.02rem] font-semibold">{label}</span>
        {description ? <span className="block text-[0.9rem] text-ink-3">{description}</span> : null}
      </span>
      <span className="relative inline-flex h-8 w-14 shrink-0 items-center">
        <input id={id} type="checkbox" className="peer sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        <span className="absolute inset-0 rounded-full bg-line transition-colors peer-checked:bg-amber peer-focus-visible:outline-3 peer-focus-visible:outline-amber" />
        <span className="absolute left-1 h-6 w-6 rounded-full bg-white shadow transition-transform peer-checked:translate-x-6" />
      </span>
    </label>
  );
}

export function Delta({ value, unit = '', lowerIsBetter = false, decimals = 1, format }: { value: number; unit?: string; lowerIsBetter?: boolean; decimals?: number; format?: (abs: number) => string }) {
  if (!Number.isFinite(value) || Math.abs(value) < 1e-9) return <span className="text-ink-3">la fel</span>;
  const better = lowerIsBetter ? value < 0 : value > 0;
  const abs = Math.abs(value);
  const txt = format ? format(abs) : new Intl.NumberFormat('ro-RO', { maximumFractionDigits: decimals }).format(abs);
  return (
    <span className={cx('font-semibold', better ? 'text-good' : 'text-bad')}>
      {value > 0 ? '+' : '−'}
      {txt}
      {unit}
    </span>
  );
}
