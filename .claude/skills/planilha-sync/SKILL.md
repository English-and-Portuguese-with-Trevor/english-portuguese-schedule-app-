---
name: planilha-sync
description: Check the schedule app's database against the Planilha dos alunos and bring it into line, the sheet being the truth (Trevor, 2026-12-01). Use when Trevor says "sync the planilha", "check the sheet", "are these in sync", before writing a WhatsApp update or mirroring a sheet change, and whenever a count on the sites looks wrong.
---

# Planilha sync

The Planilha dos alunos is the center of truth (Trevor, 2026-12-01: "Consider the planilha as the center of truth, I'll let you know if there are any discrepancies"). The database follows it, never the other way round, except in the one step where a class Trevor marks done on the sites or asks a WhatsApp update for is written to both (the `whatsapp-update` skill).

## Steps

1. Read the sheet (Google Sheets connector, tab Página1, rows above EX ALUNOS): per student the package P and classes done N from "Aulas feitas" ("N / P"; a student's rows agree, if they don't say so and use the row whose notes are newest), the weekly times, the Meet link, the notes.
2. Read the database in one query: every profile with a `class_package`, its `earlier_classes`, and its counted classes (CONFIRMED with `completed_at`, plus late cancellations); the site shows `completed % P` (P of P when it divides evenly), `completed` = counted + `earlier_classes`.
3. Compare, student by student: P, N, and the coming weeks' CONFIRMED bookings against the weekly times and Meet link. A sheet student with no account (a hold on Trevor's own account, or a 6-class package the database can't hold) is only listed.
4. Fix the database where it differs:
   - `class_package` = the sheet's P.
   - A class the sheet's notes name as counted that isn't marked: set `completed_at`. A late cancellation the notes say counts: `late_cancellation`.
   - Then set `earlier_classes` to the smallest value of 0 or more that makes the site's number equal N. It is the adjustment number: don't unmark a class to make a count fit unless the notes name that class as not counted.
   - Weekly times and links: the `new-student` skill's steps.
5. Read the counts back and confirm every student matches. Tell Trevor in a short table what differed and what was changed (old and new values), and anything the sheet itself leaves unclear. Nothing is emailed or sent.

## Never
- Change the sheet to match the database.
- Grant lifetime access or change lesson access here.
