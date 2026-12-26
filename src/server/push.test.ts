import { expect, it, vi } from "vitest";
import { sendNotification, WebPushError } from "web-push";
import { welcomeMessage } from "../lib/alerts";
import { createSender } from "./push";
import { browser } from "./test-store";

vi.mock(import("web-push"), async (original) => ({ ...(await original()), sendNotification: vi.fn() }));

const keys = { publicKey: "public", privateKey: "private", subject: "https://example.com" };
const message = welcomeMessage({ dollar: "blue", direction: "down", price: 1650 });
const send = () => createSender(keys)(browser("ana"), message);

const answerWith = (status: number) =>
  vi.mocked(sendNotification).mockRejectedValueOnce(new WebPushError("No", status, {}, "", browser("ana").endpoint));

it("sends the message with the keys of the site", async () => {
  expect(await send()).toBe("sent");
  const [subscription, payload, options] = vi.mocked(sendNotification).mock.calls[0]!;
  expect(subscription).toEqual(browser("ana"));
  expect(JSON.parse(String(payload))).toEqual(message);
  expect(options).toMatchObject({ vapidDetails: keys, TTL: 86_400 });
});

it.each([404, 410])("knows that the browser is gone with a %d", async (status) => {
  answerWith(status);
  expect(await send()).toBe("gone");
});

it("says that it failed, without the address of the browser", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  answerWith(500);
  expect(await send()).toBe("failed");
  vi.mocked(sendNotification).mockRejectedValueOnce(new Error("socket hang up"));
  expect(await send()).toBe("failed");
  expect(JSON.stringify(log.mock.calls)).not.toContain("fcm.googleapis.com");
});
