import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { APP_NAME } from "@/config";
import { Button } from "./button";

export function Sheet({ children, trigger }) {
  return (
    <Dialog.Root>
      <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="sheet-overlay" />
        <Dialog.Content className="sheet-content" aria-describedby={undefined}>
          <div className="sheet-heading">
            <Dialog.Title>เมนู {APP_NAME}</Dialog.Title>
            <Dialog.Close asChild>
              <Button className="icon-button" aria-label="ปิดเมนู"><X size={20} /></Button>
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export const SheetClose = Dialog.Close;
