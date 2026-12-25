// tests/booking.test.js
const { randomUUID } = require("node:crypto");
const request = require("supertest");
const { expect } = require("chai");
const { bookingIdListSchema, bookingSchema, createBookingSchema } = require("../schemas/booking.schema");
const { buildBooking } = require("../testData/booking.data");
const { trackBooking, deleteTrackedBookings } = require("../helpers/cleanup");
const { baseUrl, admin } = require("../config/config");

// Remove traced booking
after(async function () {
    this.timeout(60000);
    await deleteTrackedBookings();
});

// Test that related with getting booking id
describe("Get Booking Id", () => {
    it("Returns the ids of all the bookings that exist", async() => {
        const response = await request(baseUrl).get("/booking").set('Accept', 'application/json');

        expect(response.status).to.equal(200);
        expect(response.headers['content-type']).to.include('application/json');

        const { error } = bookingIdListSchema.validate(response.body);
        expect(error).to.be.undefined;
    });

    it("Returns a specific booking based upon the booking id provided", async() => {
        // Create a fresh booking so this test does not depend on another test or a shared booking.
        const created = await request(baseUrl).post("/booking")
            .set('Accept', 'application/json')
            .send(buildBooking());

        expect(created.status).to.equal(200);
        trackBooking(created.body.bookingid);

        const response = await request(baseUrl)
            .get(`/booking/${created.body.bookingid}`)
            .set('Accept', 'application/json');

        expect(response.status).to.equal(200);
        expect(response.headers['content-type']).to.include('application/json');

        const { error } = bookingSchema.validate(response.body);
        expect(error).to.be.undefined;
    });

    it("Returns 404 when the booking id does not exist", async() => {
        const response = await request(baseUrl).get("/booking/999999999").set('Accept', 'application/json');

        expect(response.status).to.equal(404);
    });
});

describe("Filter Bookings", () => {
    const runId = randomUUID().slice(0, 8);
    const bookingA = buildBooking({
        firstname: `Filter${runId}A`,
        lastname: `Surname${runId}A`,
        bookingdates: { checkin: "2031-03-10", checkout: "2031-03-15" }
    });
    const bookingB = buildBooking({
        firstname: `Filter${runId}B`,
        lastname: `Surname${runId}B`,
        bookingdates: { checkin: "2031-05-10", checkout: "2031-05-15" }
    });
    let bookingIdA;
    let bookingIdB;

    const createTrackedBooking = async (payload) => {
        const response = await request(baseUrl).post("/booking")
            .set('Accept', 'application/json')
            .send(payload);

        expect(response.status).to.equal(200);
        expect(response.body.bookingid).to.be.a("number");
        trackBooking(response.body.bookingid);

        return response.body.bookingid;
    };

    const getFilteredIds = async (query) => {
        const response = await request(baseUrl).get("/booking")
            .query(query)
            .set('Accept', 'application/json');

        expect(response.status).to.equal(200);
        expect(response.headers['content-type']).to.include('application/json');

        const { error } = bookingIdListSchema.validate(response.body);
        expect(error).to.be.undefined;

        return response.body.map((item) => item.bookingid);
    };

    before(async function () {
        this.timeout(60000);
        bookingIdA = await createTrackedBooking(bookingA);
        bookingIdB = await createTrackedBooking(bookingB);
    });

    it("Filters bookings by firstname", async () => {
        const ids = await getFilteredIds({ firstname: bookingA.firstname });

        expect(ids).to.include(bookingIdA);
        expect(ids).to.not.include(bookingIdB);
        expect(ids).to.have.lengthOf(1);
    });

    it("Filters bookings by lastname", async () => {
        const ids = await getFilteredIds({ lastname: bookingB.lastname });

        expect(ids).to.include(bookingIdB);
        expect(ids).to.not.include(bookingIdA);
        expect(ids).to.have.lengthOf(1);
    });

    it("Requires both names to match when firstname and lastname are combined", async () => {
        const matching = await getFilteredIds({
            firstname: bookingA.firstname,
            lastname: bookingA.lastname
        });
        expect(matching).to.deep.equal([bookingIdA]);

        const mismatched = await getFilteredIds({
            firstname: bookingA.firstname,
            lastname: bookingB.lastname
        });
        expect(mismatched).to.deep.equal([]);
    });

    it("Returns an empty list for unknown or partial names", async () => {
        const unknown = await getFilteredIds({ firstname: `Unknown${runId}` });
        expect(unknown).to.deep.equal([]);

        const partial = await getFilteredIds({ lastname: bookingA.lastname.slice(0, -1) });
        expect(partial).to.deep.equal([]);
    });

    it("Filters bookings by checkin date to bookings checking in after that date", async () => {
        const beforeBoth = await getFilteredIds({ checkin: "2031-03-09" });
        expect(beforeBoth).to.include(bookingIdA);
        expect(beforeBoth).to.include(bookingIdB);

        const between = await getFilteredIds({ checkin: "2031-04-01" });
        expect(between).to.not.include(bookingIdA);
        expect(between).to.include(bookingIdB);

        const afterBoth = await getFilteredIds({ checkin: "2031-05-11" });
        expect(afterBoth).to.not.include(bookingIdA);
        expect(afterBoth).to.not.include(bookingIdB);
    });

    it("Excludes a booking checking in on the supplied date (known deviation: docs say greater than or equal)", async () => {
        // KNOWN DEVIATION: the docs say checkin returns bookings with a checkin
        // date greater than or equal to the supplied date. The API compares the
        // stored YYYY-MM-DD date against an ISO timestamp, so the supplied date
        // itself is excluded (strictly greater than).
        const ids = await getFilteredIds({ checkin: "2031-03-10" });

        expect(ids).to.not.include(bookingIdA);
        expect(ids).to.include(bookingIdB);
    });

    it("Filters bookings by checkout date to on-or-before dates (known deviation: docs say greater than or equal)", async () => {
        // KNOWN DEVIATION: the docs say checkout returns bookings with a checkout
        // date greater than or equal to the supplied date. The API uses a
        // less-than comparison and returns bookings checking out on or before it.
        const onA = await getFilteredIds({ checkout: "2031-03-15" });
        expect(onA).to.include(bookingIdA);
        expect(onA).to.not.include(bookingIdB);

        const beforeA = await getFilteredIds({ checkout: "2031-03-14" });
        expect(beforeA).to.not.include(bookingIdA);

        const onB = await getFilteredIds({ checkout: "2031-05-15" });
        expect(onB).to.include(bookingIdA);
        expect(onB).to.include(bookingIdB);
    });

    it("Combines name, checkin, and checkout filters", async () => {
        const matching = await getFilteredIds({
            firstname: bookingA.firstname,
            checkin: "2031-03-09",
            checkout: "2031-04-01"
        });
        expect(matching).to.deep.equal([bookingIdA]);

        const excluded = await getFilteredIds({
            firstname: bookingA.firstname,
            checkin: "2031-04-01",
            checkout: "2031-04-01"
        });
        expect(excluded).to.deep.equal([]);
    });
});

