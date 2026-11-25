import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ApiError } from "../lib/api.js";
import { useSession } from "../lib/session.js";
import { FormProblem, SubmitButton, TextField } from "../components/ui.js";

export default function Register() {
  const { register } = useSession();
  const navigate = useNavigate();
  const [values, setValues] = useState({ firstName: "", lastName: "", email: "", password: "" });
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const change = (name: keyof typeof values) => (event: React.ChangeEvent<HTMLInputElement>) =>
    setValues((current) => ({ ...current, [name]: event.target.value }));

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setProblem(null);
    setFieldErrors({});
    try {
      await register(values);
      navigate("/onboarding", { replace: true });
    } catch (error) {
      if (error instanceof ApiError) {
        setFieldErrors(error.fieldErrors());
        setProblem(error.message || "We could not create your account.");
      } else {
        setProblem("We could not reach the server. Check your connection and try again.");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-md">
      <h1 className="text-2xl font-semibold tracking-tight">Create your account</h1>
      <p className="mt-1 text-sm text-slate-600">Free to start. You choose what to learn next.</p>

      <form onSubmit={onSubmit} noValidate className="mt-6 space-y-4 rounded-lg border border-slate-200 bg-white p-5">
        {problem && <FormProblem message={problem} />}
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="First name"
            name="firstName"
            value={values.firstName}
            onChange={change("firstName")}
            error={fieldErrors.firstName}
            required
            autoComplete="given-name"
          />
          <TextField
            label="Last name"
            name="lastName"
            value={values.lastName}
            onChange={change("lastName")}
            error={fieldErrors.lastName}
            required
            autoComplete="family-name"
          />
        </div>
        <TextField
          label="Email"
          name="email"
          type="email"
          value={values.email}
          onChange={change("email")}
          error={fieldErrors.email}
          required
          autoComplete="email"
        />
        <TextField
          label="Password"
          name="password"
          type="password"
          value={values.password}
          onChange={change("password")}
          error={fieldErrors.password}
          hint="At least 8 characters, with one letter and one number."
          required
          autoComplete="new-password"
        />
        <SubmitButton busy={busy} busyLabel="Creating your account…">
          Create account
        </SubmitButton>
      </form>

      <p className="mt-4 text-sm text-slate-600">
        Already have an account?{" "}
        <Link className="font-medium text-slate-900 underline" to="/login">
          Sign in
        </Link>
        .
      </p>
    </div>
  );
}
