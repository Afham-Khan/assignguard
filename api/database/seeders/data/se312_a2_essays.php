<?php

/*
 * Demo essays for SE-312 "A2: REST API Design Report", keyed by student number suffix.
 * Written for the demo, modelled on tests/fixtures/similarity:
 *   03 is a near copy of 01, 04 is a light paraphrase of 02 (like fixture essay 02),
 *   06 copies two paragraphs of 05 (like fixture essay 03), 07 and 08 paste the question (starter text).
 *   Everything else is an independent original. A list value means several versions (oldest first).
 */

return [
    '001' => [
        <<<'TXT'
        Draft outline. Resources: books, copies, members, loans. Books are titles and copies are the physical items on the shelf. Routes will use plural nouns under /api/v1. Returning a book will be a PATCH on the loan. Still need to write the status code and validation sections and explain Form Requests.
        TXT,
        <<<'TXT'
        My design treats the library as a small set of nouns that clients can read and change through predictable URLs. The core resources are books, copies, members and loans. A book describes a title with its ISBN and authors, while a copy is the physical item on a shelf, because one title can have five copies with different conditions and locations.

        Routes follow plural nouns: GET /api/v1/books lists titles with pagination, GET /api/v1/books/{id} returns one title with its available copy count, and POST /api/v1/loans creates a loan for a copy and a member. Returning a book is modelled as PATCH /api/v1/loans/{id} with a returned_at value instead of a verb such as /returnBook, which keeps the interface consistent.

        Status codes carry meaning. A successful creation answers 201 with a Location header, a missing book answers 404, and trying to borrow a copy that is already on loan answers 409 Conflict. Validation errors answer 422 with an errors object keyed by field so the front end can show each message next to its input.

        In Laravel each write endpoint has a Form Request. StoreLoanRequest checks that copy_id exists, that the member has fewer than five active loans and that the member account is not suspended. API Resources such as BookResource decide exactly which fields leave the server, so internal columns like cost price never appear in a response.
        TXT,
    ],

    '002' => <<<'TXT'
        A library API has to serve two audiences: the librarians who manage the catalogue and the members who search it and borrow from it. I started by listing what each audience needs to do and only then turned those needs into resources and routes.

        The catalogue is exposed as /authors, /books and /categories. Members use /members/me to read their own profile and /members/me/loans to see what they have borrowed. Reservations get their own resource, /reservations, because a reservation has a lifecycle of its own: it is created, it waits in a queue, it becomes ready for pickup and finally it expires or is collected.

        For errors I return a single envelope with a success flag, a human readable message, a short machine code and optional field errors. Unauthenticated requests receive 401, a member trying to open another member's loans receives 403, and a reservation for a book that has free copies on the shelf receives 422 with the code copies-available, telling the client to borrow instead.

        Security is handled at three layers. Sanctum protects every route except search. Policies check ownership, for example LoanPolicy only lets a member view their own loans while a librarian may view all of them. Finally the borrow and reserve routes are rate limited to ten requests per minute per member so that a script cannot reserve the entire catalogue.
        TXT,

    '003' => <<<'TXT'
        My design treats the library as a small set of nouns that clients can read and update through predictable URLs. The main resources are books, copies, members and loans. A book describes a title with its ISBN and authors, while a copy is the physical item on a shelf, because one title can have five copies with different conditions and locations.

        Routes follow plural nouns: GET /api/v1/books lists titles with pagination, GET /api/v1/books/{id} returns one title with its available copy count, and POST /api/v1/loans creates a loan for a copy and a member. Returning a book is modelled as PATCH /api/v1/loans/{id} with a returned_at value instead of a verb like /returnBook, which keeps the interface consistent.

        Status codes carry meaning. A successful creation answers 201 with a Location header, a missing book answers 404, and trying to borrow a copy that is already on loan answers 409 Conflict. Validation errors return 422 with an errors object keyed by field so the front end can show each message next to its input.

        In Laravel every write endpoint has a Form Request. StoreLoanRequest checks that copy_id exists, that the member has fewer than five active loans and that the member account is not suspended. API Resources such as BookResource decide exactly which fields leave the server, so internal columns like cost price never appear in a response.
        TXT,

    '004' => <<<'TXT'
        A library API must serve two audiences: the librarians who manage the catalogue and the members who search it and borrow from it. I began by listing what each audience needs to do and only then turned those needs into resources and routes.

        The catalogue is exposed as /authors, /books and /categories. Members use /members/me to read their own profile and /members/me/loans to check what they have borrowed. Reservations get a separate resource, /reservations, since a reservation has a lifecycle of its own: it is created, it waits in a queue, it becomes ready for collection and in the end it expires or is collected.

        For errors I return one envelope with a success flag, a human readable message, a short machine code and optional field errors. Unauthenticated requests get 401, a member trying to open another member's loans gets 403, and a reservation for a book that has free copies on the shelf receives 422 with the code copies-available, which tells the client to borrow instead.

        Security is handled at three levels. Sanctum protects every route apart from search. Policies check ownership, for example LoanPolicy only lets a member view their own loans while a librarian can view all of them. Lastly the borrow and reserve routes are rate limited to ten requests per minute per member so that a script cannot reserve the whole catalogue.
        TXT,

    '005' => <<<'TXT'
        Before writing any route I drew the data model, because a REST API is only as clean as the entities behind it. The library has members, librarians, books, physical copies, loans and fines. Fines were the surprise: they belong to a loan, not to a member, so the natural URL is /loans/{loan}/fine rather than a separate top-level collection.

        Pagination, filtering and sorting are shared by every list endpoint. A client can call /books?search=tolkien&category=fantasy&sort=published_at&direction=desc&page=2, and the response includes a meta block with the current page, the page size and the total count. Sorting is restricted to a whitelist of columns so that user input never reaches the ORDER BY clause unchecked.

        Idempotency matters for payments. When a member pays a fine the client sends POST /loans/{loan}/fine/payments with an Idempotency-Key header; if the network drops and the request is retried, the server recognises the key and returns the original payment instead of charging twice.

        Laravel makes the design concrete. Route model binding turns {loan} into a Loan model and returns 404 automatically when it does not exist. Form Requests hold validation rules and custom messages, Policies hold authorisation, and API Resources shape the JSON so that the database schema can change without breaking mobile clients that are already installed on phones.

        A final concern is time. Due dates are stored in UTC and converted only in the interface, loans that become overdue are detected by a scheduled job every night, and that job sends a reminder one day before the due date so that fewer fines are created in the first place.
        TXT,

    '006' => <<<'TXT'
        The assignment asked for a REST API for a library, and I approached it from the point of view of a mobile app that members would install. A mobile client is slow to update, so every decision had to keep old versions of the app working for at least a year after release.

        The first decision was versioning. All routes live under /api/v1 and a breaking change would create /api/v2 while v1 keeps running. Fields are only ever added to responses, never renamed, and the app ignores fields it does not recognise.

        Pagination, filtering and sorting are shared by every list endpoint. A client can call /books?search=tolkien&category=fantasy&sort=published_at&direction=desc&page=2, and the response includes a meta block with the current page, the page size and the total count. Sorting is restricted to a whitelist of columns so that user input never reaches the ORDER BY clause unchecked.

        Payments need the same care. When a fine is paid, the app sends POST /loans/{loan}/fine/payments carrying a unique key in a header; if the connection drops and the app retries, the server recognises the key and returns the original payment instead of charging twice.

        To finish, I would document every route with OpenAPI so the mobile developers can generate their client code, and I would add feature tests for each status code the app depends on, because a silent change from 422 to 400 would break error messages on thousands of phones.
        TXT,

    '007' => <<<'TXT'
        Design the REST API for a library system. Document resources, routes, status codes and validation rules.

        Answer: I organised the system around the borrowing journey of a single student. She searches the catalogue, opens a title, sees which branch has a copy, places a hold, collects it, renews it once and returns it. Each step became a request, and each noun in that story became a resource: titles, branches, holds and checkouts.

        Holds are the most interesting part. A hold is created with POST /holds, and the server answers 202 Accepted when the student joins a waiting list rather than 201, because nothing is ready yet. When a copy comes back the hold changes to ready and the student receives a notification with a pickup deadline.

        Validation lives in Form Requests. A hold needs a title_id that exists, a branch_id that offers pickup, and the rule that a student cannot hold the same title twice. Renewals are refused with 409 when another student is waiting, and the message explains why so the student is not left guessing.
        TXT,

    '008' => <<<'TXT'
        Question: Design the REST API for a library system. Document resources, routes, status codes and validation rules.

        I wanted the API to be boring in the best sense, meaning that a developer who has used any modern web service can guess most endpoints without reading the manual. Collections are plural, identifiers are integers, timestamps are UTC strings, and every response uses the same wrapper.

        My resource list is short: publishers, titles, items, patrons, checkouts and holds. Items are the barcoded objects; titles are what patrons search for. A checkout links one item to one patron with a due date, and renewing it is a PATCH that moves the due date forward by fourteen days.

        The validation rules I documented include a maximum of eight items per patron, no checkout when unpaid fines exceed five hundred rupees, ISBN-13 format for new titles, and a due date that can never be in the past. Each failed rule maps to 422 and a stable error code that the front end can translate into Urdu or English.
        TXT,

    '009' => <<<'TXT'
        Versioning was the centre of my report. A library API outlives the first app that uses it, so I placed every route under /api/v1 and promised clients that v1 would never remove a field. When a field must change, the old one stays for six months and responses carry a Deprecation header with the date it disappears.

        Librarians use a web dashboard, kiosks in the hall use a reduced set of read-only endpoints, and both read the same documentation, which lists for every route the method, the expected body, the possible status codes and an example response.
        TXT,

    '010' => [
        <<<'TXT'
        First attempt, uploaded early so I have a receipt. The API will expose books, members and loans and use JSON everywhere. I plan to discuss caching and conditional requests in the final version, together with the error format and the validation of new loans.
        TXT,
        <<<'TXT'
        Most traffic to a library API is reading, so I focused on caching. Catalogue responses include an ETag computed from the last update time of the title and its copies. A client that already holds the page sends If-None-Match and receives 304 Not Modified with an empty body, which saves bandwidth for the kiosk tablets on the slow campus network.

        Write endpoints such as creating a loan are never cached, and after a loan is created the server touches the title so its ETag changes. Errors use one JSON shape with a message and a code, and validation failures list every invalid field at once instead of stopping at the first.
        TXT,
    ],

    '011' => <<<'TXT'
        I explored hypermedia: every response includes a links object so that clients discover what they may do next. A title that has free copies returns a borrow link, a title with none returns a reserve link instead, and a loan that may still be renewed returns a renew link. The client therefore never hard-codes the business rules about who can renew what.

        Status codes stay conventional, with 201 for created loans, 204 for a cancelled reservation and 422 for rule violations, and the links never replace proper authorisation on the server.
        TXT,

    '012' => <<<'TXT'
        Authentication differs for the two clients of the library. The librarian web dashboard runs on the same domain as the API, so it uses the cookie-based SPA flow of Sanctum: it first fetches the CSRF cookie, then posts credentials, and the session cookie is httpOnly so scripts cannot steal it.

        The member mobile app cannot rely on cookies, so it receives a personal access token with limited abilities such as loans:read and holds:write. Logging out deletes that token on the server, and an admin can revoke every token of a lost phone from the dashboard.
        TXT,

    '013' => <<<'TXT'
        An API design is only trustworthy when tests describe it. For every route I wrote at least four PHPUnit feature tests: the happy path, a validation failure, a request by someone without permission, and a request for a record that belongs to another member. The tests assert the status code, the JSON structure and the database state after the call.

        Factories create members with overdue books or unpaid fines, so a single line sets up awkward scenarios, and RefreshDatabase gives each test a clean schema in the separate testing database.
        TXT,

    '014' => <<<'TXT'
        Search deserves its own endpoint because members type messy queries. GET /search?q= looks across titles, authors and subjects, ignores letter case and accents, and ranks exact title hits first. In PostgreSQL I would use a generated tsvector column with a GIN index so that searching fifty thousand records stays under a hundred milliseconds.

        Empty queries return 422 with a friendly message, extremely long queries are cut to one hundred characters, and results are paginated twenty at a time with the total count in the meta section.
        TXT,

    '015' => <<<'TXT'
        My section on errors argues that a consistent failure format is part of the contract. Every error, from a missing route to a database outage, returns the same JSON keys: success set to false, a sentence a librarian can read, a stable code like loan-limit-reached, and field errors where relevant.

        Stack traces are never shown outside debug mode; instead each response carries a request identifier that also appears in the server log, so support staff can find the exact failure when a member reports a problem at the counter.
        TXT,

    '016' => <<<'TXT'
        Librarians often receive hundreds of new titles from a supplier spreadsheet, so I added a bulk import endpoint. POST /imports accepts a CSV file and immediately returns 202 Accepted with the location of an import resource. A queued job validates each row, creates titles and copies, and records row-level problems such as a malformed ISBN.

        The client polls GET /imports/{id} to see progress and finally downloads a report listing skipped rows, which is far better than a request that times out after thirty seconds.
        TXT,

    '017' => <<<'TXT'
        Rate limiting protects a public API from scripts and accidents. I proposed three limits: login attempts are capped at five per minute for each email and IP pair, search is capped at sixty requests per minute per client, and holds at ten per hour per member.

        When a limit is reached the server returns 429 Too Many Requests with a Retry-After header, and the app shows a countdown instead of a vague error. Limits are configured in one service provider so the numbers can be tuned after watching real usage.
        TXT,

    '018' => <<<'TXT'
        Deleting records in a library is dangerous because loans and fines refer to them for years. I therefore never hard delete titles or members through the API. A withdrawn title is archived with a timestamp, disappears from search, and still appears inside old loan histories.

        Requests for an archived item return 410 Gone rather than 404, telling the client the record existed but was removed on purpose. Only an administrator can restore it, and every archive or restore action is written to an audit log with the user and the time.
        TXT,

    '019' => <<<'TXT'
        I documented the whole API in an OpenAPI 3 file kept next to the code. Each path lists parameters, request bodies with examples, and every status code it can return, including the shape of the error envelope.

        The file powers an interactive page where students on the project team can try requests, and a continuous integration step fails the build when a route exists in Laravel but is missing from the specification. This keeps the documentation honest, which matters more than its length.
        TXT,

    '020' => <<<'TXT'
        Concurrency is the hidden problem in a reservation system. Two members can press reserve on the last copy at the same second. My design wraps the reservation in a database transaction and locks the copy row with SELECT FOR UPDATE, so the second request waits, sees the copy is taken and receives 409 Conflict with a suggestion to join the waiting list.

        A unique index on active reservations per copy acts as a final safety net, because application checks alone can always be raced by a determined client.
        TXT,
];
