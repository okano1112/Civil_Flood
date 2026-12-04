import { cn } from "@/lib/utils";

export function Button({ className, variant = "secondary", type = "button", ...props }) {
  return <button type={type} className={cn("button", variant === "primary" && "button-primary", className)} {...props} />;
}
