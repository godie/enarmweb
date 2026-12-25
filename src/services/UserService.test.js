import { vi, describe, it, expect, afterEach } from "vitest";
import axios from "axios";
import UserService from "./UserService";
import BaseService from "./BaseService";

// Mock axios
vi.mock("axios");

afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe("UserService", () => {
  describe("login", () => {
    it("should call axios.post with correct URL and user data", async () => {
      const user = { email: "test@example.com", password: "password123" };
      const expectedUrl = "http://api.example.com/users/login";
      vi.spyOn(BaseService, "getURL").mockReturnValue(expectedUrl);
      vi.mocked(axios.post).mockResolvedValue({ data: { token: "fake_token" } });

      await UserService.login(user);

      expect(BaseService.getURL).toHaveBeenCalledWith("users/login");
      expect(axios.post).toHaveBeenCalledWith(expectedUrl, {
        email: user.email,
        password: user.password,
      });
    });

    it("should return the response from axios.post", async () => {
      const user = { email: "test@example.com", password: "password123" };
      const responseData = { data: { token: "fake_token" } };
      vi.spyOn(BaseService, "getURL").mockReturnValue("http://api.example.com/users/login");
      vi.mocked(axios.post).mockResolvedValue(responseData);

      const result = await UserService.login(user);

      expect(result).toEqual(responseData);
    });
  });

  describe("createUser", () => {
    it("should call axios.post with correct URL and user params", async () => {
      localStorage.removeItem('token');
      const params = { name: "Test Player", score: 100 };
      const expectedUrl = "http://api.example.com/users";
      vi.spyOn(BaseService, "getURL").mockReturnValue(expectedUrl);
      vi.mocked(axios.post).mockResolvedValue({ data: { id: 1, ...params } });

      await UserService.createUser(params);

      expect(BaseService.getURL).toHaveBeenCalledWith("users");
      expect(axios.post).toHaveBeenCalledWith(expectedUrl, { user: params });
    });

    it("sends admin Authorization header and role when token exists", async () => {
      localStorage.setItem('token', 'admin-token');
      const params = { name: "Admin Created", email: "admin-created@test.com", role: "admin" };
      const expectedUrl = "http://api.example.com/users";
      vi.spyOn(BaseService, "getURL").mockReturnValue(expectedUrl);
      vi.mocked(axios.post).mockResolvedValue({ data: { id: 2, ...params } });

      await UserService.createUser(params);

      expect(axios.post).toHaveBeenCalledWith(expectedUrl, { user: params }, {
        headers: { Authorization: "bearer admin-token" }
      });
      localStorage.removeItem('token');
    });

    it("should return the response from axios.post", async () => {
      const params = { name: "Test Player", score: 100 };
      const responseData = { data: { id: 1, ...params } };
      vi.spyOn(BaseService, "getURL").mockReturnValue("http://api.example.com/users");
      vi.mocked(axios.post).mockResolvedValue(responseData);

      const result = await UserService.createUser(params);

      expect(result).toEqual(responseData);
    });
  });

  describe("getUsers", () => {
    it("passes pagination/search params to getUsers", async () => {
      const expectedUrl = "http://api.example.com/users";
      vi.spyOn(BaseService, "getURL").mockReturnValue(expectedUrl);
      vi.spyOn(BaseService, "getHeaders").mockReturnValue({ headers: { Authorization: "bearer t" }, params: {} });
      vi.mocked(axios.get).mockResolvedValue({ data: { users: [], current_page: 2, per_page: 20, total_entries: 0 } });

      await UserService.getUsers({ page: 2, per_page: 20, q: "ana" });

      expect(axios.get).toHaveBeenCalledWith(expectedUrl, {
        headers: { Authorization: "bearer t" },
        params: { page: 2, per_page: 20, q: "ana" }
      });
    });
  });
});

  describe("searchUsers", () => {
    it("should call axios.get with v2/users/search and query param", async () => {
      const expectedUrl = "http://api.example.com/v2/users/search";
      const headers = { headers: { Authorization: "bearer token" }, params: {} };

      vi.spyOn(BaseService, "getURL").mockReturnValue(expectedUrl);
      vi.spyOn(BaseService, "getHeaders").mockReturnValue(headers);
      vi.mocked(axios.get).mockResolvedValue({ data: [{ id: 2, name: "Dra. Ana", username: "ana_med" }] });

      const result = await UserService.searchUsers("ana");

      expect(BaseService.getURL).toHaveBeenCalledWith("v2/users/search");
      expect(axios.get).toHaveBeenCalledWith(expectedUrl, {
        headers: { Authorization: "bearer token" },
        params: { q: "ana" },
      });
      expect(result.data).toHaveLength(1);
    });
  });

  describe("getPublicProfile", () => {
    it("should call axios.get with correct URL and headers", async () => {
      const userId = "user123";
      const expectedUrl = "http://api.example.com/v2/users/user123/public-profile";
      const headers = { headers: { Authorization: "bearer token" } };

      vi.spyOn(BaseService, "getURL").mockReturnValue(expectedUrl);
      vi.spyOn(BaseService, "getHeaders").mockReturnValue(headers);
      vi.mocked(axios.get).mockResolvedValue({ data: { user: {} } });

      await UserService.getPublicProfile(userId);

      expect(BaseService.getURL).toHaveBeenCalledWith(`v2/users/${userId}/public-profile`);
      expect(axios.get).toHaveBeenCalledWith(expectedUrl, headers);
    });
  });

describe("profile credentials", () => {
  it("gets own profile by id", async () => {
    const headers = { headers: { Authorization: "bearer t" }, params: {} };
    vi.spyOn(BaseService, "getURL").mockReturnValue("http://api.example.com/users/7");
    vi.spyOn(BaseService, "getHeaders").mockReturnValue(headers);
    vi.mocked(axios.get).mockResolvedValue({ data: { id: 7, username: "doc" } });
    await UserService.getUser(7);
    expect(BaseService.getURL).toHaveBeenCalledWith("users/7");
    expect(axios.get).toHaveBeenCalledWith("http://api.example.com/users/7", headers);
  });

  it("posts password change with top-level fields", async () => {
    const headers = { headers: { Authorization: "bearer t" }, params: {} };
    const body = { current_password: "Actual1!", password: "Nueva123!", password_confirmation: "Nueva123!" };
    vi.spyOn(BaseService, "getURL").mockReturnValue("http://api.example.com/users/me/password");
    vi.spyOn(BaseService, "getHeaders").mockReturnValue(headers);
    vi.mocked(axios.post).mockResolvedValue({ data: { message: "Contrasena actualizada" } });
    await UserService.changePassword(body);
    expect(BaseService.getURL).toHaveBeenCalledWith("users/me/password");
    expect(axios.post).toHaveBeenCalledWith("http://api.example.com/users/me/password", body, headers);
  });

  it("patches username with top-level username", async () => {
    const headers = { headers: { Authorization: "bearer t" }, params: {} };
    vi.spyOn(BaseService, "getURL").mockReturnValue("http://api.example.com/users/me/username");
    vi.spyOn(BaseService, "getHeaders").mockReturnValue(headers);
    vi.mocked(axios.patch).mockResolvedValue({ data: { username: "doctor_nuevo" } });
    await UserService.changeUsername("doctor_nuevo");
    expect(BaseService.getURL).toHaveBeenCalledWith("users/me/username");
    expect(axios.patch).toHaveBeenCalledWith("http://api.example.com/users/me/username", { username: "doctor_nuevo" }, headers);
  });
});
