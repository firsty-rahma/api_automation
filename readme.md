# API Test Automation Suite

[![API Tests](https://github.com/firsty-rahma/api_automation/actions/workflows/api-tests.yml/badge.svg)](https://github.com/firsty-rahma/api_automation/actions/workflows/api-tests.yml)

[📊 View the latest Allure test report](https://firsty-rahma.github.io/api_automation/)

Automated API tests for the public [Restful-Booker](https://restful-booker.herokuapp.com) demo API, written in JavaScript with Mocha, Chai, Supertest, and Joi. Reports are generated with Allure and published by GitHub Actions.

Each test checks the status code, the response shape (Joi schema), and where relevant the stored values. The suite also documents defects found in the API (see [Known API deviations](#known-api-deviations)).

## Setup and how to run

**Prerequisites:** Node.js `^20.19.0 || >=22.12.0` (CI uses Node 24) and npm.

The suite reads its configuration from environment variables. A local `.env` file is loaded automatically when present, and a variable that is already set in the environment takes precedence. Copy the example file to get started:

```bash
cp .env.example .env
```

On Windows PowerShell, use `Copy-Item .env.example .env`.

| Variable | Purpose | Demo value |
|---|---|---|
| `BASE_URL` | Base URL of the API under test | `https://restful-booker.herokuapp.com` |
| `ADMIN_USERNAME` | Username for `POST /auth` | `admin` |
| `ADMIN_PASSWORD` | Password for `POST /auth` | `password123` |

The values above are the demo API's public credentials and appear only in `.env.example` and the CI defaults; `.env` is gitignored. If a required variable is missing, the suite fails fast with a clear error before any test runs.

```bash
npm install
npm test

# Optional: build and open the Allure HTML report locally
npm run allure:generate
npm run allure:open
```

`npm test` runs every `*.test.js` under `tests/` with a 30-second timeout. To run the booking suite directly: `npx mocha tests/booking.test.js --timeout 30000`. The timeout matters because the demo API is hosted on a free tier and can take several seconds to respond.

The tests create bookings on the shared public server and delete them afterward in an `after` hook. If a run is interrupted, a few test bookings may be left behind.

## CI and reporting

Continuous integration runs on GitHub Actions using [`.github/workflows/api-tests.yml`](.github/workflows/api-tests.yml):

| Trigger | When it runs |
|---|---|
| `push` | Every push to `main` |
| `pull_request` | Pull requests targeting `main` |
| `schedule` | Nightly at 06:00 UTC (`0 6 * * *`) to catch changes in the live demo API even when no code changed |
| `workflow_dispatch` | Manually from **Actions → API Tests → Run workflow** |

The **Run API tests** job runs on Ubuntu with Node.js 24:

1. Installs dependencies with `npm ci` from `package-lock.json`.
2. Runs `npm test` (Mocha with the Allure reporter, writing results to `allure-results/`).
3. Generates the HTML report into `allure-report/` with `npm run allure:generate`. This step and the next one run even if the tests fail, so failures can be inspected.
4. Uploads the report as the `allure-report` artifact, kept for 14 days.

On `main`, once the tests pass, the **Publish Allure report** job deploys that report to GitHub Pages. Pull requests never deploy, and a failed run leaves the last passing report online. Reports are generated fresh on each run; cross-run history would require [Allure's self-hosted storage](https://allurereport.org/docs/self-hosted-storage/).

**Where to view results:**

- **Live report (latest passing run on `main`):** <https://firsty-rahma.github.io/api_automation/>
- **Any single run (including PRs and failures):** open the run under **Actions**, then download the `allure-report` artifact from its **Artifacts** section (unzip and open `index.html`).
- **Logs:** Mocha's spec output is printed in the **Run API tests** step log.
- **Locally:** `npm test`, then `npm run allure:generate` + `npm run allure:open`.

In CI, the same three variables are set in the `env` block of the **Run API tests** job using the demo API's public values. To point CI at a different environment, change those values in the workflow (or store them as repository **Variables** `BASE_URL` / `ADMIN_USERNAME` and **Secret** `ADMIN_PASSWORD` under **Settings → Secrets and variables → Actions** and reference them with `${{ vars.BASE_URL }}` and `${{ secrets.ADMIN_PASSWORD }}`).

## Flaky tests and nightly runs

The suite runs against a shared free-tier demo server. Cold starts, slow responses, and occasional network or 5xx errors are expected, so a failure in the nightly run is a signal to review — not automatically a regression in this repository.

How failures are handled:

1. **Re-run once.** Open the failed run in **Actions** and click **Re-run failed jobs**. A single retry separates a transient API hiccup from a reproducible problem. On `main`, a successful re-run republishes the report; PRs update their check status.
2. **Passes on re-run → treat as flaky/environmental.** No test changes are needed. If the same test flakes repeatedly, open an issue with the run link and timestamps.
3. **Fails again, or fails consistently on a PR → treat as a real failure.** Investigate and fix before merging; don't keep re-running until it turns green.
4. **Don't mask flakiness.** Never delete tests, loosen assertions, or add blind retries to code or CI to get a green build. Fix the root cause instead (test isolation, waits/timeouts, data setup).
5. **A known-deviation test failing is the expected signal** that Restful-Booker fixed a quirk listed below; update the test and the table.
6. **Nightly failures** are reviewed the next working day and don't block unrelated PRs; open a PR only when a fix or test update is needed.

## Project structure

```
project-root/
├── .github/
│   └── workflows/
│       └── api-tests.yml      # CI: run tests, build and publish Allure report
├── config/
│   └── config.js              # loads .env and validates required variables
├── tests/
│   └── booking.test.js        # all test cases
├── schemas/
│   └── booking.schema.js      # Joi response schemas
├── testData/
│   └── booking.data.js        # buildBooking() payload factory
├── helpers/
│   └── cleanup.js             # tracks and deletes bookings created by tests
├── .env.example               # required environment variables (demo values)
├── .mocharc.json              # Mocha setup and Allure reporter
├── package.json
└── readme.md
```

`allure-results/` and `allure-report/` are generated locally by the Allure reporter and generator and are gitignored, along with `.env` and `node_modules/`.

## What the tests cover

**Get Booking Id**
- List of booking ids returns 200 and matches the list schema
- Single booking returns 200 and matches the booking schema
- Non-existent id returns 404

**Filter Bookings** (creates two fresh bookings with unique names and future dates)
- `firstname` and `lastname` filters return only the matching booking; unknown and partial names return an empty list
- Combining `firstname` and `lastname` requires both to match
- `checkin` returns bookings checking in after the supplied date
- `checkout` returns bookings checking out on or before the supplied date, the reverse of the docs (recorded as a known deviation)
- Name, `checkin`, and `checkout` filters are applied together

**Create Booking**
- Valid booking returns 200, matches the schema, and the stored booking equals the payload sent
- Numeric-string `totalprice` is converted to a number
- Negative cases (missing field, empty body, non-numeric `totalprice`, invalid `checkin`), recorded as known deviations

**Update Booking** (uses its own booking and a token from `POST /auth`)
- `PUT` replaces the whole booking
- `PATCH` changes only the fields sent; the others keep their values
- `DELETE` removes the booking, confirmed by a follow-up `GET` returning 404

**Authorization**
- `PUT` without a token returns 403 and the booking is unchanged
- `DELETE` with an invalid token returns 403 and the booking still exists

## Known API deviations

Tests for these cases assert the API's actual behavior and carry a `KNOWN DEVIATION` comment. If the API is ever fixed, the test fails, which is the signal to update it.

| # | Endpoint | Scenario | Expected | Actual |
|---|----------|----------|----------|--------|
| 1 | `POST /booking` | Required field missing | 400 | 500 |
| 2 | `POST /booking` | Empty request body | 400 | 500 |
| 3 | `POST /booking` | Non-numeric `totalprice` | 400 | 200, `totalprice` stored as `null` |
| 4 | `POST /booking` | Invalid `checkin` date | 400 | 200, stored as `"0NaN-aN-aN"` |
| 5 | `DELETE /booking/:id` | Successful delete | 204 | 201 |
| 6 | `GET /booking?checkin=` | Booking checks in on the supplied date | Included (docs: `checkin >= date`) | Excluded (strictly after) |
| 7 | `GET /booking?checkout=` | Booking checks out after the supplied date | Included (docs: `checkout >= date`) | Excluded; only bookings checking out on or before the date are returned |

Numbers 3 and 4 are the most serious: the API reports success and silently stores corrupted data.
