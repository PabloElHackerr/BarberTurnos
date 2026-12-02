import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

/** Contraseña nueva y su repetición. */
export function NewPasswordFields() {
  return (
    <>
      <Field>
        <FieldLabel htmlFor="password">Contraseña nueva</FieldLabel>
        <Input id="password" name="password" type="password" autoComplete="new-password" required className="h-11 text-base" />
        <FieldDescription>Mínimo 10 caracteres, con letras y números.</FieldDescription>
      </Field>
      <Field>
        <FieldLabel htmlFor="confirm">Repite la contraseña nueva</FieldLabel>
        <Input id="confirm" name="confirm" type="password" autoComplete="new-password" required className="h-11 text-base" />
      </Field>
    </>
  );
}

export function FormError({ children }: { children: string | null | undefined }) {
  if (!children) return null;
  return (
    <p role="alert" className="text-sm text-destructive">
      {children}
    </p>
  );
}
