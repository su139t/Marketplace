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
  // Jest's VM drops the driver's Map-based metadata during BSON serialization.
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

describe("POST /auth/register", () => {
  const registration = {
    username: "test-user",
    email: "test@example.com",
    fullName: {
      firstName: "Test",
      lastName: "User",
    },
    password: "test-password",
  };

  it("creates a user with a hashed password", async () => {
    const response = await request(app)
      .post("/api/auth/register")
      .send(registration)
      .expect(201);

    expect(response.body).toMatchObject({
      message: "User registered successfully",
      user: {
        username: registration.username,
        email: registration.email,
        fullName: registration.fullName,
        role: "user",
      },
    });
    expect(response.body.user.password).toBeUndefined();
    expect(response.headers["set-cookie"][0]).toMatch(/^token=/);

    const user = await User.findOne({ email: registration.email }).select("+password");
    expect(user.password).not.toBe(registration.password);
    await expect(bcrypt.compare(registration.password, user.password)).resolves.toBe(
      true,
    );
  });

  it("rejects missing required registration fields", async () => {
    const response = await request(app)
      .post("/api/auth/register")
      .send({ username: registration.username })
      .expect(400);

    expect(response.body.error).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ msg: "enter valid email id" }),
        expect.objectContaining({ msg: "password must be 6 digit long" }),
        expect.objectContaining({ msg: "first name is required" }),
        expect.objectContaining({ msg: "last name is required" }),
      ]),
    );
  });

  it("rejects an email that is already registered", async () => {
    jest.spyOn(User, "findOne").mockResolvedValue({
      _id: new mongoose.Types.ObjectId(),
      username: registration.username,
      email: registration.email,
    });

    const response = await request(app)
      .post("/api/auth/register")
      .send({ ...registration, username: "another-user" })
      .expect(409);

    expect(response.body.message).toBe("username/email already exists");
  });

  it("rejects a username that is already registered", async () => {
    jest.spyOn(User, "findOne").mockResolvedValue({
      _id: new mongoose.Types.ObjectId(),
      username: registration.username,
      email: "another@example.com",
    });

    const response = await request(app)
      .post("/api/auth/register")
      .send({ ...registration, email: "another@example.com" })
      .expect(409);

    expect(response.body.message).toBe("username/email already exists");
  });
});
