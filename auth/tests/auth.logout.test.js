const request = require("supertest");
const jwt = require("jsonwebtoken");

jest.mock("../src/db/redis", () => ({
  set: jest.fn().mockResolvedValue("OK"),
}));

const app = require("../src/app");
const redis = require("../src/db/redis");
const User = require("../src/models/user.model");

describe("GET /api/auth/logout", () => {
  beforeAll(() => {
    process.env.JWT_SECRET = "test-jwt-secret";
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("logs out an authenticated user and clears the token cookie", async () => {
    const user = {
      _id: "507f1f77bcf86cd799439011",
      username: "test-user",
      email: "test@example.com",
      role: "user",
    };
    const token = jwt.sign(
      {
        id: user._id,
        username: user.username,
        email: user.email,
        role: user.role,
      },
      process.env.JWT_SECRET,
      { expiresIn: "1d" },
    );

    jest.spyOn(User, "findById").mockReturnValue({
      select: jest.fn().mockResolvedValue(user),
    });

    const response = await request(app)
      .get("/api/auth/logout")
      .set("Cookie", [`token=${token}`])
      .expect(200);

    expect(response.body.message).toBe("Logged out successfully");
    expect(response.headers["set-cookie"]).toEqual(
      expect.arrayContaining([expect.stringMatching(/^token=;/)]),
    );
  });

  it("rejects logout without an authentication token", async () => {
    const response = await request(app)
      .get("/api/auth/logout")
      .expect(401);

    expect(response.body.message).toBe("Authentication required");
  });

  it("rejects logout with an invalid authentication token", async () => {
    const response = await request(app)
      .get("/api/auth/logout")
      .set("Cookie", ["token=invalid-token"])
      .expect(401);

    expect(response.body.message).toBe("Invalid or expired token");
  });

  it("revokes the token when the Redis logout implementation is called", async () => {
    const user = {
      _id: "507f1f77bcf86cd799439011",
      username: "test-user",
      email: "test@example.com",
      role: "user",
    };
    const token = jwt.sign(
      { id: user._id, username: user.username, email: user.email, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: "1d" },
    );

    jest.spyOn(User, "findById").mockReturnValue({
      select: jest.fn().mockResolvedValue(user),
    });

    await request(app)
      .get("/api/auth/logout")
      .set("Cookie", [`token=${token}`])
      .expect(200);

    expect(redis.set).toHaveBeenCalled();
  });
});
