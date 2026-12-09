import type { Profile } from '../../api';
import { DEMO_NOTE, Details, day } from '../erp/ui';

export const initials = (name: string) =>
  name
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2);

export default function ProfileView({ profile }: { profile: Profile }) {
  const d = profile.details;
  return (
    <>
      <header className="view-head">
        <h2>My profile</h2>
        <p>Your record as the university holds it.</p>
      </header>
      <p className="demo-note">{DEMO_NOTE}</p>

      <section className="card profile">
        <div className="avatar" aria-hidden>
          {initials(profile.name)}
        </div>
        <div>
          <h3>{profile.name}</h3>
          <p className="muted-text" style={{ marginTop: -8 }}>
            {profile.course} · {profile.branch} · Semester {profile.semester} · Section {profile.section} · <strong>{d.status}</strong>
          </p>
        </div>
      </section>

      <section className="card">
        <h3 className="section-title">Identity</h3>
        <Details
          rows={[
            ['University roll no.', profile.rollNo],
            ['Student ID', d.studentId],
            ['Enrollment no.', d.enrollmentNo],
            ['Class roll no.', String(d.classRollNo)],
            ['ABC ID', d.abcId],
          ]}
        />

        <h3 className="section-title">Academic</h3>
        <Details
          rows={[
            ['Programme', `${profile.course} (${d.courseType})`],
            ['Department', profile.department],
            ['Batch', profile.batch],
            ['Admitted on', day(d.admissionDate)],
            ['Student type', d.studentType],
            ['PBL group', profile.pblGroup ?? '—'],
            ['Class coordinator', d.classCoordinator],
            ['Head of department', d.hod],
          ]}
        />

        <h3 className="section-title">Personal</h3>
        <Details
          rows={[
            ['Date of birth', day(d.dob)],
            ['Blood group', d.bloodGroup],
            ['Nationality', d.nationality],
            ['Residence', d.residence],
          ]}
        />

        <h3 className="section-title">Contact</h3>
        <Details
          rows={[
            ['Mobile', d.mobile],
            ['College email', d.officialEmail],
            ['Personal email', d.personalEmail],
          ]}
        />

        <h3 className="section-title">Family</h3>
        <Details
          rows={[
            ["Father's name", d.fatherName],
            ["Mother's name", d.motherName],
            ["Parent's mobile", d.parentMobile],
          ]}
        />

        <h3 className="section-title">Address</h3>
        <Details
          rows={[
            ['Permanent', d.permanentAddress],
            ['Current', d.currentAddress],
          ]}
        />
        <p className="muted-text">Something wrong here? Raise a grievance under Academic, or contact your department office.</p>
      </section>
    </>
  );
}
