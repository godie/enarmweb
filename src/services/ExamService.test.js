import { vi, describe, beforeEach, afterEach, it, expect } from "vitest";
import axios from "axios";
import ExamService, { CATEGORIES_CACHE_TTL_MS, clearCategoriesCache } from "./ExamService";
import CategoryAdminService from "./CategoryAdminService";
import BaseService from "./BaseService";
import Auth from "../modules/Auth";
import { MOCK_TOKEN } from "../test/testConstants";

// Mock dependencies
vi.mock("../modules/Auth");
vi.mock("axios");

const baseApiUrl = "http://api.example.com";

describe("ExamService", () => {
  const simpleHeaders = {
    headers: { Authorization: `bearer ${MOCK_TOKEN}` },
  };
  const expectedHeaders = {
    headers: { Authorization: `bearer ${MOCK_TOKEN}`, "Content-Type": "application/json", accept: "application/json" },
  };

  beforeEach(() => {
    clearCategoriesCache();
    // Setup mocks before each test
    vi.mocked(Auth.getToken).mockReturnValue(MOCK_TOKEN);
    vi.spyOn(BaseService, "getURL").mockImplementation(path => `${baseApiUrl}/${path}`);
    vi.spyOn(BaseService, "getHeaders").mockImplementation(() => ({
      headers: { Authorization: `bearer ${Auth.getToken()}` },
    }));
    vi.mocked(axios.get).mockResolvedValue({ data: {} });
    vi.mocked(axios.post).mockResolvedValue({ data: {} });
    vi.mocked(axios.put).mockResolvedValue({ data: {} });
    vi.mocked(axios.delete).mockResolvedValue({ data: {} });
  });

  afterEach(() => {
    vi.useRealTimers();
    clearCategoriesCache();
    // Clear and restore all mocks after each test
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });


  describe("getExams", () => {
    it("should call axios.get with correct URL, headers, and params", async () => {
      const page = 1;
      const expectedUrl = `${baseApiUrl}/exams`;
      await ExamService.getExams(page);
      expect(BaseService.getURL).toHaveBeenCalledWith("exams");
      expect(BaseService.getHeaders).toHaveBeenCalled();
      expect(axios.get).toHaveBeenCalledWith(expectedUrl, {
        ...simpleHeaders,
        params: { page: page },
      });
    });

    it("passes category_id when filtering exams", async () => {
      const expectedUrl = `${baseApiUrl}/exams`;
      await ExamService.getExams(1, 3);
      expect(axios.get).toHaveBeenCalledWith(expectedUrl, {
        ...simpleHeaders,
        params: { page: 1, category_id: 3 },
      });
    });

    it("passes per_page when provided", async () => {
      const expectedUrl = `${baseApiUrl}/exams`;
      await ExamService.getExams(1, undefined, 10);
      expect(axios.get).toHaveBeenCalledWith(expectedUrl, {
        ...simpleHeaders,
        params: { page: 1, per_page: 10 },
      });
    });

    it("omits page when undefined for unpaginated local search", async () => {
      const expectedUrl = `${baseApiUrl}/exams`;
      await ExamService.getExams(undefined, 3);
      expect(axios.get).toHaveBeenCalledWith(expectedUrl, {
        ...simpleHeaders,
        params: { category_id: 3 },
      });
    });
  });

  describe("getClinicalCases", () => {
    it("sends page and extra params like q without nesting object into page", async () => {
      const expectedUrl = `${baseApiUrl}/clinical_cases`;
      await ExamService.getClinicalCases(1, { q: "trauma" });
      expect(BaseService.getURL).toHaveBeenCalledWith("clinical_cases");
      expect(axios.get).toHaveBeenCalledWith(expectedUrl, {
        ...simpleHeaders,
        params: { page: 1, q: "trauma" },
      });
    });

    it("sends just page when no extra params", async () => {
      const expectedUrl = `${baseApiUrl}/clinical_cases`;
      await ExamService.getClinicalCases(2);
      expect(axios.get).toHaveBeenCalledWith(expectedUrl, {
        ...simpleHeaders,
        params: { page: 2 },
      });
    });
  });

  describe("loadRandomCaso", () => {
    it("reads clinical_cases from the response and fetches that case", async () => {
      vi.mocked(axios.get).mockResolvedValueOnce({ data: { clinical_cases: [{ id: 9 }] } });
      await ExamService.loadRandomCaso();
      expect(axios.get).toHaveBeenLastCalledWith(`${baseApiUrl}/clinical_cases/9`, expect.anything());
    });

    it("sends category_id when filtering a random case", async () => {
      vi.mocked(axios.get).mockResolvedValueOnce({ data: { clinical_cases: [{ id: 12 }] } });
      await ExamService.loadRandomCaso(3);
      expect(axios.get).toHaveBeenNthCalledWith(1, `${baseApiUrl}/clinical_cases`, {
        ...simpleHeaders,
        params: { page: 1, category_id: 3 },
      });
    });
  });

  describe("getCaso", () => {
    it("should call axios.get with correct URL and headers", async () => {
      const clinicCaseId = "case456";
      const expectedUrl = `${baseApiUrl}/clinical_cases/${clinicCaseId}`;
      const getHeadersSpy = vi.spyOn(ExamService, 'getHeaders').mockReturnValue(expectedHeaders);

      await ExamService.getCaso(clinicCaseId);

      expect(BaseService.getURL).toHaveBeenCalledWith(`clinical_cases/${clinicCaseId}`);
      expect(getHeadersSpy).toHaveBeenCalled();
      expect(axios.get).toHaveBeenCalledWith(expectedUrl, expectedHeaders);
      getHeadersSpy.mockRestore();
    });
  });

  describe("loadCategories", () => {
    it("should call axios.get with correct URL and headers", async () => {
      const expectedUrl = `${baseApiUrl}/categories`;
      const getHeadersSpy = vi.spyOn(ExamService, 'getHeaders').mockReturnValue(expectedHeaders);
      await ExamService.loadCategories();
      expect(BaseService.getURL).toHaveBeenCalledWith("categories");
      expect(getHeadersSpy).toHaveBeenCalled();
      expect(axios.get).toHaveBeenCalledWith(expectedUrl, expectedHeaders);
      getHeadersSpy.mockRestore();
    });

    it("deduplicates concurrent in-flight calls to one GET /categories request", async () => {
      let resolveRequest;
      vi.mocked(axios.get).mockReturnValueOnce(new Promise((resolve) => {
        resolveRequest = resolve;
      }));

      const first = ExamService.loadCategories();
      const second = ExamService.loadCategories();

      expect(axios.get).toHaveBeenCalledTimes(1);
      expect(first).toBe(second);

      const response = { data: [{ id: 1, name: "Cardiología" }] };
      resolveRequest(response);

      await expect(first).resolves.toEqual(response);
      await expect(second).resolves.toEqual(response);
    });

    it("caches categories within TTL and refetches on forceRefresh or after TTL expires", async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));

      const initial = { data: [{ id: 1, name: "Urgencias" }] };
      const refreshed = { data: [{ id: 2, name: "Pediatría" }] };
      vi.mocked(axios.get)
        .mockResolvedValueOnce(initial)
        .mockResolvedValueOnce(refreshed)
        .mockResolvedValueOnce(initial);

      await expect(ExamService.loadCategories()).resolves.toEqual(initial);
      await expect(ExamService.loadCategories()).resolves.toEqual(initial);
      expect(axios.get).toHaveBeenCalledTimes(1);

      await expect(ExamService.loadCategories({ forceRefresh: true })).resolves.toEqual(refreshed);
      expect(axios.get).toHaveBeenCalledTimes(2);

      vi.advanceTimersByTime(CATEGORIES_CACHE_TTL_MS + 1);
      await expect(ExamService.loadCategories()).resolves.toEqual(initial);
      expect(axios.get).toHaveBeenCalledTimes(3);
    });

    it("does not cache failed requests so retry can recover", async () => {
      vi.mocked(axios.get)
        .mockRejectedValueOnce(new Error("timeout"))
        .mockResolvedValueOnce({ data: [{ id: 1, name: "Urgencias" }] });

      await expect(ExamService.loadCategories()).rejects.toThrow("timeout");
      await expect(ExamService.loadCategories()).resolves.toEqual({ data: [{ id: 1, name: "Urgencias" }] });
      expect(axios.get).toHaveBeenCalledTimes(2);
    });

    it("invalidates cache after saveCategory and CategoryAdminService mutations", async () => {
      const first = { data: [{ id: 1, name: "Cardiología" }] };
      const second = { data: [{ id: 1, name: "Cardiología" }, { id: 2, name: "Neurología" }] };
      vi.mocked(axios.get)
        .mockResolvedValueOnce(first)
        .mockResolvedValueOnce(second)
        .mockResolvedValueOnce(first)
        .mockResolvedValueOnce(second)
        .mockResolvedValueOnce(first);

      await ExamService.loadCategories();
      expect(axios.get).toHaveBeenCalledTimes(1);

      await ExamService.saveCategory({ name: "Neurología" });
      await expect(ExamService.loadCategories()).resolves.toEqual(second);
      expect(axios.get).toHaveBeenCalledTimes(2);

      await CategoryAdminService.createCategory({ name: "Pediatría" }, "pass");
      await expect(ExamService.loadCategories()).resolves.toEqual(first);
      expect(axios.get).toHaveBeenCalledTimes(3);

      await CategoryAdminService.updateCategory(1, { name: "Cardio" }, "pass");
      await expect(ExamService.loadCategories()).resolves.toEqual(second);
      expect(axios.get).toHaveBeenCalledTimes(4);

      await CategoryAdminService.deleteCategory(1, "pass");
      await expect(ExamService.loadCategories()).resolves.toEqual(first);
      expect(axios.get).toHaveBeenCalledTimes(5);
    });
  });

  describe("saveCaso", () => {
    const casoNew = { description: "New Case" }; // No ID
    const casoExisting = { id: 1, description: "Existing Case" };

    it("should call axios.post for a new caso", async () => {
      const expectedUrl = `${baseApiUrl}/clinical_cases`;
      await ExamService.saveCaso(casoNew);
      expect(BaseService.getURL).toHaveBeenCalledWith("clinical_cases");
      expect(Auth.getToken).toHaveBeenCalled();
      expect(axios.post).toHaveBeenCalledWith(expectedUrl, { clinical_case: casoNew }, expectedHeaders);
      expect(axios.put).not.toHaveBeenCalled();
    });

    it("should call axios.put for an existing caso", async () => {
      const { id } = casoExisting
      const expectedUrl = `${baseApiUrl}/clinical_cases/${id}`;
      await ExamService.saveCaso(casoExisting);
      expect(BaseService.getURL).toHaveBeenCalledWith(`clinical_cases/${id}`);
      expect(Auth.getToken).toHaveBeenCalled();
      expect(axios.put).toHaveBeenCalledWith(expectedUrl, { clinical_case: casoExisting }, expectedHeaders);
      expect(axios.post).not.toHaveBeenCalled();
    });
  });

  describe("sendAnswers", () => {
    const answersNew = { questionId: 1, answer: "A" }; // No ID
    const answersExisting = { id: 1, questionId: 1, answer: "B" };

    const simpleHeaders = {
      headers: { Authorization: `bearer ${MOCK_TOKEN}` }
    }

    it("should call axios.post for new answers", async () => {
      const expectedUrl = `${baseApiUrl}/user_answers`;
      await ExamService.sendAnswers(answersNew);
      expect(BaseService.getURL).toHaveBeenCalledWith("user_answers");
      expect(Auth.getToken).toHaveBeenCalled();
      expect(axios.post).toHaveBeenCalledWith(expectedUrl, answersNew, simpleHeaders);
      expect(axios.put).not.toHaveBeenCalled();
    });

    it("should call axios.put for existing answers", async () => {
      const expectedUrl = `${baseApiUrl}/user_answers/${answersExisting.id}`;
      await ExamService.sendAnswers(answersExisting);
      expect(BaseService.getURL).toHaveBeenCalledWith(`user_answers/${answersExisting.id}`);
      expect(Auth.getToken).toHaveBeenCalled();
      expect(axios.put).toHaveBeenCalledWith(expectedUrl, answersExisting, simpleHeaders);
      expect(axios.post).not.toHaveBeenCalled();
    });
  });

  describe("saveCategory", () => {
    const categoryNew = { name: "Cardiology" }; // No ID
    const categoryExisting = { id: 1, name: "Neurology" };
    let getHeadersSpy;

    beforeEach(() => {
      getHeadersSpy = vi.spyOn(ExamService, 'getHeaders').mockReturnValue(expectedHeaders);
    });

    afterEach(() => {
      getHeadersSpy.mockRestore();
    });

    it("should call axios.post for a new category", async () => {
      const expectedUrl = `${baseApiUrl}/categories`;
      await ExamService.saveCategory(categoryNew);
      expect(BaseService.getURL).toHaveBeenCalledWith("categories");
      expect(getHeadersSpy).toHaveBeenCalled();
      expect(axios.post).toHaveBeenCalledWith(expectedUrl, { category: categoryNew }, expectedHeaders);
      expect(axios.put).not.toHaveBeenCalled();
    });

    it("should call axios.put for an existing category", async () => {
      const expectedUrl = `${baseApiUrl}/categories/${categoryExisting.id}`;
      await ExamService.saveCategory(categoryExisting);
      expect(BaseService.getURL).toHaveBeenCalledWith(`categories/${categoryExisting.id}`);
      expect(getHeadersSpy).toHaveBeenCalled();
      expect(axios.put).toHaveBeenCalledWith(expectedUrl, { category: categoryExisting }, expectedHeaders);
      expect(axios.post).not.toHaveBeenCalled();
    });
  });

  describe("getCategory", () => {
    it("should call axios.get with correct URL and headers for a specific category", async () => {
      const categoryId = 123;
      const expectedUrl = `${baseApiUrl}/categories/${categoryId}`;
      const getHeadersSpy = vi.spyOn(ExamService, 'getHeaders').mockReturnValue(expectedHeaders);

      await ExamService.getCategory(categoryId);

      expect(BaseService.getURL).toHaveBeenCalledWith(`categories/${categoryId}`);
      expect(getHeadersSpy).toHaveBeenCalled();
      expect(axios.get).toHaveBeenCalledWith(expectedUrl, expectedHeaders);
      getHeadersSpy.mockRestore();
    });
  });

  describe("getErrorSummary", () => {
    it("calls GET v2/errors/summary with auth headers", async () => {
      const expectedUrl = `${baseApiUrl}/v2/errors/summary`;
      const getHeadersSpy = vi.spyOn(ExamService, 'getHeaders').mockReturnValue(expectedHeaders);

      await ExamService.getErrorSummary();

      expect(BaseService.getURL).toHaveBeenCalledWith("v2/errors/summary");
      expect(getHeadersSpy).toHaveBeenCalled();
      expect(axios.get).toHaveBeenCalledWith(expectedUrl, expectedHeaders);
      getHeadersSpy.mockRestore();
    });

    it("forwards optional offset and limit pagination params to GET v2/errors/summary", async () => {
      const expectedUrl = `${baseApiUrl}/v2/errors/summary`;
      const getHeadersSpy = vi.spyOn(ExamService, 'getHeaders').mockReturnValue(expectedHeaders);

      await ExamService.getErrorSummary({ offset: 10, limit: 20 });

      expect(BaseService.getURL).toHaveBeenCalledWith("v2/errors/summary");
      expect(getHeadersSpy).toHaveBeenCalled();
      expect(axios.get).toHaveBeenCalledWith(expectedUrl, {
        ...expectedHeaders,
        params: { offset: 10, limit: 20 },
      });
      getHeadersSpy.mockRestore();
    });
  });
});
