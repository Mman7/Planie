import { zodResolver } from "@hookform/resolvers/zod";
import { Link } from "expo-router";
import { Controller, useForm } from "react-hook-form";
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { z } from "zod";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/TextField";
import { getMobileAuth } from "@/lib/auth/client";
import { useSession } from "../hooks/useSession";

const signInSchema = z.object({
  name: z.string(),
  email: z.email({ error: "Enter a valid email address." }),
  password: z.string().min(1, "Enter your password."),
});
const registerSchema = signInSchema.extend({
  name: z.string().trim().min(1, "Enter your name."),
  password: z.string().min(8, "Use at least eight characters.").max(128),
});
type Values = z.infer<typeof registerSchema>;

const authCopy = {
  login: {
    title: "Welcome back",
    subtitle: "Sign in to continue planning.",
    button: "Sign in",
    alternateRoute: "/register",
    alternateText: "New to Planie? Create an account",
    autocomplete: "current-password",
  },
  register: {
    title: "Create your workspace",
    subtitle: "Start turning ideas into clear plans.",
    button: "Create account",
    alternateRoute: "/login",
    alternateText: "Already have an account? Sign in",
    autocomplete: "new-password",
  },
} as const;

async function authenticate(values: Values, register: boolean) {
  const { client } = getMobileAuth();
  const email = values.email.trim();
  const password = values.password;
  const result = register
    ? await client.signUp.email({ email, password, name: values.name })
    : await client.signIn.email({ email, password });
  if (result.error) {
    throw new Error(result.error.message ?? "The Planie API could not authenticate this request.");
  }
}

export function AuthScreen({ register = false }: { register?: boolean }) {
  const copy = register ? authCopy.register : authCopy.login;
  const { refetch } = useSession();
  const { control, formState, handleSubmit, setError } = useForm<Values>({
    defaultValues: { name: "", email: "", password: "" },
    resolver: zodResolver(register ? registerSchema : signInSchema),
  });

  function submit() {
    void handleSubmit(async (values) => {
      try {
        await authenticate(values, register);
        const result = await refetch();
        if (!result.data) {
          throw new Error(result.error?.message ?? "The API did not confirm a session.");
        }
      } catch (error) {
        setError("root", {
          message: error instanceof Error ? error.message : "Authentication failed.",
        });
      }
    })();
  }

  return (
    <SafeAreaView className="flex-1 bg-background">
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        className="flex-1 bg-background"
      >
        <ScrollView
          contentContainerClassName="flex-grow justify-center p-4"
          keyboardShouldPersistTaps="handled"
        >
          <View className="gap-3.5 rounded-[14px] border border-border bg-card p-5">
            <View className="mb-1 gap-1">
              <Text className="text-[13px] font-bold text-primary">Planie</Text>
              <Text accessibilityRole="header" className="text-2xl font-bold text-foreground">
                {copy.title}
              </Text>
              <Text className="text-sm text-muted-foreground">{copy.subtitle}</Text>
            </View>
            {register ? (
              <Controller
                control={control}
                name="name"
                render={({ field, fieldState }) => (
                  <TextField
                    label="Name"
                    autoComplete="name"
                    value={field.value}
                    onChangeText={field.onChange}
                    onBlur={field.onBlur}
                    issue={fieldState.error?.message}
                  />
                )}
              />
            ) : null}
            <Controller
              control={control}
              name="email"
              render={({ field, fieldState }) => (
                <TextField
                  label="Email"
                  autoCapitalize="none"
                  keyboardType="email-address"
                  autoComplete="email"
                  value={field.value}
                  onChangeText={field.onChange}
                  onBlur={field.onBlur}
                  issue={fieldState.error?.message}
                />
              )}
            />
            <Controller
              control={control}
              name="password"
              render={({ field, fieldState }) => (
                <TextField
                  label="Password"
                  secureTextEntry
                  autoComplete={copy.autocomplete}
                  value={field.value}
                  onChangeText={field.onChange}
                  onBlur={field.onBlur}
                  issue={fieldState.error?.message}
                  returnKeyType="go"
                  onSubmitEditing={submit}
                />
              )}
            />
            {formState.errors.root?.message ? (
              <Text accessibilityRole="alert" className="text-[13px] text-destructive">
                {formState.errors.root.message}
              </Text>
            ) : null}
            <Button title={copy.button} onPress={submit} disabled={formState.isSubmitting} />
            <Link href={copy.alternateRoute} className="py-1.5 text-center text-sm text-primary">
              {copy.alternateText}
            </Link>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
