import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import proxy from "./proxy";

describe("proxy", () => {
  it("passes the visitor address to the server with every api request", () => {
    const response = proxy(
      new NextRequest("http://localhost:3000/api/v1/assistant/questions", {
        headers: { "x-forwarded-for": "203.0.113.9" },
      }),
    );

    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("x-middleware-request-x-forwarded-for")).toBe("203.0.113.9");
  });

  it("sends a guest from the cabinet to the login page", () => {
    const response = proxy(new NextRequest("http://localhost:3000/ru/applicant"));

    expect(response.headers.get("location")).toBe(
      "http://localhost:3000/ru/login?next=%2Fapplicant",
    );
  });
});
