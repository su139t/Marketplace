const request = require("supertest");
const mongoose = require("mongoose");
const { MongoClient } = require("mongodb");
const bcrypt = require("bcryptjs");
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

describe("POST /api/auth/login", () => {
  const loginCredentials = {
    email: "test@example.com",
    password: "test-password",
  };

  async function createUser(overrides = {}) {
    const password = overrides.password || loginCredentials.password;
    const passwordHash = await bcrypt.hash(password, 10);

    return User.create({
      username: overrides.username || "test-user",
      email: overrides.email || loginCredentials.email,
      fullName: {
        firstName: "Test",
        lastName: "User",
      },
      password: passwordHash,
    });
  }

  it("logs in a user and returns a token cookie", async () => {
    await createUser();

    const response = await request(app)
      .post("/api/auth/login")
      .send(loginCredentials)
      .expect(200);

    expect(response.body).toMatchObject({
      message: "User logged in successfully",
      user: {
        username: "test-user",
        email: loginCredentials.email,
        role: "user",
      },
    });
    expect(response.body.user.password).toBeUndefined();
    expect(response.headers["set-cookie"]).toEqual(
      expect.arrayContaining([expect.stringMatching(/^token=/)]),
    );
  });

  it("rejects an incorrect password", async () => {
    await createUser();

    const response = await request(app)
      .post("/api/auth/login")
      .send({ ...loginCredentials, password: "wrong-password" })
      .expect(401);

    expect(response.body.message).toBe("Invalid credentials");
  });

  it("rejects an email that is not registered", async () => {
    const response = await request(app)
      .post("/api/auth/login")
      .send({ email: "missing@example.com", password: "test-password" })
      .expect(401);

    expect(response.body.message).toBe("Invalid credentials");
  });

  it("rejects missing login fields", async () => {
    const response = await request(app)
      .post("/api/auth/login")
      .send({ email: loginCredentials.email })
      .expect(400);

    expect(response.body.error).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          msg: "password must be 6 digit long",
        }),
      ]),
    );
  });
});
