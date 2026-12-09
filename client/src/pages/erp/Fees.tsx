import { type FormEvent, useState } from 'react';
import { type Fees as FeeRecord, fetchFees, payFees } from '../../api';
import { useLoad } from '../useLoad';
import { DEMO_NOTE, Failed, Head, Seg, Stat, StatusChip, day, money, useAction } from './ui';

type View = 'dues' | 'instalments' | 'receipts' | 'transactions';

/** Student fee record: dues by head, instalments, receipts and payment attempts, plus a demo "pay now". */
export default function Fees() {
  const { data, setData, error, reload } = useLoad(fetchFees);
  const [view, setView] = useState<View>('dues');
  const [paidNote, setPaidNote] = useState('');

  if (error) return <Failed error={error} retry={reload} />;
  if (!data) return <p className="loading blink">Loading your fee record…</p>;

  const t = data.totals;
  const thisYear = data.receipts.filter((r) => r.session === data.session).length;

  return (
    <>
      <Head title="Fees" sub={`Session ${data.session} · ${data.plan} plan · ${data.residence}`} />
      <p className="demo-note">{DEMO_NOTE}</p>

      <div className="stats">
        <Stat label="Pending" value={money(t.balance)} tone={t.balance ? 'bad' : 'good'} sub={t.balance ? `Pay by ${day(data.lastDate)}` : 'Nothing due'} />
        <Stat label="Total fee" value={money(t.total)} sub={`for ${data.session}`} />
        <Stat label="Paid" value={money(t.paid)} tone="good" sub={`${thisYear} payment${thisYear === 1 ? '' : 's'} this session`} />
        <Stat label="Scholarship" value={money(t.scholarship)} sub={data.scholarship?.name ?? 'None this session'} />
      </div>

      {paidNote && (
        <p className="banner ok" role="status">
          {paidNote}
        </p>
      )}
      {t.balance > 0 && (
        <PayCard
          balance={t.balance}
          onPaid={(fees, note) => {
            setData(fees);
            setPaidNote(note);
          }}
        />
      )}

      <Seg
        label="Fee record"
        value={view}
        onChange={setView}
        options={[
          ['dues', 'Fee details'],
          ['instalments', 'Instalments'],
          ['receipts', `Receipts (${data.receipts.length})`],
          ['transactions', 'Transactions'],
        ]}
      />

      <section className="card flush tbl-wrap">
        {view === 'dues' && <Dues data={data} />}
        {view === 'instalments' && <Instalments data={data} />}
        {view === 'receipts' && <Receipts data={data} />}
        {view === 'transactions' && <Transactions data={data} />}
      </section>
    </>
  );
}

function PayCard({ balance, onPaid }: { balance: number; onPaid: (f: FeeRecord, note: string) => void }) {
  const [amount, setAmount] = useState(String(balance));
  const { busy, error, run } = useAction();

  async function submit(e: FormEvent) {
    e.preventDefault();
    const n = Number(amount);
    const fees = await run(() => payFees(n));
    if (fees) {
      setAmount(String(fees.totals.balance));
      onPaid(fees, `Payment of ${money(n)} recorded — the receipt is under Receipts.`);
    }
  }

  return (
    <form className="card" onSubmit={submit}>
      <h3>Pay online</h3>
      {error && <p className="error">{error}</p>}
      <div className="form-actions">
        <label className="field" style={{ margin: 0, flex: '0 1 220px' }}>
          <span>Amount (₹)</span>
          <input className="text" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ''))} />
        </label>
        <button className="btn-primary slim" style={{ alignSelf: 'flex-end' }} disabled={busy || !Number(amount)}>
          {busy ? 'PAYING…' : 'PAY NOW'}
        </button>
      </div>
      <p className="muted-text">Demo payment: nothing is charged, the amount is just marked as paid.</p>
    </form>
  );
}

function Dues({ data }: { data: FeeRecord }) {
  const t = data.totals;
  return (
    <table className="tbl compact">
      <thead>
        <tr>
          <th>Fee head</th>
          <th className="num">Due</th>
          <th className="num">Scholarship</th>
          <th className="num">Paid</th>
          <th className="num">Balance</th>
        </tr>
      </thead>
      <tbody>
        {data.heads.map((h) => (
          <tr key={h.head}>
            <td>{h.head}</td>
            <td className="num money">{money(h.due)}</td>
            <td className="num money">{h.scholarship ? money(h.scholarship) : '—'}</td>
            <td className="num money">{money(h.paid)}</td>
            <td className={`num money ${h.balance ? 'c-bad' : ''}`}>{money(h.balance)}</td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr>
          <td>Total</td>
          <td className="num money">{money(t.total)}</td>
          <td className="num money">{money(t.scholarship)}</td>
          <td className="num money">{money(t.paid)}</td>
          <td className={`num money ${t.balance ? 'c-bad' : ''}`}>{money(t.balance)}</td>
        </tr>
      </tfoot>
    </table>
  );
}

function Instalments({ data }: { data: FeeRecord }) {
  return (
    <table className="tbl compact">
      <thead>
        <tr>
          <th>Instalment</th>
          <th>Due by</th>
          <th className="num">Amount</th>
          <th className="num">Paid</th>
          <th className="num">Balance</th>
          <th>Status</th>
        </tr>
      </thead>
      <tbody>
        {data.instalments.map((i) => (
          <tr key={i.name}>
            <td>{i.name}</td>
            <td>{day(i.due)}</td>
            <td className="num money">{money(i.amount)}</td>
            <td className="num money">{money(i.paid)}</td>
            <td className="num money">{money(i.balance)}</td>
            <td>
              <StatusChip status={i.status} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Receipts({ data }: { data: FeeRecord }) {
  return (
    <table className="tbl compact">
      <thead>
        <tr>
          <th>Receipt</th>
          <th>Date</th>
          <th className="num">Amount</th>
          <th>Remarks</th>
        </tr>
      </thead>
      <tbody>
        {data.receipts.map((r) => (
          <tr key={r.no}>
            <td>
              <strong className="mono">{r.no}</strong>
              <small>Session {r.session}</small>
            </td>
            <td>{day(r.date)}</td>
            <td className="num money strong">{money(r.amount)}</td>
            <td className="muted-inline">{r.remarks}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Transactions({ data }: { data: FeeRecord }) {
  return (
    <table className="tbl compact">
      <thead>
        <tr>
          <th>Status</th>
          <th>Reference</th>
          <th>When</th>
          <th className="num">Amount</th>
          <th>Bank ref.</th>
        </tr>
      </thead>
      <tbody>
        {data.transactions.map((x) => (
          <tr key={x.ref}>
            <td>
              <StatusChip status={x.status} />
            </td>
            <td>
              <strong className="mono">{x.ref}</strong>
              <small>{x.type}</small>
            </td>
            <td>
              {day(x.date)}
              <small>{x.time}</small>
            </td>
            <td className="num money">{money(x.amount)}</td>
            <td className="mono muted-inline">{x.bankRef ?? '—'}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
