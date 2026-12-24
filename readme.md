# API Test Automation Suite

[![API Tests](https://github.com/firsty-rahma/api_automation/actions/workflows/api-tests.yml/badge.svg)](https://github.com/firsty-rahma/api_automation/actions/workflows/api-tests.yml)

Automated API tests for the public [Restful-Booker](https://restful-booker.herokuapp.com) demo API, written in JavaScript with Mocha, Chai, Supertest, and Joi.

Each test checks the status code, the response shape (Joi schema), and where relevant the stored values. The suite also documents defects found in the API (see [Known API deviations](#known-api-deviations)).

## Setup and how to run

**Prerequisites:** Node.js and npm.

```
npm install
npm test
```

`npm test` runs every `*.test.js` under `tests/` with a 30-second timeout. To run the booking suite directly: `npx mocha tests/booking.test.js --timeout 30000`. The timeout matters because the demo API is hosted on a free tier and can take several seconds to respond.

The tests create bookings on the shared public server and delete them afterward in an `after` hook. If a run is interrupted, a few test bookings may be left behind.

## Project structure

```
project-root/
├── tests/
│   └── booking.test.js      # all test cases
├── schemas/
│   └── booking.schema.js    # Joi response schemas
├── testData/
│   └── booking.data.js      # buildBooking() payload factory
├── helpers/
│   └── cleanup.js           # tracks and deletes bookings created by tests
└── package.json
```

## What the tests cover

**Get Booking Id**
- List of booking ids returns 200 and matches the list schema
- Single booking returns 200 and matches the booking schema
- Non-existent id returns 404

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

Numbers 3 and 4 are the most serious: the API reports success and silently stores corrupted data.