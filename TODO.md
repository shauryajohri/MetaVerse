# TODO

Things we've agreed to do later. Move items to "Done" (or delete them) as they land.

## Campus map

Inside first, outside later. The GEHU main building is walkable, all 7 floors (basement, ground, 1st–5th): `client/public/maps/floor-*.json` (open one in Tiled to edit), joined by stairs and two lifts, with Phaser in `client/src/campus/`. Which department is on which floor comes from student campus-tour videos; where rooms sit *within* a floor is our guess. The art lives in `client/public/limezu/` and is git-ignored.

- [ ] Check the floors against the real building and move rooms that are in the wrong place (edit `FLOORS` in `scripts/build-college-map.mjs`, or the floor's .json in Tiled)
- [ ] Buy the full **Modern Interiors** ($1.50+, https://limezu.itch.io/moderninteriors). We only have the free version: 4 characters, one small furniture sheet, and a non-commercial licence.
- [ ] Check where the lecture theatres really are: LT-101/102 (1st floor) and LT-301 (3rd) are a best guess — the videos only say they're the big B.Tech rooms
- [ ] Doors that open and close (doorways are open gaps for now)
- [ ] Furniture depth: the avatar should walk *behind* tall things (shelves, desks), not always in front
- [ ] Pick your avatar (it's chosen by user id for now) and show other students on the map in real time
- [ ] Other blocks: the Agriculture building (BBA, B.Com, B.Sc classes) and the new B.Tech building
- [ ] Outside campus: **Modern Exteriors** ($2.50 on sale, normally $5), laid out like the real GEHU campus (two domed blocks, the ground, courts, bus parking — noted from Google Maps)
- [ ] Add the LimeZu credit to the app and README (required by the licence)

## Attendance & data

- [ ] PostgreSQL schema + move users, students, attendance and PBL out of the in-memory store
- [ ] Replace demo subjects/faculty with the real Semester 5 timetable
- [ ] GEHU ERP import (records already carry a `source` field for this)
- [ ] Swap the demo university records (fees, results, placement drives, personal details) for real ones — everything in `server/src/records.js` is made up
- [ ] Still missing from the ERP: hostel, library, admit-card printing, teacher feedback forms, document upload

## Admin

- [ ] Replace the demo admin account `A0001` with your own admin login (Settings → change password, or add a new admin in Users)
- [ ] Admin: create/edit subjects and PBL groups, move students between groups, deactivate users

## Housekeeping

- [ ] Decide the tech stack and update README sections to match: README says Godot / FastAPI / Flutter, code is React + Electron / Express
- [ ] Set a real `JWT_SECRET` in `server/.env` before any deployment
- [ ] Desktop installer (electron-builder)
- [ ] Password reset flow (currently "ask your admin")

## Done

- [x] Washrooms (boys and girls, every floor) and B.Tech lecture theatres
- [x] Walkable GEHU main building, 7 floors joined by stairs and lifts: Phaser + Tiled maps, avatar, collisions, rooms that open their dashboard pages

- [x] ERP-style records with demo data, modelled on the GEHU student portal: student fees (pay-now demo), exams & results, assignments, notices, grievances, placement, full profile and student card; teacher marks entry, assignments & review, notices, profile; admin fees, exams, notices, grievances, placement
- [x] Teacher / mentor attendance marking (classes + PBL)
- [x] Login with Student / Teacher / Admin account types
- [x] Admin dashboard: overview, attendance monitoring, users (add, reset password), assign teachers to classes/PBL, change own password
