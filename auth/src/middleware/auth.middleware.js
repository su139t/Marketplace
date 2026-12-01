const userModel = require("../models/user.model");
const jwt = require("jsonwebtoken");

async function authMiddleware(req, res, next) {
    const token = req.cookies?.token;

    if (!token) {
        return res.status(401).json({
            message: "Authentication required"
        });
    }

    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);

        // Fixed: Uses 'userModel' instead of 'User'
        const user = await userModel.findById(decoded.id).select("-password");

        if (!user) {
            res.clearCookie("token");
            // Matches your test's 404 and "User not found" expectation
            return res.status(404).json({
                message: "User not found"
            });
        }

        req.user = user;
        next();
    } catch (error) {
        res.clearCookie("token");
        return res.status(401).json({
            message: "Invalid or expired token"
        });
    }
}

module.exports = { authMiddleware };
