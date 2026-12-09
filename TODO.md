# TODO

Things we've agreed to do later. Move items to "Done" (or delete them) as they land.

## Campus map

- [ ] Buy **Modern Exteriors** by LimeZu — https://limezu.itch.io/modernexteriors ($2.50 on sale, normally $5, updates included)
  - Download `Modern_Exteriors_v42.3` (222 MB, not the RPG Maker zip) and unzip into `assets/`
  - License: use/edit freely, **no redistributing the raw files**, **credit required** (link to the pack)
  - Keep the GitHub repo **private** while raw tile PNGs are in it
- [ ] Decide the first campus layout (4–5 buildings + rough positions)
  - DOCS.md: Classroom, Library, Club Room, Event Hall, Department Office
  - README also lists: Labs, Admin Block, Auditorium, Cafeteria, Hostels, Parking, Placement Cell
- [ ] Set up Phaser + Tiled pipeline: paint map in Tiled → export JSON → load in Phaser
  - Walking avatar, collision layer, door trigger zones ("walk into the library → library opens")
- [ ] Add LimeZu credit to the app and README
- [ ] Later: buy **Modern Interiors** (separate pack) for building insides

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

- [x] ERP-style records with demo data, modelled on the GEHU student portal: student fees (pay-now demo), exams & results, assignments, notices, grievances, placement, full profile and student card; teacher marks entry, assignments & review, notices, profile; admin fees, exams, notices, grievances, placement
- [x] Teacher / mentor attendance marking (classes + PBL)
- [x] Login with Student / Teacher / Admin account types
- [x] Admin dashboard: overview, attendance monitoring, users (add, reset password), assign teachers to classes/PBL, change own password
