const express = require("express");
const authController = require("../controllers/auth.controller");
const validator = require("../middleware/validator.middleware");
const authMiddleware = require("../middleware/auth.middleware");
const router = express.Router();

router.post("/register", validator.registerUserValidataion, authController.registerUser);
router.post("/login", validator.loginUserValidation, authController.loginUser);
router.get("/me", authMiddleware.authMiddleware, authController.getCurrentUser);
router.get("/logout", authController.logoutUser);
router.get("/users/me/addresses", authMiddleware.authMiddleware, authController.getUserAddress);
router.post("/users/me/addresses", validator.addUserAddressValidation, authMiddleware.authMiddleware, authController.addUserAddress);
router.delete("/users/me/addresses/:addressId", authMiddleware.authMiddleware, authController.deleteUserAddress);

module.exports = router;
