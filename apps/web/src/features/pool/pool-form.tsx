"use client";

import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { ChoiceGroup } from "@/components/ui/choice-group";
import { Field } from "@/components/ui/field";
import { FormActions } from "@/components/ui/form-actions";
import { PageHeader } from "@/components/ui/page-header";
import { Banner } from "@/components/ui/states";
import {
  DEPTH_FIELDS,
  FIELD_LABELS,
  MAX_NAME_LENGTH,
  SHAPE_FIELDS,
  formatGallons,
  validateForm,
  volumeOf,
  type FieldName,
  type PoolForm,
  type PoolRecord,
} from "./model";
import { savePool } from "./store";

const HINTS: Partial<Record<FieldName, string>> = {
  constantFt: "If the floor slopes, choose “Shallow to deep” above.",
  widestFt: "Across the widest part of the bowl.",
  narrowestFt: "Across the narrowest part.",
  zipCode: "Helps us find pool pros near you later. You can leave it blank.",
};

/** Create or edit the pool. `initial` is the starting form; `onCancel` is where Cancel goes. */
export function PoolFormScreen({
  initial,
  editing,
  onSaved,
  onCancel,
}: {
  initial: PoolForm;
  editing: boolean;
  onSaved: () => void;
  onCancel?: () => void;
}) {
  const [form, setForm] = useState(initial);
  const [touched, setTouched] = useState<Set<FieldName>>(new Set());
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const result = validateForm(form);
  const errors = result.ok ? {} : result.errors;
  const shown = (name: FieldName) => (submitted || touched.has(name) ? errors[name] : undefined);
  const preview: PoolRecord | null = result.ok ? result.pool : null;

  const set = <K extends FieldName>(name: K, value: PoolForm[K]) => {
    setForm((f) => ({ ...f, [name]: value }));
    setSaveError(null);
  };

  const number = (name: FieldName) => ({
    label: FIELD_LABELS[name] ?? name,
    required: true,
    unit: "ft",
    inputMode: "decimal" as const,
    autoComplete: "off",
    hint: HINTS[name],
    value: form[name],
    error: shown(name),
    onChange: (e: { target: { value: string } }) => set(name, e.target.value),
    onBlur: () => setTouched((t) => new Set(t).add(name)),
  });

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (!result.ok) {
      // Take the person to the first thing to fix.
      requestAnimationFrame(() =>
        formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
      );
      return;
    }
    if (saving) return;
    setSaving(true);
    const saved = await savePool(result.pool);
    if (saved.ok) {
      onSaved();
    } else {
      setSaving(false);
      setSaveError(saved.message);
    }
  }

  return (
    <form ref={formRef} onSubmit={onSubmit} noValidate className="grid gap-6">
      <PageHeader
        title={editing ? "Edit your pool" : "Set up your pool"}
        subtitle="Your size and surface decide how much of anything to add."
      />

      <Field
        label="Pool name"
        required
        autoComplete="off"
        maxLength={MAX_NAME_LENGTH + 10}
        hint="Only you see this. Useful if you add a second pool later."
        value={form.name}
        error={shown("name")}
        onChange={(e) => set("name", e.target.value)}
        onBlur={() => setTouched((t) => new Set(t).add("name"))}
      />

      <ChoiceGroup
        legend="Shape"
        name="shape"
        columns={2}
        value={form.shape}
        onChange={(v) => set("shape", v)}
        options={[
          { value: "rectangle", label: "Rectangle" },
          { value: "round", label: "Round" },
          { value: "oval", label: "Oval" },
          { value: "kidney", label: "Kidney" },
        ]}
      />

      <div className="grid grid-cols-2 gap-4">
        {SHAPE_FIELDS[form.shape].map((name) => (
          <Field key={`${form.shape}-${name}`} {...number(name)} />
        ))}
      </div>

      <ChoiceGroup
        legend="Depth"
        name="depthKind"
        columns={2}
        value={form.depthKind}
        onChange={(v) => set("depthKind", v)}
        options={[
          { value: "constant", label: "Same all over" },
          { value: "sloped", label: "Shallow to deep" },
        ]}
      />

      <div className="grid grid-cols-2 gap-4">
        {DEPTH_FIELDS[form.depthKind].map((name) => (
          <Field key={name} {...number(name)} />
        ))}
      </div>

      <ChoiceGroup
        legend="Surface"
        name="surface"
        value={form.surface}
        onChange={(v) => set("surface", v)}
        options={[
          { value: "plaster", label: "Plaster", description: "Pebble, quartz or marcite" },
          { value: "vinyl", label: "Vinyl liner" },
          { value: "fiberglass", label: "Fiberglass" },
        ]}
      />

      <ChoiceGroup
        legend="How is it sanitized?"
        name="sanitizer"
        value={form.sanitizer}
        onChange={(v) => set("sanitizer", v)}
        options={[
          { value: "chlorine", label: "Chlorine", description: "Tablets, liquid or powder" },
          {
            value: "salt",
            label: "Salt system",
            description: "A cell makes chlorine from salt",
          },
        ]}
      />

      <Field
        label="ZIP code"
        autoComplete="postal-code"
        inputMode="numeric"
        maxLength={5}
        hint={HINTS.zipCode}
        value={form.zipCode}
        error={shown("zipCode")}
        onChange={(e) => set("zipCode", e.target.value)}
        onBlur={() => setTouched((t) => new Set(t).add("zipCode"))}
      />

      <p aria-live="polite" className="border-border border-t pt-4">
        {preview ? (
          <>
            <span className="text-muted">Your pool holds about</span>{" "}
            <strong data-testid="volume-preview">{formatGallons(volumeOf(preview))}</strong>
            <span className="text-muted">. We use this to work out every dose.</span>
          </>
        ) : (
          <span className="text-muted">
            Fill in the size and depth to see how much water your pool holds.
          </span>
        )}
      </p>

      {saveError && <Banner>{saveError}</Banner>}

      <FormActions
        cancel={
          onCancel ? (
            <Button variant="text" onClick={onCancel}>
              Cancel
            </Button>
          ) : (
            <Button variant="text" asChild>
              <Link href="/">Back</Link>
            </Button>
          )
        }
        main={
          <Button type="submit" busy={saving}>
            Save pool
          </Button>
        }
      />
    </form>
  );
}
