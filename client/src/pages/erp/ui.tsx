import { type ReactNode, useState } from 'react';
import '../admin/admin.css';
import './erp.css';

// Shared bits for the university-record pages (fees, exams, assignments, notices, grievances, placement).

export const money = (n: number) => `₹${n.toLocaleString('en-IN')}`;

export const day = (iso: string, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }) =>
  new Date(`${iso.slice(0, 10)}T00:00:00`).toLocaleDateString('en-IN', opts);

export const dayShort = (iso: string) => day(iso, { weekday: 'short', day: 'numeric', month: 'short' });

export const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// one colour per outcome, reusing the attendance chip colours
const TONE: Record<string, string> = {
  accepted: 'completed',
  paid: 'completed',
  SUCCESS: 'completed',
  resolved: 'completed',
  selected: 'completed',
  Pass: 'completed',
  eligible: 'completed',
  rejected: 'absent',
  missed: 'absent',
  overdue: 'absent',
  FAILED: 'absent',
  'not-selected': 'absent',
  'Back paper': 'absent',
  submitted: 'in-progress',
  'part-paid': 'in-progress',
  'in-progress': 'in-progress',
  shortlisted: 'in-progress',
  applied: 'in-progress',
  'NOT COMPLETED': 'in-progress',
  'Pass · back cleared': 'in-progress',
};

const LABEL: Record<string, string> = {
  pending: 'To do',
  submitted: 'Awaiting review',
  material: 'Study material',
  'part-paid': 'Part paid',
  'in-progress': 'In progress',
  'not-selected': 'Not selected',
  SUCCESS: 'Success',
  FAILED: 'Failed',
  'NOT COMPLETED': 'Not completed',
};

export function StatusChip({ status, label }: { status: string; label?: string }) {
  return <span className={`chip ${TONE[status] ?? 'upcoming'}`}>{label ?? LABEL[status] ?? status}</span>;
}

export function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="seg erp-seg" role="tablist" aria-label={label}>
      {options.map(([id, text]) => (
        <button key={id} role="tab" aria-selected={id === value} className={id === value ? 'on' : undefined} onClick={() => onChange(id)}>
          {text}
        </button>
      ))}
    </div>
  );
}

export function Head({ title, sub, children }: { title: string; sub?: ReactNode; children?: ReactNode }) {
  return (
    <header className="view-head head-row">
      <div>
        <h2>{title}</h2>
        {sub && <p>{sub}</p>}
      </div>
      {children}
    </header>
  );
}

export function Stat({ label, value, sub, tone = 'neutral' }: { label: string; value: ReactNode; sub?: ReactNode; tone?: string }) {
  return (
    <div className="card stat">
      <span className="stat-label">{label}</span>
      {/* long amounts like ₹3,59,500 get a smaller size so they fit a narrow tile */}
      <span className={`pct ${tone} ${String(value).length > 7 ? 'long' : ''}`}>{value}</span>
      {sub && <span className="stat-sub">{sub}</span>}
    </div>
  );
}

export function Failed({ error, retry }: { error: string; retry?: () => void }) {
  return (
    <section className="card">
      <h3>Couldn't load this</h3>
      <p className="empty">{error}</p>
      {retry && (
        <button className="btn-primary slim" onClick={retry}>
          TRY AGAIN
        </button>
      )}
    </section>
  );
}

/** Busy/error state around one async change at a time. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function run<T>(fn: () => Promise<T>): Promise<T | undefined> {
    setBusy(true);
    setError('');
    try {
      return await fn();
    } catch (e) {
      setError((e as Error).message);
      return undefined;
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, setError, run };
}

export function Details({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="details erp-details">
      {rows.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v || '—'}</dd>
        </div>
      ))}
    </dl>
  );
}

export const DEMO_NOTE = 'Demo data — names, numbers and records here are made up.';
