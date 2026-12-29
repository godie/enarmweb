// src/components/Logout.js
import { useEffect } from "react";
import { Redirect } from "react-router-dom";
import Auth from "../modules/Auth";
import { clearFeaturesCache } from "../services/FeatureService";
import { clearCategoriesCache } from "../services/ExamService";

const clearSessionState = () => {
  Auth.deauthenticateUser();
  clearFeaturesCache();
  clearCategoriesCache();
};

export default function Logout() {
  useEffect(() => {
    clearSessionState();
  }, []);
  return <Redirect to="/" />;
}

export function AdminLogout() {
  useEffect(() => {
    clearSessionState();
  }, []);
  return <Redirect to="/" />;
}