describe("Create Booking", () => {
    it("Creates a new booking", async() => {
        const newData = {
            firstname : "Jim",
            lastname : "Brown",
            totalprice : 135,
            depositpaid : true,
            bookingdates : {
                checkin : "2026-01-01",
                checkout : "2027-01-02"
            },
            additionalneeds : "Breakfast"
        };
        const response = await request(baseUrl).post("/booking")
        .set('Accept', 'application/json').send(newData);

        expect(response.status).to.equal(200);
        trackBooking(response.body.bookingid);

        const { error } = createBookingSchema.validate(response.body);
        expect(error).to.be.undefined;

        expect(response.body.booking).to.deep.equal(newData);
    });

    it("Rejects a booking when a required field is missing", async() => {
        const payload = buildBooking();
        delete payload.firstname;

        const response = await request(baseUrl).post("/booking")
        .set('Accept', 'application/json').send(payload);

        // KNOWN DEVIATION: a well-behaved API should reject this with 400.
        // Restful-Booker returns 500.
        expect(response.status).to.equal(500);
    });

    it("Coerces a numeric-string totalprice to a number", async() => {
        const payload = buildBooking({ totalprice: "100" });

        const response = await request(baseUrl).post("/booking")
        .set('Accept', 'application/json').send(payload);

        expect(response.status).to.equal(200);
        trackBooking(response.body.bookingid);
        expect(response.body.booking.totalprice).to.equal(100);

        const { error } = createBookingSchema.validate(response.body);
        expect(error).to.be.undefined;
    });

    it("Accepts an invalid checkin and stores garbage (known deviation, expected 400)", async() => {
        const payload = buildBooking();
        payload.bookingdates.checkin = "not-a-date";

        const response = await request(baseUrl).post("/booking")
            .set('Accept', 'application/json')
            .send(payload);

        // KNOWN DEVIATION: a well-behaved API should reject this with 400.
        // Restful-Booker returns 200 and stores checkin as "0NaN-aN-aN".
        expect(response.status).to.equal(200);
        trackBooking(response.body.bookingid);
        expect(response.body.booking.bookingdates.checkin).to.equal("0NaN-aN-aN");

        // Your contract schema should flag the corrupted date.
        const { error } = createBookingSchema.validate(response.body);
        expect(error).to.exist;
    });

    it("Returns 500 (known deviation, expected 400) when the request body is empty", async() => {
        const response = await request(baseUrl).post("/booking")
            .set('Accept', 'application/json')
            .send({});

        expect(response.status).to.equal(500);
    });

    it("Stores a non-numeric totalprice as null (known deviation, expected 400)", async() => {
        const response = await request(baseUrl).post("/booking")
            .set("Accept", "application/json")
            .send(buildBooking({ totalprice: "abc" }));

        expect(response.status).to.equal(200);
        trackBooking(response.body.bookingid);
        expect(response.body.booking.totalprice).to.equal(null);
    });
});

