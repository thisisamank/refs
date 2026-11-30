import { Checkbox as BaseCheckbox } from "@base-ui/react/checkbox";
import { Radio as BaseRadio } from "@base-ui/react/radio";
import { RadioGroup } from "@base-ui/react/radio-group";
import { Select as BaseSelect } from "@base-ui/react/select";
import { CaretUpDownIcon, CheckIcon } from "../icons";
import { useId, type ComponentProps, type ReactNode } from "react";
import { cn } from "./cn";

const FIELD =
  "w-full rounded-control bg-field text-ink shadow-[inset_0_0_0_1px_var(--line)] placeholder:text-faint transition-[box-shadow,background-color] duration-150 hover:shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--ink)_26%,transparent)] focus:outline-none focus-visible:outline-none focus:shadow-[inset_0_0_0_1px_var(--accent-hover),0_0_0_3px_var(--accent-tint)] disabled:opacity-50 aria-invalid:shadow-[inset_0_0_0_1px_var(--danger)] aria-invalid:focus:shadow-[inset_0_0_0_1px_var(--danger),0_0_0_3px_var(--danger-tint)]";

interface FieldText {
  label?: ReactNode;
  description?: ReactNode;
  error?: ReactNode;
}

function Frame({ id, label, description, error, children, className }: FieldText & { id: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      {label && (
        <label htmlFor={id} className="text-compact font-medium text-ink">
          {label}
        </label>
      )}
      {children}
      {error ? (
        <p id={`${id}-error`} className="m-0 text-xs text-danger">
          {error}
        </p>
      ) : (
        description && (
          <p id={`${id}-description`} className="m-0 text-xs text-muted">
            {description}
          </p>
        )
      )}
    </div>
  );
}

export type InputProps = FieldText & Omit<ComponentProps<"input">, "size"> & { size?: "base" | "lg" };

/** A single-line text field with its label, help text and error. */
export function Input({ label, description, error, size = "base", className, id, ...props }: InputProps) {
  const generated = useId();
  const field = id ?? generated;
  return (
    <Frame id={field} label={label} description={description} error={error} className={label || description || error ? undefined : className}>
      <input
        id={field}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${field}-error` : description ? `${field}-description` : undefined}
        className={cn(FIELD, size === "lg" ? "h-10 px-3 text-callout pointer-coarse:h-12" : "h-8 px-2.5 text-compact pointer-coarse:h-10", label || description || error ? className : undefined)}
        {...props}
      />
    </Frame>
  );
}

export type InputAreaProps = FieldText & ComponentProps<"textarea"> & { onValueChange?: (value: string) => void };

/** A multi-line text field. `onValueChange` receives the text on every edit. */
export function InputArea({ label, description, error, className, id, onValueChange, onChange, rows = 4, ...props }: InputAreaProps) {
  const generated = useId();
  const field = id ?? generated;
  return (
    <Frame id={field} label={label} description={description} error={error}>
      <textarea
        id={field}
        rows={rows}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${field}-error` : description ? `${field}-description` : undefined}
        onChange={(event) => {
          onChange?.(event);
          onValueChange?.(event.target.value);
        }}
        className={cn(FIELD, "resize-y px-2.5 py-2 text-compact leading-relaxed", className)}
        {...props}
      />
    </Frame>
  );
}

export interface SelectProps {
  label?: ReactNode;
  name?: string;
  items: Record<string, ReactNode>;
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  className?: string;
  disabled?: boolean;
}

