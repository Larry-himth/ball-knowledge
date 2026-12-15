import { AuthForm } from "@/components/auth-form";

export default function LoginPage() {
  return (
    <div style={{ maxWidth: 520, margin: "20px auto" }}>
      <div className="eyebrow">Private group access</div>
      <h1 style={{ fontSize: 38, letterSpacing: "-.05em" }}>Your ballot starts here.</h1>
      <p className="muted">No emails or personal details. Your display name and four-digit PIN are all you need.</p>
      <AuthForm />
    </div>
  );
}
