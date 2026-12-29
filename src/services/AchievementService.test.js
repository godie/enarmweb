import { vi, describe, beforeEach, afterEach, it, expect } from "vitest";
import axios from "axios";
import AchievementService from "./AchievementService";
import BaseService from "./BaseService";
import Auth from "../modules/Auth";
import { MOCK_TOKEN } from "../test/testConstants";

vi.mock("../modules/Auth");
vi.mock("axios");

const baseApiUrl = "http://api.example.com";

describe("AchievementService", () => {
  const simpleHeaders = {
    headers: { Authorization: `bearer ${MOCK_TOKEN}` },
  };

  beforeEach(() => {
    vi.mocked(Auth.getToken).mockReturnValue(MOCK_TOKEN);
    vi.spyOn(BaseService, "getURL").mockImplementation((path) => `${baseApiUrl}/${path}`);
    vi.spyOn(BaseService, "getHeaders").mockImplementation(() => ({
      headers: { Authorization: `bearer ${Auth.getToken()}` },
    }));
    vi.mocked(axios.post).mockResolvedValue({ data: {} });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  it("uploads an achievement icon using FormData to achievements/:id/icon", async () => {
    const file = new File(["png-bytes"], "badge.png", { type: "image/png" });
    await AchievementService.uploadAchievementIcon(15, file);

    expect(BaseService.getURL).toHaveBeenCalledWith("achievements/15/icon");
    expect(axios.post).toHaveBeenCalledTimes(1);
    const [url, body, config] = vi.mocked(axios.post).mock.calls[0];
    expect(url).toBe(`${baseApiUrl}/achievements/15/icon`);
    expect(body).toBeInstanceOf(FormData);
    expect(body.get("icon")).toBe(file);
    expect(config).toEqual(simpleHeaders);
  });
});