/** A closed list of choices. It submits as a hidden form field named `name`. */
export function Select({ label, name, items, value, defaultValue, onValueChange, className, disabled }: SelectProps) {
  const id = useId();
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      {label && (
        <label htmlFor={id} className="text-compact font-medium text-ink">
          {label}
        </label>
      )}
      <BaseSelect.Root items={items} name={name} value={value} defaultValue={defaultValue ?? Object.keys(items)[0]} onValueChange={(next) => onValueChange?.(next as string)} disabled={disabled}>
        <BaseSelect.Trigger id={id} className={cn(FIELD, "flex h-8 min-w-36 cursor-pointer items-center justify-between gap-3 px-2.5 text-left text-compact pointer-coarse:h-10 data-[popup-open]:shadow-[inset_0_0_0_1px_var(--accent-hover),0_0_0_3px_var(--accent-tint)]")}>
          <BaseSelect.Value className="truncate" />
          <BaseSelect.Icon className="text-faint">
            <CaretUpDownIcon size={14} />
          </BaseSelect.Icon>
        </BaseSelect.Trigger>
        <BaseSelect.Portal>
          <BaseSelect.Positioner sideOffset={6} alignItemWithTrigger={false} className="z-50">
            <BaseSelect.Popup className="popup material-popup max-h-[var(--available-height)] min-w-[var(--anchor-width)] overflow-y-auto rounded-panel p-1 shadow-surface">
              <BaseSelect.List>
                {Object.entries(items).map(([key, text]) => (
                  <BaseSelect.Item key={key} value={key} className="flex cursor-pointer items-center justify-between gap-6 rounded-control px-2 py-1.5 text-compact text-ink outline-none data-[highlighted]:bg-hover pointer-coarse:py-2.5">
                    <BaseSelect.ItemText>{text}</BaseSelect.ItemText>
                    <BaseSelect.ItemIndicator className="text-accent-text">
                      <CheckIcon size={14} />
                    </BaseSelect.ItemIndicator>
                  </BaseSelect.Item>
                ))}
              </BaseSelect.List>
            </BaseSelect.Popup>
          </BaseSelect.Positioner>
        </BaseSelect.Portal>
      </BaseSelect.Root>
    </div>
  );
}

/** A yes/no choice with its label. */
export function Checkbox({ label, checked, defaultChecked, onCheckedChange, name, value, disabled, className }: { label?: ReactNode; checked?: boolean; defaultChecked?: boolean; onCheckedChange?: (checked: boolean) => void; name?: string; value?: string; disabled?: boolean; className?: string }) {
  return (
    <label className={cn("inline-flex cursor-pointer items-start gap-2 text-compact text-ink has-[[data-disabled]]:cursor-not-allowed has-[[data-disabled]]:opacity-50", className)}>
      <BaseCheckbox.Root
        checked={checked}
        defaultChecked={defaultChecked}
        onCheckedChange={(next) => onCheckedChange?.(next === true)}
        name={name}
        value={value}
        disabled={disabled}
        className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-[5px] bg-field shadow-[inset_0_0_0_1px_var(--line)] transition-[background-color,box-shadow] duration-150 data-[checked]:bg-accent data-[checked]:shadow-none"
      >
        <BaseCheckbox.Indicator className="text-on-accent">
          <CheckIcon size={11} weight="bold" />
        </BaseCheckbox.Indicator>
      </BaseCheckbox.Root>
      {label && <span>{label}</span>}
    </label>
  );
}

function Group({ legend, name, defaultValue, value, onValueChange, appearance, children, className }: { legend?: ReactNode; name?: string; defaultValue?: string; value?: string; onValueChange?: (value: string) => void; appearance?: "card"; children: ReactNode; className?: string }) {
  return (
    <fieldset className={cn("m-0 flex min-w-0 flex-col gap-1.5 border-0 p-0", className)}>
      {legend && <legend className="mb-1.5 p-0 text-compact font-medium text-ink">{legend}</legend>}
      <RadioGroup name={name} defaultValue={defaultValue} value={value} onValueChange={(next) => onValueChange?.(next as string)} className={cn("flex flex-col", appearance === "card" ? "gap-2" : "gap-1.5")} data-appearance={appearance}>
        {children}
      </RadioGroup>
    </fieldset>
  );
}

function Item({ value, label, description }: { value: string; label: ReactNode; description?: ReactNode }) {
  return (
    <label className="group/radio flex cursor-pointer items-start gap-3 rounded-control bg-field px-3.5 py-3 text-compact text-ink shadow-[inset_0_0_0_1px_var(--line)] transition-[background-color,box-shadow] duration-150 hover:bg-hover has-[[data-checked]]:bg-accent-tint has-[[data-checked]]:shadow-[inset_0_0_0_1.5px_var(--accent-hover)]">
      <BaseRadio.Root value={value} className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full bg-field shadow-[inset_0_0_0_1px_var(--line)] data-[checked]:shadow-[inset_0_0_0_4.5px_var(--accent)]">
        <BaseRadio.Indicator className="size-1.5 rounded-full bg-on-accent" />
      </BaseRadio.Root>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="font-medium">{label}</span>
        {description && <span className="text-xs text-muted">{description}</span>}
      </span>
    </label>
  );
}

/** One choice among several, shown as selectable cards. */
export const Radio = { Group, Item };
