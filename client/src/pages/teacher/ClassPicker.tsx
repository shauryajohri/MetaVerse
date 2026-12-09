import type { TeacherClass } from '../../api';

/** The teacher's classes and PBL groups as a row of cards; one is always selected. */
export default function ClassPicker({ classes, value, onPick }: { classes: TeacherClass[]; value: string | undefined; onPick: (key: string) => void }) {
  return (
    <div className="class-picker" role="radiogroup" aria-label="Class">
      {classes.map((c) => (
        <button
          key={c.key}
          role="radio"
          aria-checked={c.key === value}
          title={`${c.title} · ${c.subtitle}`}
          className={`card class-card${c.key === value ? ' active' : ''}`}
          onClick={() => onPick(c.key)}
        >
          <span className="eyebrow">{c.kind === 'pbl' ? 'PBL group' : 'Class'}</span>
          <strong>{c.kind === 'pbl' ? c.subtitle.replace('PBL group ', 'Group ') : c.title}</strong>
          <small>{c.kind === 'pbl' ? c.title : c.subtitle}</small>
          <span className="class-meta">
            {c.students} students
            {c.pending > 0 && <span className="chip in-progress">{c.pending} to mark</span>}
          </span>
        </button>
      ))}
    </div>
  );
}
