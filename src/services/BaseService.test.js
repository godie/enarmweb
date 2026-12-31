import { vi, describe, beforeEach, afterEach, it, expect } from "vitest";
import axios from "axios";
import BaseService from "./BaseService";
import Auth from "../modules/Auth";
import { MOCK_TOKEN } from "../test/testConstants";

vi.mock("axios", () => ({
  default: {
    defaults: {},
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));
vi.mock("../modules/Auth");

describe("BaseService", () => {
  const baseApiUrl = "http://api.example.com";
  const expectedHeaders = {
    headers: { Authorization: `bearer ${MOCK_TOKEN}` },
    params: {},
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(Auth.getToken).mockReturnValue(MOCK_TOKEN);
    vi.mocked(axios.get).mockResolvedValue({ data: {} });
    vi.mocked(axios.post).mockResolvedValue({ data: {} });
    vi.mocked(axios.put).mockResolvedValue({ data: {} });
    vi.mocked(axios.patch).mockResolvedValue({ data: {} });
    vi.mocked(axios.delete).mockResolvedValue({ data: {} });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("sets default axios timeout to 10000ms", () => {
    expect(axios.defaults.timeout).toBe(10000);
  });

  describe("getHeaders", () => {
    it("should return correct authorization headers", () => {
      const headers = BaseService.getHeaders();
      expect(Auth.getToken).toHaveBeenCalled();
      expect(headers).toEqual(expectedHeaders);
    });
  });

  describe("HTTP verb helpers", () => {
    beforeEach(() => {
      vi.spyOn(BaseService, "getURL").mockImplementation((path) => `${baseApiUrl}/${path}`);
    });

    it("sends authenticated GET requests by default", async () => {
      await BaseService.get("exams");
      expect(BaseService.getURL).toHaveBeenCalledWith("exams");
      expect(axios.get).toHaveBeenCalledWith(`${baseApiUrl}/exams`, expectedHeaders);
    });

    it("passes query params on GET requests", async () => {
      await BaseService.get("exams", { params: { page: 2, category_id: 5 } });
      expect(axios.get).toHaveBeenCalledWith(`${baseApiUrl}/exams`, {
        headers: { Authorization: `bearer ${MOCK_TOKEN}` },
        params: { page: 2, category_id: 5 },
      });
    });

    it("sends authenticated POST, PUT, PATCH, and DELETE requests", async () => {
      await BaseService.post("items", { name: "A" });
      expect(axios.post).toHaveBeenCalledWith(`${baseApiUrl}/items`, { name: "A" }, expectedHeaders);

      await BaseService.put("items/1", { name: "B" });
      expect(axios.put).toHaveBeenCalledWith(`${baseApiUrl}/items/1`, { name: "B" }, expectedHeaders);

      await BaseService.patch("items/1", { status: "active" });
      expect(axios.patch).toHaveBeenCalledWith(`${baseApiUrl}/items/1`, { status: "active" }, expectedHeaders);

      await BaseService.delete("items/1");
      expect(axios.delete).toHaveBeenCalledWith(`${baseApiUrl}/items/1`, expectedHeaders);
    });

    it("merges custom headers onto default authorization headers", async () => {
      const formData = { file: "mock" };
      await BaseService.post("ai/bulk_create_exam", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      expect(axios.post).toHaveBeenCalledWith(`${baseApiUrl}/ai/bulk_create_exam`, formData, {
        headers: {
          Authorization: `bearer ${MOCK_TOKEN}`,
          "Content-Type": "multipart/form-data",
        },
        params: {},
      });
    });

    it("supports request body data on DELETE while preserving auth headers and params", async () => {
      await BaseService.delete("categories/7", {
        data: { current_password: "secret" },
      });

      expect(axios.delete).toHaveBeenCalledWith(`${baseApiUrl}/categories/7`, {
        headers: { Authorization: `bearer ${MOCK_TOKEN}` },
        params: {},
        data: { current_password: "secret" },
      });
    });

    it("omits config and skips getHeaders when auth is false", async () => {
      const getHeadersSpy = vi.spyOn(BaseService, "getHeaders");
      await BaseService.post("users/login", { email: "a@b.com" }, { auth: false });

      expect(getHeadersSpy).not.toHaveBeenCalled();
      expect(axios.post).toHaveBeenCalledWith(`${baseApiUrl}/users/login`, { email: "a@b.com" });
      expect(axios.post.mock.calls[0]).toHaveLength(2);
    });

    it("supports custom headers when auth is false without calling getHeaders", async () => {
      const getHeadersSpy = vi.spyOn(BaseService, "getHeaders");
      await BaseService.post(
        "users",
        { user: { role: "admin" } },
        { auth: false, headers: { Authorization: "bearer custom-token" } }
      );

      expect(getHeadersSpy).not.toHaveBeenCalled();
      expect(axios.post).toHaveBeenCalledWith(
        `${baseApiUrl}/users`,
        { user: { role: "admin" } },
        { headers: { Authorization: "bearer custom-token" } }
      );
    });

    it("forwards AbortSignal to axios request config", async () => {
      const controller = new AbortController();
      await BaseService.post("v2/ai/generate-flashcards", { topic: "IAMCEST" }, { signal: controller.signal });

      expect(axios.post).toHaveBeenCalledWith(
        `${baseApiUrl}/v2/ai/generate-flashcards`,
        { topic: "IAMCEST" },
        {
          headers: { Authorization: `bearer ${MOCK_TOKEN}` },
          params: {},
          signal: controller.signal,
        }
      );

      await BaseService.get("v2/ai/jobs/12", { signal: controller.signal });
      expect(axios.get).toHaveBeenCalledWith(`${baseApiUrl}/v2/ai/jobs/12`, {
        headers: { Authorization: `bearer ${MOCK_TOKEN}` },
        params: {},
        signal: controller.signal,
      });
    });

    it("forwards AbortSignal on authenticated requests when provided", async () => {
      const controller = new AbortController();
      await BaseService.get("messages/10", {
        params: { page: 1, per_page: 50 },
        signal: controller.signal,
      });

      expect(axios.get).toHaveBeenCalledWith(`${baseApiUrl}/messages/10`, {
        headers: { Authorization: `bearer ${MOCK_TOKEN}` },
        params: { page: 1, per_page: 50 },
        signal: controller.signal,
      });
    });

    it("forwards AbortSignal when auth is false without calling getHeaders", async () => {
      const getHeadersSpy = vi.spyOn(BaseService, "getHeaders");
      const controller = new AbortController();
      await BaseService.get("health", { auth: false, signal: controller.signal });

      expect(getHeadersSpy).not.toHaveBeenCalled();
      expect(axios.get).toHaveBeenCalledWith(`${baseApiUrl}/health`, {
        signal: controller.signal,
      });
    });

    it("omits signal key when signal is undefined", async () => {
      await BaseService.get("exams", { signal: undefined });
      const config = axios.get.mock.calls[0][1];
      expect(config).toEqual(expectedHeaders);
      expect(Object.prototype.hasOwnProperty.call(config, "signal")).toBe(false);
    });
  });

  describe("upsert", () => {
    beforeEach(() => {
      vi.spyOn(BaseService, "getURL").mockImplementation((path) => `${baseApiUrl}/${path}`);
    });

    it("uses PUT to path/id when id > 0", async () => {
      await BaseService.upsert(
        "clinical_cases",
        42,
        { clinical_case: { title: "Updated" } },
        { headers: { "Content-Type": "application/json" } }
      );

      expect(axios.put).toHaveBeenCalledWith(
        `${baseApiUrl}/clinical_cases/42`,
        { clinical_case: { title: "Updated" } },
        {
          headers: {
            Authorization: `bearer ${MOCK_TOKEN}`,
            "Content-Type": "application/json",
          },
          params: {},
        }
      );
      expect(axios.post).not.toHaveBeenCalled();
    });

    it("uses POST to path when id is missing or <= 0", async () => {
      await BaseService.upsert("exams", undefined, { exam: { name: "New" } });
      expect(axios.post).toHaveBeenCalledWith(
        `${baseApiUrl}/exams`,
        { exam: { name: "New" } },
        expectedHeaders
      );

      vi.clearAllMocks();
      await BaseService.upsert("exams", 0, { exam: { name: "Zero" } });
      expect(axios.post).toHaveBeenCalledWith(
        `${baseApiUrl}/exams`,
        { exam: { name: "Zero" } },
        expectedHeaders
      );
      expect(axios.put).not.toHaveBeenCalled();
    });
  });
});
