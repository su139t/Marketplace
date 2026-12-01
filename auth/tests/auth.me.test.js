const request = require("supertest");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const { MongoClient } = require("mongodb");
const { MongoMemoryServer } = require("mongodb-memory-server");
const app = require("../src/app");
const User = require("../src/models/user.model");

let mongoServer;
let mongoClient;

beforeAll(async () => {
  process.env.JWT_SECRET = "test-jwt-secret";
  mongoServer = await MongoMemoryServer.create({
    binary: { version: "7.0.14" },
  });
  mongoClient = new MongoClient(mongoServer.getUri());
  mongoClient.options.metadata = Promise.resolve({
    driver: { name: "nodejs", version: "jest" },
    platform: `Node.js ${process.version}`,
    os: {
      name: process.platform,
      architecture: process.arch,
      version: "",
      type: process.platform,
    },
  });
  await mongoClient.connect();
  mongoose.connection.setClient(mongoClient);
}, 120000);

afterEach(async () => {
  jest.restoreAllMocks();
  if (mongoose.connection.readyState === 1) {
    await User.deleteMany({});
  }
});

afterAll(async () => {
  if (mongoClient) {
    await mongoose.disconnect();
  }
  if (mongoServer) {
    await mongoServer.stop();
  }
});

describe("GET /api/auth/me", () => {
  async function createUser() {
    return User.create({
      username: "test-user",
      email: "test@example.com",
      fullName: {
        firstName: "Test",
        lastName: "User",
      },
      password: "hashed-password",
    });
  }

  it("returns the authenticated user", async () => {
    const user = await createUser();
    const token = jwt.sign(
      {
        id: user._id,
        username: user.username,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
      },
      process.env.JWT_SECRET,
      { expiresIn: "1d" },
    );

    const response = await request(app)
      .get("/api/auth/me")
      .set("Cookie", [`token=${token}`])
      .expect(200);

    expect(response.body).toMatchObject({
      user: {
        id: user._id.toString(),
        username: "test-user",
        email: "test@example.com",
        fullName: {
          firstName: "Test",
          lastName: "User",
        },
        role: "user",
      },
    });
    expect(response.body.user.password).toBeUndefined();
  });

  it("rejects a request without an authentication token", async () => {
    const response = await request(app)
      .get("/api/auth/me")
      .expect(401);

    expect(response.body.message).toBe("Authentication required");
  });

  it("rejects an invalid authentication token", async () => {
    const response = await request(app)
      .get("/api/auth/me")
      .set("Cookie", ["token=invalid-token"])
      .expect(401);

    expect(response.body.message).toBe("Invalid or expired token");
  });

  it("rejects a valid token for a user that no longer exists", async () => {
    const token = jwt.sign(
      {
        id: new mongoose.Types.ObjectId(),
        username: "deleted-user",
        email: "deleted@example.com",
        role: "user",
      },
      process.env.JWT_SECRET,
      { expiresIn: "1d" },
    );

    const response = await request(app)
      .get("/api/auth/me")
      .set("Cookie", [`token=${token}`])
      .expect(404);

    expect(response.body.message).toBe("User not found");
  });
});
