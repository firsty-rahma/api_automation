const Joi = require("joi");

const bookingIdListSchema = Joi.array().items(
    Joi.object({
        bookingid: Joi.number().required()
    })
);

const bookingSchema = Joi.object({
    firstname: Joi.string().required(),
    lastname: Joi.string().required(),
    totalprice: Joi.number().strict().required(),
    depositpaid: Joi.boolean().strict().required(),
    bookingdates: Joi.object({
        checkin: Joi.date().iso().required(),
        checkout: Joi.date().iso().required()
    }).required(),
    additionalneeds: Joi.string()
});

const createBookingSchema = Joi.object({
    bookingid: Joi.number().required(),
    booking: bookingSchema.required()
});

module.exports = { bookingIdListSchema, bookingSchema , createBookingSchema };