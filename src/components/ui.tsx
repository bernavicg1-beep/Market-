import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from 'react';
import { Icon } from './Icon';

export const cx = (...classes: Array<string | false | null | undefined>): string =>
  classes.filter(Boolean).join(' ');

/* ---------------- Button ---------------- */

type ButtonVariant = 'primary' | 'accent' | 'ocean' | 'green' | 'outline' | 'ghost' | 'danger';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: 'sm' | 'md' | 'lg';
  block?: boolean;
}

export function Button({
  variant = 'primary',
  size = 'md',
  block = false,
  className,
  type = 'button',
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cx(
        'btn',
        `btn--${variant}`,
        size !== 'md' && `btn--${size}`,
        block && 'btn--block',
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: Parameters<typeof Icon>[0]['name'];
  label: string;
  badge?: number;
  size?: number;
}

export function IconButton({ icon, label, badge, size = 20, className, ...rest }: IconButtonProps) {
  return (
    <button type="button" className={cx('icon-btn', className)} aria-label={label} {...rest}>
      <Icon name={icon} size={size} />
      {badge ? <span className="icon-btn__badge">{badge > 99 ? '99+' : badge}</span> : null}
    </button>
  );
}

/* ---------------- Surfaces ---------------- */

export function Card({
  children,
  className,
  flush = false,
  tint = false,
}: {
  children: ReactNode;
  className?: string;
  flush?: boolean;
  tint?: boolean;
}) {
  return (
    <section className={cx('card', flush && 'card--flush', tint && 'card--tint', className)}>
      {children}
    </section>
  );
}

export function Badge({
  children,
  tone = 'navy',
}: {
  children: ReactNode;
  tone?: 'green' | 'ocean' | 'orange' | 'navy' | 'grey' | 'danger' | 'warning';
}) {
  return <span className={cx('badge', `badge--${tone}`)}>{children}</span>;
}

export function SectionHeader({
  title,
  action,
  onAction,
}: {
  title: string;
  action?: string;
  onAction?: () => void;
}) {
  return (
    <div className="section__head">
      <h2 className="section__title">{title}</h2>
      {action ? (
        <button type="button" className="link" onClick={onAction}>
          {action}
        </button>
      ) : null}
    </div>
  );
}

/* ---------------- Form controls ---------------- */

interface FieldProps {
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
  htmlFor?: string;
}

export function Field({ label, hint, error, children, htmlFor }: FieldProps) {
  return (
    <div className="field">
      <label className="field__label" htmlFor={htmlFor}>
        {label}
      </label>
      {children}
      {error ? <span className="field__error">{error}</span> : hint ? <span className="field__hint">{hint}</span> : null}
    </div>
  );
}

export function Input({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cx('input', className)} {...rest} />;
}

export function Textarea({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cx('textarea', className)} {...rest} />;
}

export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cx('select', className)} {...rest}>
      {children}
    </select>
  );
}

/* ---------------- Feedback ---------------- */

export function EmptyState({
  icon = 'package',
  title,
  body,
  action,
}: {
  icon?: Parameters<typeof Icon>[0]['name'];
  title: string;
  body?: string;
  action?: { label: string; onClick: () => void };
}) {
  return (
    <div className="empty">
      <span className="empty__icon">
        <Icon name={icon} size={26} />
      </span>
      <p className="empty__title">{title}</p>
      {body ? <p className="empty__body">{body}</p> : null}
      {action ? (
        <Button variant="ocean" size="sm" onClick={action.onClick}>
          {action.label}
        </Button>
      ) : null}
    </div>
  );
}

export function Notice({
  children,
  tone = 'info',
  icon = 'alert',
}: {
  children: ReactNode;
  tone?: 'info' | 'warning' | 'danger' | 'green';
  icon?: Parameters<typeof Icon>[0]['name'];
}) {
  const toneClass =
    tone === 'warning' ? 'notice--warning' : tone === 'danger' ? 'notice--danger' : tone === 'green' ? 'notice--green' : '';
  return (
    <div className={cx('notice', toneClass)}>
      <Icon name={icon} size={16} />
      <div>{children}</div>
    </div>
  );
}

export function DemoNotice({ children }: { children?: ReactNode }) {
  return (
    <Notice icon="database">
      {children ?? (
        <>
          <strong>Demo data.</strong> Screens and navigation are live; Appwrite, media upload and push
          are wired up in the next parts.
        </>
      )}
    </Notice>
  );
}

export function Rating({ value, count }: { value: number; count?: number }) {
  return (
    <span className="row" style={{ gap: 4 }}>
      <Icon name="star" size={13} />
      <span style={{ fontSize: 12, fontWeight: 700 }}>{value.toFixed(1)}</span>
      {typeof count === 'number' ? <span className="tiny">({count})</span> : null}
    </span>
  );
}

export function Avatar({ name, size = 'md' }: { name: string; size?: 'md' | 'lg' }) {
  const label = name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
  return <span className={cx('avatar', size === 'lg' && 'avatar--lg')}>{label || 'C'}</span>;
}

export function Stat({
  label,
  value,
  delta,
  navy = false,
}: {
  label: string;
  value: string | number;
  delta?: string;
  navy?: boolean;
}) {
  return (
    <div className={cx('stat', navy && 'stat--navy')}>
      <p className="stat__label">{label}</p>
      <p className="stat__value">{value}</p>
      {delta ? <p className="stat__delta">{delta}</p> : null}
    </div>
  );
}

export function Meter({
  label,
  value,
  max,
  hint,
  tone = 'ocean',
}: {
  label: string;
  value: number;
  max: number;
  hint?: string;
  tone?: 'ocean' | 'green' | 'orange' | 'danger';
}) {
  const pct = Math.min(100, Math.round((value / max) * 100));
  return (
    <div className="meter">
      <div className="meter__head">
        <span>{label}</span>
        <span className="meter__value">
          {hint ?? `${pct}%`}
        </span>
      </div>
      <div className="meter__track">
        <div className={cx('meter__fill', `meter__fill--${tone}`)} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function Dialog({
  open,
  title,
  children,
  onClose,
}: {
  open: boolean;
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  if (!open) return null;
  return (
    <div className="dialog-backdrop" role="presentation" onClick={onClose}>
      <div
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="row row--between" style={{ marginBottom: 12 }}>
          <h3 className="dialog__title">{title}</h3>
          <IconButton icon="x" label="Close" onClick={onClose} />
        </div>
        {children}
      </div>
    </div>
  );
}

export function Divider() {
  return <div className="divider" />;
}
