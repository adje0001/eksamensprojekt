// Runs before every integration test file (jest.config.js, setupFiles).
// CI sets JWT_SECRET itself. Locally the tests still run if .env has no JWT_SECRET yet.
// This value is for tests only and never used by the running API.
process.env.JWT_SECRET ??= 'integration-tests-only-secret';
// The tests log in and sign up many times from one address. rate-limit.integration.spec.ts
// sets its own low limit.
process.env.AUTH_RATE_LIMIT ??= '1000';
