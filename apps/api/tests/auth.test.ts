import jwt from "jsonwebtoken";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { config } from "../src/config";
import { User } from "../src/models/User";
import { bearer, registerUser } from "./helpers/app";
import { clearCollections, connectTestDb, disconnectTestDb } from "./helpers/db";

const app = createApp();

beforeAll(connectTestDb);
afterAll(disconnectTestDb);
beforeEach(clearCollections);

describe("registration", () => {
  it("creates a user, returns a token and never exposes the password hash", async () => {
    const res = await request(app).post("/api/auth/register").send({ email: "Alice@Example.com", password: "supersecret1" });
    expect(res.status).toBe(201);
    expect(res.body.token).toEqual(expect.any(String));
    expect(res.body.user.email).toBe("alice@example.com");
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|supersecret1/);
  });

  it("stores a bcrypt hash, not the plaintext password", async () => {
    await request(app).post("/api/auth/register").send({ email: "bob@example.com", password: "supersecret1" });
    const user = await User.findOne({ email: "bob@example.com" }).select("+passwordHash");
    expect(user?.passwordHash).toMatch(/^\$2[aby]\$/);
    expect(user?.passwordHash).not.toContain("supersecret1");
  });

  it("rejects duplicate emails (case-insensitive)", async () => {
    await registerUser(app, "dup@example.com");
    const res = await request(app).post("/api/auth/register").send({ email: "DUP@example.com", password: "supersecret1" });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("EMAIL_TAKEN");
  });

  it("validates input", async () => {
    expect((await request(app).post("/api/auth/register").send({ email: "nope", password: "supersecret1" })).status).toBe(400);
    expect((await request(app).post("/api/auth/register").send({ email: "a@b.co", password: "short" })).status).toBe(400);
    expect((await request(app).post("/api/auth/register").send({})).status).toBe(400);
  });
});

describe("login", () => {
  it("logs in with valid credentials", async () => {
    const { email, password } = await registerUser(app);
    const res = await request(app).post("/api/auth/login").send({ email, password });
    expect(res.status).toBe(200);
    expect(res.body.token).toEqual(expect.any(String));
    expect(res.body.user.email).toBe(email);
  });

  it("rejects a wrong password and an unknown email with the same response", async () => {
    const { email } = await registerUser(app);
    const wrong = await request(app).post("/api/auth/login").send({ email, password: "totally-wrong-pw" });
    const unknown = await request(app).post("/api/auth/login").send({ email: "ghost@example.com", password: "totally-wrong-pw" });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body).toEqual(unknown.body);
  });
});

describe("protected routes", () => {
  it("requires a token", async () => {
    for (const path of ["/api/auth/me", "/api/resources", "/api/tags", "/api/search?q=x"]) {
      const res = await request(app).get(path);
      expect(res.status, path).toBe(401);
    }
  });

  it("accepts a valid token", async () => {
    const { token, email } = await registerUser(app);
    const res = await request(app).get("/api/auth/me").set(bearer(token));
    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe(email);
  });

  it("rejects garbage, expired, wrongly signed and alg=none tokens", async () => {
    const { user } = await registerUser(app);
    const expired = jwt.sign({}, config.jwtSecret, { subject: user.id, expiresIn: -10 });
    const wrongSecret = jwt.sign({}, "another-secret-another-secret-another", { subject: user.id });
    const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
    const none = `${b64({ alg: "none", typ: "JWT" })}.${b64({ sub: user.id })}.`;
    for (const token of ["garbage", expired, wrongSecret, none]) {
      const res = await request(app).get("/api/auth/me").set(bearer(token));
      expect(res.status).toBe(401);
    }
  });

  it("rejects tokens of deleted users", async () => {
    const { token, user } = await registerUser(app);
    await User.deleteOne({ _id: user.id });
    const res = await request(app).get("/api/auth/me").set(bearer(token));
    expect(res.status).toBe(401);
  });

  it("logout is acknowledged", async () => {
    const { token } = await registerUser(app);
    expect((await request(app).post("/api/auth/logout").set(bearer(token))).status).toBe(204);
  });
});

describe("rate limiting", () => {
  it("limits repeated authentication attempts", async () => {
    const limited = createApp({ rateLimitEnabled: true, authLimit: 3 });
    const statuses: number[] = [];
    for (let i = 0; i < 5; i++) {
      const res = await request(limited).post("/api/auth/login").send({ email: "x@example.com", password: "wrong-password" });
      statuses.push(res.status);
    }
    expect(statuses.slice(0, 3)).toEqual([401, 401, 401]);
    expect(statuses.slice(3)).toEqual([429, 429]);
  });
});

describe("misc", () => {
  it("health check and JSON 404", async () => {
    expect((await request(app).get("/api/health")).body).toEqual({ status: "ok" });
    const res = await request(app).get("/api/nope");
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("NOT_FOUND");
  });

  it("rejects malformed JSON and oversized bodies", async () => {
    const bad = await request(app).post("/api/auth/login").set("Content-Type", "application/json").send("{not json");
    expect(bad.status).toBe(400);
    const huge = await request(app).post("/api/auth/login").send({ email: "a@b.co", password: "x".repeat(300_000) });
    expect(huge.status).toBe(413);
  });
});
