const request = require("supertest");
const { baseUrl, admin } = require("../config/config");
const createdIds = [];

const trackBooking = (id) => {
    if (id) createdIds.push(id);
}

const deleteTrackedBookings = async () => {
    try {
        const auth = await request(baseUrl).post("/auth")
            .set('Accept', 'application/json')
            .send({ username: admin.username, password: admin.password });
        const token = auth.body.token;

        if (!token) throw new Error("Cleanup auth failed: no token");

        const results = await Promise.allSettled(
            createdIds.map((id) => 
                request(baseUrl).delete(`/booking/${id}`).set("Cookie", `token=${token}`))
        );

        results.forEach((result, i) => {
            const status = result.status === "fulfilled" ? result.value.status : "network error";
            // 404/405 mean the booking is already gone (e.g. deleted by the test itself).
            if (![201, 204, 404, 405].includes(status)) {
                console.warn(`Cleanup failed for booking ${createdIds[i]}: ${status}`);
            }
        });
        
    } catch (err) {
        console.warn("Cleanup failed:", err.message);
    } finally {
        createdIds.length = 0;
    }
};

module.exports = { trackBooking, deleteTrackedBookings};