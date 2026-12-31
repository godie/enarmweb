import { afterEach, describe, expect, it, vi } from "vitest";
import axios from "axios";
import BaseService from "./BaseService";
import FlashcardService from "./FlashcardService";

vi.mock("axios");

describe("FlashcardService", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  it("requests due summary with auth headers", async () => {
    const headers = { headers: { Authorization: "bearer token" }, params: {} };
    vi.spyOn(BaseService, "getURL").mockReturnValue("http://api.example.com/flashcards/due_summary");
    vi.spyOn(BaseService, "getHeaders").mockReturnValue(headers);
    vi.mocked(axios.get).mockResolvedValue({ data: { total_due: 3, by_category: { "1": 2 } } });

    await FlashcardService.getDueSummary();

    expect(BaseService.getURL).toHaveBeenCalledWith("flashcards/due_summary");
    expect(axios.get).toHaveBeenCalledWith("http://api.example.com/flashcards/due_summary", headers);
  });

  it("requests flashcards with legacy categoryId and with structured query options", async () => {
    const headers = { headers: { Authorization: "bearer token" }, params: {} };
    vi.spyOn(BaseService, "getURL").mockReturnValue("http://api.example.com/flashcards");
    vi.spyOn(BaseService, "getHeaders").mockReturnValue(headers);
    vi.mocked(axios.get).mockResolvedValue({ data: [] });

    await FlashcardService.getFlashcards();
    expect(axios.get).toHaveBeenCalledWith("http://api.example.com/flashcards", headers);

    await FlashcardService.getFlashcards("12");
    expect(axios.get).toHaveBeenCalledWith("http://api.example.com/flashcards", {
      headers: { Authorization: "bearer token" },
      params: { category_id: "12" },
    });

    await FlashcardService.getFlashcards({
      page: 2,
      per_page: 24,
      category_ids: ["1", "2"],
      include_uncategorized: true,
      status: "published",
      q: "framingham",
      category_id: "",
      uncategorized_only: undefined,
    });
    expect(axios.get).toHaveBeenLastCalledWith("http://api.example.com/flashcards", {
      headers: { Authorization: "bearer token" },
      params: {
        page: 2,
        per_page: 24,
        category_ids: ["1", "2"],
        include_uncategorized: true,
        status: "published",
        q: "framingham",
      },
    });
  });

  it("requests due flashcards with auth headers", async () => {
    const headers = { headers: { Authorization: "bearer token" }, params: {} };
    vi.spyOn(BaseService, "getURL").mockReturnValue("http://api.example.com/flashcards/due");
    vi.spyOn(BaseService, "getHeaders").mockReturnValue(headers);
    vi.mocked(axios.get).mockResolvedValue({ data: [] });

    await FlashcardService.getDueFlashcards();

    expect(BaseService.getURL).toHaveBeenCalledWith("flashcards/due");
    expect(axios.get).toHaveBeenCalledWith("http://api.example.com/flashcards/due", headers);
  });

  it("requests due flashcards scoped by category_id when provided", async () => {
    const headers = { headers: { Authorization: "bearer token" }, params: {} };
    vi.spyOn(BaseService, "getURL").mockReturnValue("http://api.example.com/flashcards/due");
    vi.spyOn(BaseService, "getHeaders").mockReturnValue(headers);
    vi.mocked(axios.get).mockResolvedValue({ data: [] });

    await FlashcardService.getDueFlashcards(12);

    expect(BaseService.getURL).toHaveBeenCalledWith("flashcards/due");
    expect(axios.get).toHaveBeenCalledWith("http://api.example.com/flashcards/due", {
      headers: { Authorization: "bearer token" },
      params: { category_id: 12 },
    });
  });

  it("updates flashcard via admin endpoint with flashcard body", async () => {
    const headers = { headers: { Authorization: "bearer token" }, params: {} };
    vi.spyOn(BaseService, "getURL").mockReturnValue("http://api.example.com/v2/admin/flashcards/7");
    vi.spyOn(BaseService, "getHeaders").mockReturnValue(headers);
    vi.mocked(axios.patch).mockResolvedValue({ data: { id: 7 } });
    const flashcard = { front: "F", back: "B", category_id: 1, status: "published", tags: null };

    await FlashcardService.updateFlashcard(7, flashcard);

    expect(BaseService.getURL).toHaveBeenCalledWith("v2/admin/flashcards/7");
    expect(axios.patch).toHaveBeenCalledWith("http://api.example.com/v2/admin/flashcards/7", { flashcard }, headers);
  });

  it("deletes flashcard via admin endpoint", async () => {
    const headers = { headers: { Authorization: "bearer token" }, params: {} };
    vi.spyOn(BaseService, "getURL").mockReturnValue("http://api.example.com/v2/admin/flashcards/7");
    vi.spyOn(BaseService, "getHeaders").mockReturnValue(headers);
    vi.mocked(axios.delete).mockResolvedValue({ status: 204 });

    await FlashcardService.deleteFlashcard(7);

    expect(BaseService.getURL).toHaveBeenCalledWith("v2/admin/flashcards/7");
    expect(axios.delete).toHaveBeenCalledWith("http://api.example.com/v2/admin/flashcards/7", headers);
  });

  it("sends review quality to review endpoint", async () => {
    const headers = { headers: { Authorization: "bearer token" }, params: {} };
    vi.spyOn(BaseService, "getURL").mockReturnValue("http://api.example.com/flashcards/3/review");
    vi.spyOn(BaseService, "getHeaders").mockReturnValue(headers);
    vi.mocked(axios.post).mockResolvedValue({ data: { id: 9 } });

    await FlashcardService.reviewFlashcard(3, 5);

    expect(BaseService.getURL).toHaveBeenCalledWith("flashcards/3/review");
    expect(axios.post).toHaveBeenCalledWith("http://api.example.com/flashcards/3/review", { quality: 5 }, headers);
  });

  it("sends trimmed rejection_reason when rejecting a flashcard", async () => {
    const headers = { headers: { Authorization: "bearer token" }, params: {} };
    vi.spyOn(BaseService, "getURL").mockReturnValue("http://api.example.com/v2/admin/flashcards/14/reject");
    vi.spyOn(BaseService, "getHeaders").mockReturnValue(headers);
    vi.mocked(axios.post).mockResolvedValue({ data: { id: 14, status: "not_approved" } });

    await FlashcardService.rejectFlashcard(14, "  Información desactualizada  ");

    expect(BaseService.getURL).toHaveBeenCalledWith("v2/admin/flashcards/14/reject");
    expect(axios.post).toHaveBeenCalledWith(
      "http://api.example.com/v2/admin/flashcards/14/reject",
      { rejection_reason: "Información desactualizada" },
      headers
    );
  });

  it("enrolls a single flashcard via enroll endpoint", async () => {
    const headers = { headers: { Authorization: "bearer token" }, params: {} };
    vi.spyOn(BaseService, "getURL").mockReturnValue("http://api.example.com/flashcards/12/enroll");
    vi.spyOn(BaseService, "getHeaders").mockReturnValue(headers);
    vi.mocked(axios.post).mockResolvedValue({ data: { enrolled: true } });

    await FlashcardService.enrollFlashcard(12);

    expect(BaseService.getURL).toHaveBeenCalledWith("flashcards/12/enroll");
    expect(axios.post).toHaveBeenCalledWith("http://api.example.com/flashcards/12/enroll", {}, headers);
  });

  it("enrolls a specialty deck via enroll_deck endpoint", async () => {
    const headers = { headers: { Authorization: "bearer token" }, params: {} };
    vi.spyOn(BaseService, "getURL").mockReturnValue("http://api.example.com/flashcards/enroll_deck");
    vi.spyOn(BaseService, "getHeaders").mockReturnValue(headers);
    vi.mocked(axios.post).mockResolvedValue({ data: { enrolled_count: 5 } });

    await FlashcardService.enrollDeck(4);

    expect(BaseService.getURL).toHaveBeenCalledWith("flashcards/enroll_deck");
    expect(axios.post).toHaveBeenCalledWith("http://api.example.com/flashcards/enroll_deck", { category_id: 4 }, headers);
  });

  it("posts batch flashcards to v2/flashcards/batch", async () => {
    const headers = { headers: { Authorization: "bearer token" }, params: {} };
    vi.spyOn(BaseService, "getURL").mockReturnValue("http://api.example.com/v2/flashcards/batch");
    vi.spyOn(BaseService, "getHeaders").mockReturnValue(headers);
    vi.mocked(axios.post).mockResolvedValue({ data: [{ id: 1 }] });
    const payload = {
      specialty_id: 1,
      flashcards: [{ front: "Q1", back: "A1" }],
    };

    await FlashcardService.createFlashcardsBatch(payload);

    expect(BaseService.getURL).toHaveBeenCalledWith("v2/flashcards/batch");
    expect(axios.post).toHaveBeenCalledWith("http://api.example.com/v2/flashcards/batch", payload, headers);
  });
});
