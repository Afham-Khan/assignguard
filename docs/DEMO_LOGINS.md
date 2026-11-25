# Demo logins

Seeded by `php artisan db:seed` (`Database\Seeders\DemoSeeder`, idempotent). Every demo account uses the password **`Password123`**.

| Role | Name | Email |
|---|---|---|
| Admin | Admin Office | `admin@assignguard.test` |
| Teacher | Dr. Sana Malik (SE-312, SE-341) | `sana.malik@assignguard.test` |
| Teacher | Bilal Ahmed (CS-221) | `bilal.ahmed@assignguard.test` |
| Student | Ayesha Siddiqui … Zeeshan Haider (30 students) | `student01@assignguard.test` … `student30@assignguard.test` |

Student numbers follow the email: `student07` is `FA23-BSE-007`.

## Courses and join codes

| Course | Teacher | Join code | Students enrolled |
|---|---|---|---|
| SE-312 Web Engineering (Fall 2026, A) | Sana Malik | `WEBENG26` | student01–30 |
| CS-221 Data Structures (Fall 2026, B) | Bilal Ahmed | `DSTRUC26` | student01–20 |
| SE-341 Software Quality Engineering (Fall 2026, A) | Sana Malik | `SQUALT26` | student11–30 |

## Assignment states (dates are relative to the day you seed)

| Course | Assignment | State |
|---|---|---|
| SE-312 | A1: Responsive Portfolio Page | closed |
| SE-312 | A2: REST API Design Report | published, past due, late window open 2 more days |
| SE-312 | A3: Sanctum SPA Authentication | published, due in 7 days |
| SE-312 | A4: Final Project Proposal | draft |
| SE-312 | Quiz 2 Reflection | published, scheduled (visible in 3 days) |
| CS-221 | Lab 3: Linked List Implementation | closed (code) |
| CS-221 | Lab 5: Binary Search Tree | published, due in 5 days (code) |
| CS-221 | Assignment 2: Hashing Analysis | published, past due, no late window |
| SE-341 | Test Plan for a Submission Portal | published, due in 10 days, similarity shown to students |
| SE-341 | Code Review Checklist | draft |

Submissions are seeded by `SubmissionDemoSeeder` (SE-312 A2 essays with flagged pairs, CS-221 Lab 3 code). See `docs/TESTING_GUIDE.md`.
