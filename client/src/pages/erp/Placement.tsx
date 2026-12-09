import { type FormEvent, useState } from 'react';
import { type AppStatus, type Drive, applyToDrive, createDrive, fetchAdminPlacement, fetchPlacement, setApplicationStatus } from '../../api';
import { useLoad } from '../useLoad';
import { DEMO_NOTE, Failed, Head, Seg, Stat, StatusChip, day, todayIso, useAction } from './ui';

const APP_LABEL: Record<AppStatus, string> = { applied: 'Applied', shortlisted: 'Shortlisted', selected: 'Selected', 'not-selected': 'Not selected' };

function DriveHead({ d }: { d: Drive }) {
  return (
    <>
      <span className="eyebrow">
        {d.kind} · {d.location}
      </span>
      <h4>
        {d.company} — {d.role}
      </h4>
      <span className="meta">
        {d.pay} · {d.open ? `apply by ${day(d.lastDate)}` : `closed ${day(d.lastDate)}`}
      </span>
    </>
  );
}

const criteria = (d: Drive) => (
  <div className="pill-row">
    <span className="pill">Min CGPA {d.minCgpa.toFixed(1)}</span>
    <span className="pill">{d.maxBacklogs ? `Up to ${d.maxBacklogs} active backlog${d.maxBacklogs > 1 ? 's' : ''}` : 'No active backlogs'}</span>
  </div>
);

type View = 'open' | 'applied' | 'closed';

/** Student: placement and internship drives, eligibility and applications. */
export function StudentPlacement() {
  const { data, setData, error, reload } = useLoad(fetchPlacement);
  const [view, setView] = useState<View>('open');
  const apply = useAction();

  if (error) return <Failed error={error} retry={reload} />;
  if (!data) return <p className="loading blink">Loading placement drives…</p>;

  const open = data.drives.filter((d) => d.open);
  const lists: Record<View, typeof data.drives> = {
    open,
    applied: data.drives.filter((d) => d.application),
    closed: data.drives.filter((d) => !d.open),
  };

  async function go(id: number, company: string) {
    if (!confirm(`Apply to ${company}? Your profile and CGPA will be shared with the placement cell.`)) return;
    const d = await apply.run(() => applyToDrive(id));
    if (d) setData(d);
  }

  return (
    <>
      <Head title="Training & placement" sub="Internship and job drives run by the placement cell" />
      <p className="demo-note">{DEMO_NOTE} The companies are fictional.</p>

      <div className="stats">
        <Stat label="Your CGPA" value={data.cgpa.toFixed(2)} sub="used for eligibility" />
        <Stat label="Active backlogs" value={data.activeBacklogs} tone={data.activeBacklogs ? 'bad' : 'good'} />
        <Stat label="Open drives" value={open.length} sub={`${open.filter((d) => d.eligible).length} you can apply to`} />
        <Stat label="Applications" value={lists.applied.length} sub={`${lists.applied.filter((d) => d.application?.status === 'shortlisted').length} shortlisted`} />
      </div>

      {apply.error && <p className="banner err">{apply.error}</p>}

      <Seg
        label="Drives"
        value={view}
        onChange={setView}
        options={[
          ['open', `Open (${open.length})`],
          ['applied', `My applications (${lists.applied.length})`],
          ['closed', `Closed (${lists.closed.length})`],
        ]}
      />

      {lists[view].length === 0 ? (
        <section className="card">
          <p className="empty">{view === 'applied' ? "You haven't applied anywhere yet." : 'No drives here.'}</p>
        </section>
      ) : (
        <div className="items">
          {lists[view].map((d) => (
            <section key={d.id} className="card item">
              <div className="item-top">
                <div>
                  <DriveHead d={d} />
                </div>
                {d.application ? (
                  <StatusChip status={d.application.status} label={APP_LABEL[d.application.status]} />
                ) : d.open ? (
                  <StatusChip status={d.eligible ? 'eligible' : 'rejected'} label={d.eligible ? 'Eligible' : 'Not eligible'} />
                ) : null}
              </div>
              <p>{d.about}</p>
              {criteria(d)}
              {d.application && <p className="meta">Applied {day(d.application.at)}</p>}
              {!d.eligible && d.open && !d.application && <p className="meta c-bad">{d.why}</p>}
              {d.open && d.eligible && !d.application && (
                <div className="actions">
                  <button className="btn-primary slim" disabled={apply.busy} onClick={() => go(d.id, d.company)}>
                    APPLY
                  </button>
                </div>
              )}
            </section>
          ))}
        </div>
      )}
    </>
  );
}

