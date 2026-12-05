import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AuthError } from "next-auth";
import { enabledProviders, signIn } from "@/auth";
import { Logo } from "@/components/logo";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";

const AFTER_LOGIN = "/dashboard";

async function signInWith(provider: string, formData?: FormData) {
  "use server";
  try {
    await signIn(provider, formData ?? { redirectTo: AFTER_LOGIN });
  } catch (error) {
    if (error instanceof AuthError) redirect(`/login?error=${error.type}`);
    throw error;
  }
}

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <main className="flex flex-1 items-center justify-center p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <Logo className="mb-3 h-8 gap-1 *:w-2" />
          <CardTitle className="text-xl">Цели на 6 месяцев</CardTitle>
          <CardDescription>
            Три цели → ИИ задаёт вопросы и собирает план на 26 недель с дашбордом прогресса.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <Suspense>
            <LoginStatus searchParams={searchParams} />
          </Suspense>
          <LoginForms />
        </CardContent>
      </Card>
    </main>
  );
}

async function LoginStatus({ searchParams }: Pick<PageProps<"/login">, "searchParams">) {
  const { sent, error } = await searchParams;
  if (sent) {
    return (
      <Alert>
        <AlertDescription>Ссылка для входа отправлена на почту. Открой её на этом устройстве.</AlertDescription>
      </Alert>
    );
  }
  if (error) {
    return (
      <Alert variant="destructive">
        <AlertDescription>Не удалось войти. Попробуй ещё раз.</AlertDescription>
      </Alert>
    );
  }
  return null;
}

function LoginForms() {
  const { google, email, dev } = enabledProviders;

  if (!google && !email && !dev) {
    return (
      <Alert>
        <AlertDescription>
          Вход не настроен: задай AUTH_GOOGLE_ID/AUTH_GOOGLE_SECRET или AUTH_RESEND_KEY/AUTH_EMAIL_FROM.
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <>
      {google && (
        <form action={signInWith.bind(null, "google", undefined)}>
          <Button type="submit" variant="outline" className="w-full">
            Войти через Google
          </Button>
        </form>
      )}
      {google && email && <Separator />}
      {email && (
        <form action={signInWith.bind(null, "resend")} className="flex flex-col gap-2">
          <Input name="email" type="email" placeholder="you@example.com" required autoComplete="email" />
          <input type="hidden" name="redirectTo" value={AFTER_LOGIN} />
          <Button type="submit" className="w-full">
            Получить ссылку на почту
          </Button>
        </form>
      )}
      {dev && (
        <>
          {(google || email) && <Separator />}
          <form action={signInWith.bind(null, "dev")} className="flex flex-col gap-2">
            <p className="text-xs text-muted-foreground">Вход без проверки почты — только в режиме разработки.</p>
            <Input name="email" type="email" defaultValue="me@example.com" required />
            <input type="hidden" name="redirectTo" value={AFTER_LOGIN} />
            <Button type="submit" variant="secondary" className="w-full">
              Dev-вход
            </Button>
          </form>
        </>
      )}
    </>
  );
}
