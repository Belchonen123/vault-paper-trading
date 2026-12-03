import { ClerkProvider, SignUp } from "@clerk/nextjs";

export default function SignUpPage() {
  return (
    <ClerkProvider>
      <main className="flex min-h-screen items-center justify-center bg-background px-6 py-12 text-foreground">
        <SignUp
          appearance={{
            variables: {
              colorPrimary: "#00c805",
              colorBackground: "#111827",
              colorInputBackground: "#0a0a0a",
              colorText: "#ffffff",
              colorTextSecondary: "#9ca3af",
            },
            elements: {
              cardBox: "shadow-2xl",
              card: "border border-border bg-card",
            },
          }}
          fallbackRedirectUrl="/dashboard"
          signInUrl="/sign-in"
        />
      </main>
    </ClerkProvider>
  );
}
