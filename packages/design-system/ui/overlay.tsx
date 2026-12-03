import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import { Menu } from "@base-ui/react/menu";
import { Popover as BasePopover } from "@base-ui/react/popover";
import { PreviewCard } from "@base-ui/react/preview-card";
import { Tooltip as BaseTooltip } from "@base-ui/react/tooltip";
import { CheckIcon } from "../icons";
import { useRef, type ComponentProps, type ReactElement, type ReactNode } from "react";
import { Link } from "../provider";
import { cn } from "./cn";

const SURFACE = "material-popup rounded-panel text-ink shadow-surface";
const SHEET = "rounded-sheet bg-raised text-ink shadow-surface";
const ROW = "flex w-full cursor-pointer items-center gap-2 rounded-control px-2 py-1.5 pointer-coarse:py-2.5 text-left text-compact text-ink outline-none select-none data-[highlighted]:bg-hover data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-muted";

type Align = "start" | "center" | "end";

function MenuRoot({ children, onOpenChange }: { children: ReactNode; onOpenChange?: (open: boolean) => void }) {
  return <Menu.Root onOpenChange={(open) => onOpenChange?.(open)}>{children}</Menu.Root>;
}

function MenuTrigger({ render, children, ...props }: { render?: ReactElement; children?: ReactNode } & Omit<ComponentProps<typeof Menu.Trigger>, "render">) {
  return (
    <Menu.Trigger render={render} {...props}>
      {children}
    </Menu.Trigger>
  );
}

function MenuContent({ align = "start", side = "bottom", className, children }: { align?: Align; side?: "top" | "bottom"; className?: string; children: ReactNode }) {
  return (
    <Menu.Portal>
      <Menu.Positioner side={side} align={align} sideOffset={6} className="z-50">
        <Menu.Popup className={cn("popup min-w-44 p-1 outline-none", SURFACE, className)}>{children}</Menu.Popup>
      </Menu.Positioner>
    </Menu.Portal>
  );
}

function MenuItem({ icon, variant, className, children, ...props }: { icon?: ReactNode; variant?: "danger" } & ComponentProps<typeof Menu.Item>) {
  return (
    <Menu.Item className={cn(ROW, variant === "danger" && "text-danger [&_svg]:text-danger", className as string)} {...props}>
      {icon}
      {children}
    </Menu.Item>
  );
}

function MenuLinkItem({ href, icon, className, children }: { href: string; icon?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <Menu.LinkItem render={<Link href={href} />} className={cn(ROW, className)}>
      {icon}
      {children}
    </Menu.LinkItem>
  );
}

function MenuSeparator() {
  return <Menu.Separator className="mx-1 my-1 h-px bg-hairline" />;
}

function MenuCheckboxItem({ checked, onCheckedChange, closeOnClick = false, children }: { checked: boolean; onCheckedChange: (checked: boolean) => void; closeOnClick?: boolean; children: ReactNode }) {
  return (
    <Menu.CheckboxItem checked={checked} onCheckedChange={(next) => onCheckedChange(next)} closeOnClick={closeOnClick} className={cn(ROW, "pl-7 relative")}>
      <Menu.CheckboxItemIndicator className="absolute left-2 flex [&_svg]:text-ink">
        <CheckIcon />
      </Menu.CheckboxItemIndicator>
      {children}
    </Menu.CheckboxItem>
  );
}

function MenuRadioGroup({ value, onValueChange, children }: { value: string; onValueChange: (value: string) => void; children: ReactNode }) {
  return (
    <Menu.RadioGroup value={value} onValueChange={(next) => onValueChange(next as string)}>
      {children}
    </Menu.RadioGroup>
  );
}

function MenuRadioItem({ value, children }: { value: string; children: ReactNode }) {
  return (
    <Menu.RadioItem value={value} className={ROW}>
      {children}
      <Menu.RadioItemIndicator className="ml-auto flex [&_svg]:text-ink">
        <CheckIcon weight="bold" />
      </Menu.RadioItemIndicator>
    </Menu.RadioItem>
  );
}

function MenuLabel({ children }: { children: ReactNode }) {
  return <div className="caption px-2 pt-2 pb-1 text-faint">{children}</div>;
}

/** A menu of actions or links that opens from its trigger. */
export const DropdownMenu = Object.assign(MenuRoot, {
  Trigger: MenuTrigger,
  Content: MenuContent,
  Item: MenuItem,
  LinkItem: MenuLinkItem,
  Separator: MenuSeparator,
  CheckboxItem: MenuCheckboxItem,
  RadioGroup: MenuRadioGroup,
  RadioItem: MenuRadioItem,
  Label: MenuLabel,
});

const DIALOG_SIZE = { sm: "w-[min(26rem,calc(100vw-2rem))]", base: "w-[min(32rem,calc(100vw-2rem))]", lg: "w-[min(40rem,calc(100vw-2rem))]" };

