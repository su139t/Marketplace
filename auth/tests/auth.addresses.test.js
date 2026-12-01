const request = require("supertest");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const { MongoClient } = require("mongodb");
const { MongoMemoryServer } = require("mongodb-memory-server");

jest.mock("../src/db/redis", () => ({
  set: jest.fn().mockResolvedValue("OK"),
}));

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

describe("User addresses API", () => {
  const validAddress = {
    street: "123 Main Street",
    city: "Mumbai",
    state: "Maharashtra",
    country: "India",
    pincode: "400001",
    isDefault: true,
  };

  async function createAuthenticatedUser(addresses = []) {
    const user = await User.create({
      username: "test-user",
      email: "test@example.com",
      fullName: {
        firstName: "Test",
        lastName: "User",
      },
      password: "hashed-password",
      addresses,
    });
    const token = jwt.sign(
      { id: user._id, username: user.username, email: user.email, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: "1d" },
    );

    return { user, cookie: `token=${token}` };
  }

  describe("GET /api/auth/users/me/addresses", () => {
    it("lists the authenticated user's saved addresses, including the default address", async () => {
      const { cookie } = await createAuthenticatedUser([
        { ...validAddress, street: "Home", isDefault: true },
        { ...validAddress, street: "Work", isDefault: false },
      ]);

      const response = await request(app)
        .get("/api/auth/users/me/addresses")
        .set("Cookie", [cookie])
        .expect(200);

      expect(response.body.addresses).toHaveLength(2);
      expect(response.body.addresses).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ street: "Home", isDefault: true }),
          expect.objectContaining({ street: "Work", isDefault: false }),
        ]),
      );
    });

    it("rejects a request without authentication", async () => {
      const response = await request(app)
        .get("/api/auth/users/me/addresses")
        .expect(401);

      expect(response.body.message).toBe("Authentication required");
    });
  });

  describe("POST /api/auth/users/me/addresses", () => {
    it("adds a valid address and supports marking it as the default", async () => {
      const { user, cookie } = await createAuthenticatedUser();

      const response = await request(app)
        .post("/api/auth/users/me/addresses")
        .set("Cookie", [cookie])
        .send(validAddress)
        .expect(201);

      expect(response.body.address).toMatchObject(validAddress);

      const updatedUser = await User.findById(user._id);
      expect(updatedUser.addresses).toHaveLength(1);
      expect(updatedUser.addresses[0].toObject()).toMatchObject(validAddress);
    });

    it.each([
      ["pincode", { ...validAddress, pincode: "12" }],
    ])("rejects an invalid %s", async (_field, address) => {
      const { user, cookie } = await createAuthenticatedUser();

      await request(app)
        .post("/api/auth/users/me/addresses")
        .set("Cookie", [cookie])
        .send(address)
        .expect(400);

      const unchangedUser = await User.findById(user._id);
      expect(unchangedUser.addresses).toHaveLength(0);
    });

    it("rejects a request without authentication", async () => {
      await request(app)
        .post("/api/auth/users/me/addresses")
        .send(validAddress)
        .expect(401);
    });
  });

  describe("DELETE /api/auth/users/me/addresses/:addressId", () => {
    it("removes the selected saved address", async () => {
      const { user, cookie } = await createAuthenticatedUser([
        { ...validAddress, street: "Home" },
        { ...validAddress, street: "Work" },
      ]);
      const addressId = user.addresses[0]._id.toString();

      await request(app)
        .delete(`/api/auth/users/me/addresses/${addressId}`)
        .set("Cookie", [cookie])
        .expect(200);

      const updatedUser = await User.findById(user._id);
      expect(updatedUser.addresses).toHaveLength(1);
      expect(updatedUser.addresses[0].street).toBe("Work");
    });

    it("returns not found when the address does not belong to the user", async () => {
      const { cookie } = await createAuthenticatedUser();
      const addressId = new mongoose.Types.ObjectId().toString();

      await request(app)
        .delete(`/api/auth/users/me/addresses/${addressId}`)
        .set("Cookie", [cookie])
        .expect(404);
    });

    it("rejects a request without authentication", async () => {
      const addressId = new mongoose.Types.ObjectId().toString();

      await request(app)
        .delete(`/api/auth/users/me/addresses/${addressId}`)
        .expect(401);
    });
  });
});