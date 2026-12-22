// src/components/Logout.js
import { useEffect } from "react";
import { Navigate } from "react-router";
import Auth from "../modules/Auth";

export default function Logout() {
  useEffect(() => {
    Auth.deauthenticateUser();
    Auth.deauthenticatePlayer();
  }, []);
  return <Navigate to="/" replace />;
}

export function AdminLogout() {
  useEffect(() => {
    Auth.deauthenticateUser();
  }, []);
  return <Navigate to="/" replace />;
}
