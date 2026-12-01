const { body, validationResult } = require("express-validator")

const respondWithValidationError = (req, res, next) => {
    const error = validationResult(req)
    if (!error.isEmpty()) {
        return res.status(400).json({
            error: error.array()
        })
    }
    next()
}

const registerUserValidataion = [
    body("username")
        .isString()
        .withMessage("username must be string")
        .isLength({ min: 3 })
        .withMessage("min. length of username is 3 "),
    body("email")
        .isEmail()
        .withMessage("enter valid email id"),
    body("password")
        .isLength({ min: 6 })
        .withMessage("password must be 6 digit long"),
    body("fullName.firstName")
        .isString()
        .withMessage("first name must be in string ")
        .notEmpty()
        .withMessage("first name is required"),
    body("fullName.lastName")
        .isString()
        .withMessage("last name must be in string ")
        .notEmpty()
        .withMessage("last name is required"),
    body("role")
        .optional()
        .isIn(['user', 'seller'])
        .withMessage("Roll must be either 'user' or 'seller'"),
    respondWithValidationError
]
const loginUserValidation = [
    body("email")
        .isEmail()
        .withMessage("Enter valid email id")
        .optional()
    ,
    body("username")
        .isString()
        .withMessage("username must be string")
        .optional()
    ,
    body("password")
        .isLength({ min: 6 })
        .withMessage("password must be 6 digit long")
    ,
    (req, res, next) => {
        if (!req.body.email && !req.body.username) {
            return res.status(400).json({ errors: [{ message: "Either email or username is required" }] })
        }
        respondWithValidationError(req, res, next)

    },

]

const addUserAddressValidation = [
    body("street")
        .isString()
        .withMessage("street must be a string")
        .notEmpty()
        .withMessage("street is reuired")
    ,
    body("state")
        .isString()
        .withMessage("state must be a string")
        .notEmpty()
        .withMessage("state is reuired"),
    body("city").
        isString()
        .withMessage("city must be a string")
        .notEmpty()
        .withMessage("city is reuired"),
    body("country")
        .isString()
        .withMessage("country must be a string")
        .notEmpty()
        .withMessage("country is reuired"),
    body("pincode")
        .isNumeric()
        .withMessage("pincode must be a number")
        .isLength({ min: 6 })
        .notEmpty()
        .withMessage("pincode is reuired"),
    body("isDefault")
        .optional()
        .isBoolean()
        .withMessage("isDefault must be a boolean"),
    respondWithValidationError
]
module.exports = {
    registerUserValidataion,
    loginUserValidation,
    addUserAddressValidation
}