describe("Update Booking", () => {
    let token;

    before(async() => {
        const authResponse = await request(baseUrl).post("/auth")
            .set('Accept', 'application/json')
            .send({ username: admin.username, password: admin.password });
        token = authResponse.body.token;
        expect(token).to.be.a("string");
    });

    // Creates a fresh booking for one test and returns its id and payload.
    const createTestBooking = async () => {
        const payload = buildBooking();
        const response = await request(baseUrl).post("/booking")
            .set("Accept", "application/json")
            .send(payload);
        
        expect(response.status).to.equal(200);

        const bookingId = response.body.bookingid;
        trackBooking(bookingId);
        expect(bookingId).to.be.a("number");

        return { bookingId, payload };
    };

    it("Updates the whole booking", async() => {
        const { bookingId, payload } = await createTestBooking();
        const updated = { ...payload, firstname: "James", totalprice: 200 };

        const response = await request(baseUrl).put(`/booking/${bookingId}`)
            .set('Accept', 'application/json')
            .set('Cookie', `token=${token}`)
            .send(updated);

        expect(response.status).to.equal(200);

        const { error } = bookingSchema.validate(response.body);
        expect(error).to.be.undefined;
        
        expect(response.body).to.deep.equal(updated);
    });

    it("Partially updates the booking", async() => {
        const { bookingId, payload } = await createTestBooking();

        const response = await request(baseUrl).patch(`/booking/${bookingId}`)
            .set('Accept', 'application/json')
            .set('Cookie', `token=${token}`)
            .send({ firstname: "Jane" });

        expect(response.status).to.equal(200);

        const { error } = bookingSchema.validate(response.body);
        expect(error).to.be.undefined;

        expect(response.body).to.deep.equal({ ...payload, firstname: "Jane" });

    });

    it("Deletes the booking (known deviation: returns 201, expected 204)", async() => {
        const { bookingId } = await createTestBooking();
        
        const response = await request(baseUrl).delete(`/booking/${bookingId}`)
            .set('Cookie', `token=${token}`);

        // KNOWN DEVIATION: a successful delete should return 204 (or 200).
        // Restful-Booker returns 201 (Created).
        expect(response.status).to.equal(201);

        const getResponse = await request(baseUrl).get(`/booking/${bookingId}`)
            .set('Accept', 'application/json');

        expect(getResponse.status).to.equal(404);
    });
});

describe("Authorization", () => {
    let bookingId;

    const payload = buildBooking();

    before(async() => {
        const createResponse = await request(baseUrl).post("/booking")
            .set('Accept', 'application/json')
            .send(payload);
        expect(createResponse.status).to.equal(200);
        
        bookingId = createResponse.body.bookingid;
        expect(bookingId).to.be.a("number");
        trackBooking(bookingId);
    });

    it("Rejects an update when no token is sent", async() => {
        const response = await request(baseUrl).put(`/booking/${bookingId}`)
            .set('Accept', 'application/json')
            .send({ ...payload, firstname: "Hacker" });

        expect(response.status).to.equal(403);

        const getResponse = await request(baseUrl).get(`/booking/${bookingId}`)
            .set('Accept', 'application/json');

        expect(getResponse.body.firstname).to.equal(payload.firstname);
    });

    it("Rejects a delete when the token is invalid", async() => {
        const response = await request(baseUrl).delete(`/booking/${bookingId}`)
            .set('Cookie', 'token=invalid-token');

        expect(response.status).to.equal(403);

        const getResponse = await request(baseUrl).get(`/booking/${bookingId}`)
            .set('Accept', 'application/json');

        expect(getResponse.status).to.equal(200);
    });
});