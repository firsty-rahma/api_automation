const buildBooking = (overrides = {}) => ({
    firstname: "Jim",
    lastname: "Brown",
    totalprice: 135,
    depositpaid: true,
    bookingdates: {
        checkin: "2026-01-01",
        checkout: "2027-01-01"
    },
    additionalneeds: "Breakfast",
    ...overrides
});

module.exports = { buildBooking };