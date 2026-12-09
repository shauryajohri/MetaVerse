import { useCallback, useState } from 'react';
import { type MarksSheet, type TeacherClass, fetchMarksSheet, saveMarks } from '../../api';
import ClassPicker from '../teacher/ClassPicker';
import { useLoad } from '../useLoad';
import { Failed, Head, useAction } from './ui';

/** Teacher: enter sessional and mid-term marks for the subjects they teach. */
export default function TeacherMarks({ classes }: { classes: TeacherClass[] }) {
  // the picker's "to mark" chips are about attendance, so hide them here
  const subjects = classes.filter((c) => c.kind === 'subject').map((c) => ({ ...c, pending: 0 }));
  const [key, setKey] = useState(subjects[0]?.key);

  return (
    <>
      <Head title="Marks" sub="Sessional and mid-term marks. The exam cell adds end-term marks after the exams." />
      {!subjects.length ? (
        <section className="card">
          <p className="empty">You don't teach any subjects yet — PBL groups have no marks here.</p>
        </section>
      ) : (
        <>
          <ClassPicker classes={subjects} value={key} onPick={setKey} />
          {key && <Sheet key={key} code={key} />}
        </>
      )}
    </>
  );
}

type Edits = Record<number, Record<string, string>>;

function Sheet({ code }: { code: string }) {
  const load = useCallback(() => fetchMarksSheet(code), [code]);
  const { data, setData, error, reload } = useLoad(load);
  const [edits, setEdits] = useState<Edits>({});
  const [saved, setSaved] = useState('');
  const { busy, error: saveError, run } = useAction();

  if (error) return <Failed error={error} retry={reload} />;
  if (!data) return <p className="loading blink">Loading marks…</p>;

  const editable = data.parts.filter((p) => p.editable);
  const value = (userId: number, key: string, current: number | null) => edits[userId]?.[key] ?? (current === null ? '' : String(current));
  const invalid = (raw: string, max: number) => raw !== '' && (!/^\d+$/.test(raw) || Number(raw) > max);
  const changed = Object.values(edits).reduce((n, row) => n + Object.keys(row).length, 0);
  const anyInvalid = data.students.some((s) => editable.some((p) => invalid(value(s.userId, p.key, s.marks[p.key]), p.max)));

  function set(userId: number, key: string, raw: string, original: number | null) {
    setSaved('');
    setEdits((e) => {
      const row = { ...e[userId] };
      if (raw === (original === null ? '' : String(original))) delete row[key];
      else row[key] = raw;
      const next = { ...e, [userId]: row };
      if (!Object.keys(row).length) delete next[userId];
      return next;
    });
  }

  async function save() {
    const payload: Record<number, Record<string, number | null>> = {};
    for (const [id, row] of Object.entries(edits)) payload[Number(id)] = Object.fromEntries(Object.entries(row).map(([k, v]) => [k, v === '' ? null : Number(v)]));
    const sheet: MarksSheet | undefined = await run(() => saveMarks(code, payload));
    if (sheet) {
      setData(sheet);
      setEdits({});
      setSaved(`Saved ${changed} mark${changed === 1 ? '' : 's'}. Students see them in their Exams page.`);
    }
  }

  return (
    <section className="card flush">
      <h3 className="tbl-title">
        {data.name} · {data.code}
      </h3>
      {saved && (
        <p className="banner ok" role="status" style={{ margin: '8px 17px' }}>
          {saved}
        </p>
      )}
      {saveError && (
        <p className="banner err" style={{ margin: '8px 17px' }}>
          {saveError}
        </p>
      )}
      <div className="tbl-wrap">
        <table className="tbl compact">
          <thead>
            <tr>
              <th>Student</th>
              {data.parts.map((p) => (
                <th key={p.key} className="num">
                  {p.label} /{p.max}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.students.map((s) => (
              <tr key={s.userId}>
                <td>
                  <strong>{s.name}</strong>
                  <small>{s.rollNo}</small>
                </td>
                {data.parts.map((p) => {
                  if (!p.editable) return <td key={p.key} className="num muted-inline">{s.marks[p.key] ?? 'not held'}</td>;
                  const raw = value(s.userId, p.key, s.marks[p.key]);
                  const dirty = edits[s.userId]?.[p.key] !== undefined;
                  return (
                    <td key={p.key} className="num">
                      <input
                        className={`mark-input ${dirty ? 'dirty' : ''} ${invalid(raw, p.max) ? 'invalid' : ''}`}
                        inputMode="numeric"
                        value={raw}
                        aria-label={`${p.label} for ${s.name}`}
                        onChange={(e) => set(s.userId, p.key, e.target.value.trim(), s.marks[p.key])}
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="marks-bar">
        <span>{anyInvalid ? 'Some marks are out of range.' : changed ? `${changed} unsaved change${changed === 1 ? '' : 's'}` : 'No changes'}</span>
        <button className="btn-primary slim" disabled={busy || !changed || anyInvalid} onClick={save}>
          {busy ? 'SAVING…' : 'SAVE MARKS'}
        </button>
      </div>
    </section>
  );
}
