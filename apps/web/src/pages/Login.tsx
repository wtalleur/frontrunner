import { useQuery } from "@tanstack/react-query";
import { Navigate, useSearchParams } from "react-router-dom";
import { api, loginUrl } from "../lib/api";
import { useMe } from "../lib/session";

const ERRORS: Record<string, string> = {
  invalid_state: "That sign-in link expired. Please try again.",
  sign_in_failed: "We couldn't sign you in. Please try again.",
  access_denied: "Sign-in was canceled.",
};

export function Login() {
  const [params] = useSearchParams();
  const me = useMe();
  const config = useQuery({ queryKey: ["auth-config"], queryFn: api.authConfig });
  const returnTo = params.get("returnTo") ?? "/explorer";
  const email = params.get("email") ?? undefined;
  const signUp = params.get("mode") === "sign-up";
  const error = params.get("error");

  if (me.data) return <Navigate to={returnTo} replace />;

  return (
    <section className="page auth-card">
      <h1>{signUp ? "Create your free account" : "Sign in to Frontrunner"}</h1>
      <p className="lede">
        {email
          ? `You've been invited. Sign up with ${email} to join your team.`
          : "Use your work email and your teammates can join your workspace automatically."}
      </p>
      {error && (
        <p className="error">{ERRORS[error] ?? "Something went wrong. Please try again."}</p>
      )}
      {config.data?.enabled === false && (
        <p className="error">Sign-in isn't set up on this server yet.</p>
      )}
      <div className="auth-buttons">
        <a className="button" href={loginUrl({ provider: "google", returnTo })}>
          Continue with Google
        </a>
        <a
          className="button primary"
          href={loginUrl({ returnTo, email, screen: signUp ? "sign-up" : "sign-in" })}
        >
          Continue with email
        </a>
      </div>
      <p className="muted">
        {signUp ? "Already have an account? " : "New to Frontrunner? "}
        <a href={loginUrl({ returnTo, screen: signUp ? "sign-in" : "sign-up" })}>
          {signUp ? "Sign in" : "Start free"}
        </a>
      </p>
    </section>
  );
}
