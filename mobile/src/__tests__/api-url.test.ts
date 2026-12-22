/* eslint-disable @typescript-eslint/no-require-imports -- require loads api.ts again after the env changes */
// Which API the app talks to: EXPO_PUBLIC_API_URL if set, otherwise the dev computer on port 3000
describe("API_URL", () => {
  const original = process.env.EXPO_PUBLIC_API_URL;
  afterEach(() => {
    if (original === undefined) delete process.env.EXPO_PUBLIC_API_URL;
    else process.env.EXPO_PUBLIC_API_URL = original;
    jest.resetModules();
  });

  it("uses EXPO_PUBLIC_API_URL when it is set", () => {
    process.env.EXPO_PUBLIC_API_URL = "https://65.109.229.17/api";
    const { API_URL } = require("@/lib/api");
    expect(API_URL).toBe("https://65.109.229.17/api");
  });

  it("falls back to port 3000 on the dev computer", () => {
    delete process.env.EXPO_PUBLIC_API_URL;
    const { API_URL } = require("@/lib/api");
    expect(API_URL).toMatch(/^http:\/\/.+:3000$/);
  });
});