/** Admin: post drives and move applicants through the process. */
export function AdminPlacement() {
  const { data, setData, error, reload } = useLoad(fetchAdminPlacement);
  const [adding, setAdding] = useState(false);
  const [openId, setOpenId] = useState<number | null>(null);
  const update = useAction();

  if (error) return <Failed error={error} retry={reload} />;
  if (!data) return <p className="loading blink">Loading drives…</p>;

  async function setStatus(driveId: number, userId: number, status: AppStatus) {
    const d = await update.run(() => setApplicationStatus(driveId, userId, status));
    if (d) setData(d);
  }

  return (
    <>
      <Head title="Training & placement" sub={`${data.drives.filter((d) => d.open).length} open drives · ${data.drives.reduce((n, d) => n + d.applicants.length, 0)} applications`}>
        <button className="btn-primary slim" onClick={() => setAdding((a) => !a)}>
          {adding ? 'CANCEL' : '+ NEW DRIVE'}
        </button>
      </Head>

      {adding && (
        <NewDrive
          onSaved={(d) => {
            setData(d);
            setAdding(false);
          }}
        />
      )}
      {update.error && <p className="banner err">{update.error}</p>}

      <div className="items">
        {data.drives.map((d) => (
          <section key={d.id} className="card item">
            <div className="item-top">
              <div>
                <DriveHead d={d} />
              </div>
              <StatusChip status={d.open ? 'applied' : 'upcoming'} label={d.open ? 'Open' : 'Closed'} />
            </div>
            {criteria(d)}
            <div className="actions">
              <button className="btn-small" onClick={() => setOpenId(openId === d.id ? null : d.id)} disabled={!d.applicants.length}>
                {d.applicants.length ? `${openId === d.id ? 'Hide' : 'Show'} ${d.applicants.length} applicant${d.applicants.length > 1 ? 's' : ''}` : 'No applicants yet'}
              </button>
            </div>
            {openId === d.id && (
              <div className="tbl-wrap" style={{ marginTop: 12 }}>
                <table className="tbl compact">
                  <thead>
                    <tr>
                      <th>Student</th>
                      <th className="num">CGPA</th>
                      <th className="num">Backlogs</th>
                      <th>Applied</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.applicants.map((a) => (
                      <tr key={a.userId}>
                        <td>
                          <strong>{a.name}</strong>
                          <small>{a.rollNo}</small>
                        </td>
                        <td className="num">{a.cgpa.toFixed(2)}</td>
                        <td className="num">{a.activeBacklogs}</td>
                        <td>{day(a.at)}</td>
                        <td>
                          <select className="inline-select" value={a.status} disabled={update.busy} onChange={(e) => setStatus(d.id, a.userId, e.target.value as AppStatus)} aria-label={`Status for ${a.name}`}>
                            {data.statuses.map((s) => (
                              <option key={s} value={s}>
                                {APP_LABEL[s]}
                              </option>
                            ))}
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        ))}
      </div>
    </>
  );
}

function NewDrive({ onSaved }: { onSaved: (d: Awaited<ReturnType<typeof fetchAdminPlacement>>) => void }) {
  const [f, setF] = useState({ company: '', role: '', kind: 'Internship', pay: '', location: '', minCgpa: '6.0', maxBacklogs: '0', lastDate: '', about: '' });
  const { busy, error, run } = useAction();
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  async function submit(e: FormEvent) {
    e.preventDefault();
    const d = await run(() => createDrive({ ...f, minCgpa: Number(f.minCgpa), maxBacklogs: Number(f.maxBacklogs) }));
    if (d) onSaved(d);
  }

  const field = (k: keyof typeof f, label: string, extra: Record<string, string> = {}) => (
    <label className="field">
      <span>{label}</span>
      <input className="text" value={f[k]} onChange={set(k)} {...extra} />
    </label>
  );

  return (
    <form className="card" onSubmit={submit}>
      <h3>New drive</h3>
      {error && <p className="error">{error}</p>}
      <div className="form-2">
        {field('company', 'Company')}
        {field('role', 'Role')}
        <label className="field">
          <span>Type</span>
          <select value={f.kind} onChange={set('kind')}>
            {['Internship', 'Internship + PPO', 'Full-time'].map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        {field('pay', 'Stipend / CTC', { placeholder: 'e.g. ₹30,000 / month' })}
        {field('location', 'Location')}
        {field('lastDate', 'Last date to apply', { type: 'date', min: todayIso() })}
        {field('minCgpa', 'Minimum CGPA', { inputMode: 'decimal' })}
        {field('maxBacklogs', 'Active backlogs allowed', { inputMode: 'numeric' })}
      </div>
      <label className="field">
        <span>About the drive</span>
        <textarea value={f.about} onChange={set('about')} maxLength={1000} />
      </label>
      <button className="btn-primary slim" disabled={busy || !f.company.trim() || !f.role.trim() || !f.lastDate}>
        {busy ? 'SAVING…' : 'POST DRIVE'}
      </button>
    </form>
  );
}