function DialogPopup({ size = "base", className, children }: { size?: keyof typeof DIALOG_SIZE; className?: string; children: ReactNode }) {
  const popup = useRef<HTMLDivElement>(null);
  /** No button is the default, so Return cannot confirm or cancel by accident. A field takes focus when there is one. */
  const firstFocus = () => popup.current?.querySelector<HTMLElement>("input:not([type='hidden']), textarea") ?? popup.current;
  return (
    <BaseDialog.Portal>
      <BaseDialog.Backdrop className="backdrop fixed inset-0 z-50" />
      <BaseDialog.Popup ref={popup} initialFocus={firstFocus} className={cn("modal fixed top-[12vh] left-1/2 z-50 -translate-x-1/2 overflow-hidden outline-none max-sm:top-auto max-sm:bottom-0 max-sm:left-0 max-sm:max-h-[88svh] max-sm:w-full max-sm:translate-x-0 max-sm:overflow-y-auto max-sm:rounded-b-none max-sm:pb-[env(safe-area-inset-bottom)]", SHEET, DIALOG_SIZE[size], className)}>{children}</BaseDialog.Popup>
    </BaseDialog.Portal>
  );
}

/** A modal that asks for a deliberate decision, such as deleting a repository. On a phone it is a bottom sheet. */
export const Dialog = Object.assign(DialogPopup, {
  Root: BaseDialog.Root,
  Trigger: BaseDialog.Trigger,
  Close: BaseDialog.Close,
  Title: ({ className, ...props }: ComponentProps<typeof BaseDialog.Title>) => <BaseDialog.Title className={cn("m-0 text-base font-semibold", className as string)} {...props} />,
  Description: ({ className, ...props }: ComponentProps<typeof BaseDialog.Description>) => <BaseDialog.Description className={cn("m-0 text-compact text-muted", className as string)} {...props} />,
});

function PopoverContent({ align = "center", side = "bottom", className, children }: { align?: Align; side?: "top" | "bottom"; className?: string; children: ReactNode }) {
  return (
    <BasePopover.Portal>
      <BasePopover.Positioner side={side} align={align} sideOffset={8} className="z-50">
        <BasePopover.Popup className={cn("popup p-4 outline-none", SURFACE, className)}>{children}</BasePopover.Popup>
      </BasePopover.Positioner>
    </BasePopover.Portal>
  );
}

/** Non-modal content anchored to a trigger, such as clone instructions. */
export const Popover = Object.assign(BasePopover.Root, {
  Trigger: BasePopover.Trigger,
  Content: PopoverContent,
  Title: ({ className, ...props }: ComponentProps<typeof BasePopover.Title>) => <BasePopover.Title className={cn("m-0 text-compact font-semibold", className as string)} {...props} />,
  Description: ({ className, ...props }: ComponentProps<typeof BasePopover.Description>) => <BasePopover.Description className={cn("m-0 text-xs text-muted", className as string)} {...props} />,
});

/** A short label on hover or focus. A tooltip opened next to another one appears at once. */
export function Tooltip({ content, side = "top", align = "center", render, className, children }: { content: ReactNode; side?: "top" | "bottom" | "left" | "right"; align?: Align; render?: ReactElement; className?: string; children?: ReactNode }) {
  return (
    <BaseTooltip.Root>
      <BaseTooltip.Trigger render={render} className={className}>
        {children}
      </BaseTooltip.Trigger>
      <BaseTooltip.Portal>
        <BaseTooltip.Positioner side={side} align={align} sideOffset={6} className="z-50">
          <BaseTooltip.Popup className="popup tooltip max-w-72 rounded-chip bg-primary px-2 py-1 text-xs font-medium text-on-primary shadow-[0_4px_12px_-4px_rgb(0_0_0/0.35)]">{content}</BaseTooltip.Popup>
        </BaseTooltip.Positioner>
      </BaseTooltip.Portal>
    </BaseTooltip.Root>
  );
}

export const TooltipProvider = BaseTooltip.Provider;

/** A card that opens when the pointer rests on `render` or the keyboard focuses it. It previews what the link opens. */
export function HoverCard({ render, children, className }: { render: ReactElement; children: ReactNode; className?: string }) {
  return (
    <PreviewCard.Root>
      <PreviewCard.Trigger render={render} delay={400} closeDelay={150} />
      <PreviewCard.Portal>
        <PreviewCard.Positioner side="bottom" align="start" sideOffset={8} className="z-50">
          <PreviewCard.Popup className={cn("popup w-72 max-w-[calc(100vw-2rem)] p-4 outline-none", SURFACE, className)}>{children}</PreviewCard.Popup>
        </PreviewCard.Positioner>
      </PreviewCard.Portal>
    </PreviewCard.Root>
  );
}
