// tests/booking.test.js
const request = require("supertest");
const { expect } = require("chai");
const { bookingIdListSchema, bookingSchema, createBookingSchema } = require("../schemas/booking.schema");
const { buildBooking } = require("../testData/booking.data");
const { trackBooking, deleteTrackedBookings } = require("../helpers/cleanup");

// Define target Base URL
const baseUrl = 'https://restful-booker.herokuapp.com';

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
            .send({ username: "admin", password: "password123" });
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