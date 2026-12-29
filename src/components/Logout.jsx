// src/components/Logout.js
import { useEffect } from "react";
import { Redirect } from "react-router-dom";
import Auth from "../modules/Auth";
import FeatureService from "../services/FeatureService";
import ExamService from "../services/ExamService";

const clearSessionCaches = () => {
  FeatureService.clearFeaturesCache();
  ExamService.clearCategoriesCache();
};

export default function Logout() {
  useEffect(() => {
    Auth.deauthenticateUser();
    clearSessionCaches();
  }, []);
  return <Redirect to="/" />;
}

export function AdminLogout() {
  useEffect(() => {
    Auth.deauthenticateUser();
    clearSessionCaches();
  }, []);
  return <Redirect to="/" />;
}
