import type { InputHTMLAttributes } from "react";
import { TextField } from "./ui.js";

interface FieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "id" | "className" | "value" | "onChange"> {
  id: string;
  label: string;
  value: string;
  onChange: React.ChangeEventHandler<HTMLInputElement>;
  error?: string;
  hint?: string;
}

/** Input + label + error, implemented once in `ui.tsx`; this name stays for the pages that import it. */
export function Field({ id, label, value, onChange, error, hint, ...input }: FieldProps) {
  return (
    <TextField
      label={label}
      name={id}
      value={value}
      onChange={onChange}
      error={error}
      hint={hint}
      type={input.type ?? "text"}
      required={input.required}
      autoComplete={input.autoComplete}
      placeholder={input.placeholder}
    />
  );
}

export { SubmitButton } from "./ui.js";
